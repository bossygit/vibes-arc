//
//  VibesArcTeachabilityWidget.swift
//  VibesArcWidgets
//
//  Widget « Teachability Index » : volonté d'apprendre × volonté d'accepter le
//  changement, notées de 0 à 10 depuis l'écran d'accueil. Le score (0–100) est
//  l'aire du rectangle dessiné dans le carré de 10 × 10 : si l'une des deux
//  notes est à zéro, il n'y a plus d'aire.
//
//  Chaque jour repart vide, pour s'évaluer sans recopier la veille.
//  Les notes sont d'abord gardées dans l'App Group, puis envoyées à
//  /api/widgets/check (op = teachability) ; hors réseau, elles partent plus tard.
//

import AppIntents
import Foundation
import SwiftUI
import WidgetKit

// MARK: - Modèles

struct TeachabilityCheck: Codable {
    let desireId: Int
    let date: String
    var learn: Int?
    var change: Int?

    var key: String { "\(desireId)|\(date)" }

    /// nil tant que les deux notes ne sont pas données.
    var score: Int? {
        guard let learn, let change else { return nil }
        return learn * change
    }

    /// Un point de plus sur une note rapporte la valeur de l'autre :
    /// c'est donc la note la plus basse qui a le plus d'effet.
    var lever: String {
        guard let learn, let change else {
            return learn == nil && change == nil ? "Où en es-tu, aujourd'hui ?" : "Encore une note"
        }
        if learn == 10 && change == 10 { return "Pleinement ouvert" }
        if learn == 0 && change == 0 { return "Un point de chaque, pour commencer" }
        if change < learn { return "Ton levier : changer. Un point de plus = +\(learn)" }
        if learn < change { return "Ton levier : apprendre. Un point de plus = +\(change)" }
        return "Équilibré. Un point de plus = +\(learn)"
    }
}

struct TeachabilityDesire: Codable {
    let id: Int
    let title: String
}

enum TeachabilityFactor: String {
    case learn, change

    var word: String { self == .learn ? "Apprendre" : "Changer" }
    var question: String { self == .learn ? "ce que je suis prêt à donner" : "ce que je suis prêt à lâcher" }
}

// MARK: - Stockage local (App Group)

enum TeachabilityStore {
    struct State: Codable {
        var checks: [TeachabilityCheck] = []
        var desires: [TeachabilityDesire] = []
        /// Notes pas encore reçues par le serveur
        var pending: [String] = []
        var lastEdit: Date?
    }

    private static let storageKey = "teachabilityWidgetState"
    private static let historyDays = 30

    static func load() -> State {
        guard let data = WidgetSharedStorage.defaults?.data(forKey: storageKey),
              let state = try? JSONDecoder().decode(State.self, from: data)
        else { return State() }
        return state
    }

    static func save(_ state: State) {
        guard let data = try? JSONEncoder().encode(state) else { return }
        WidgetSharedStorage.defaults?.set(data, forKey: storageKey)
    }

    /// Jour local du téléphone : « 2026-12-22 ».
    static func day(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: date)
    }

    /// Modifie la note du jour et renvoie l'évaluation à envoyer.
    static func edit(desireId: Int, factor: TeachabilityFactor, update: (Int?) -> Int) -> TeachabilityCheck {
        var state = load()
        let today = day(Date())
        var check = state.checks.first { $0.desireId == desireId && $0.date == today }
            ?? TeachabilityCheck(desireId: desireId, date: today, learn: nil, change: nil)

        switch factor {
        case .learn: check.learn = min(10, max(0, update(check.learn)))
        case .change: check.change = min(10, max(0, update(check.change)))
        }

        state.checks.removeAll { $0.key == check.key }
        state.checks.append(check)
        if !state.pending.contains(check.key) { state.pending.append(check.key) }
        state.lastEdit = Date()
        save(state)
        return check
    }

    /// Le serveur a répondu pour cette évaluation. Si la note a encore changé
    /// entre-temps, elle reste à envoyer.
    static func settle(_ sent: TeachabilityCheck) {
        var state = load()
        guard let current = state.checks.first(where: { $0.key == sent.key }) else {
            state.pending.removeAll { $0 == sent.key }
            save(state)
            return
        }
        if current.learn == sent.learn && current.change == sent.change {
            state.pending.removeAll { $0 == sent.key }
            save(state)
        }
    }

    /// Reprend l'historique du serveur, sauf pour les notes encore à envoyer.
    static func merge(_ remote: TeachabilityAPI.Response) {
        var state = load()
        let waiting = state.checks.filter { state.pending.contains($0.key) }
        let waitingKeys = Set(waiting.map(\.key))
        state.checks = remote.checks.filter { !waitingKeys.contains($0.key) } + waiting
        state.desires = remote.desires

        let oldest = day(Date().addingTimeInterval(-Double(historyDays) * 86_400))
        state.checks.removeAll { $0.date < oldest }
        let keys = Set(state.checks.map(\.key))
        state.pending.removeAll { !keys.contains($0) }
        save(state)
    }
}

// MARK: - Réseau

enum TeachabilityAPI {
    struct Response: Codable {
        let desires: [TeachabilityDesire]
        let checks: [TeachabilityCheck]
    }

    private static var endpoint: URL? { URL(string: "\(SerieAPI.baseURL)/api/widgets/check") }

    static func fetch() async -> Response? {
        guard let deviceId = WidgetSharedStorage.deviceId, let endpoint,
              var components = URLComponents(url: endpoint, resolvingAgainstBaseURL: false)
        else { return nil }
        components.queryItems = [
            URLQueryItem(name: "op", value: "teachability"),
            URLQueryItem(name: "deviceId", value: deviceId)
        ]
        guard let url = components.url else { return nil }
        let request = URLRequest(url: url, timeoutInterval: 10)

        guard let (data, response) = try? await URLSession.shared.data(for: request),
              (response as? HTTPURLResponse)?.statusCode == 200
        else { return nil }
        return try? JSONDecoder().decode(Response.self, from: data)
    }

    static func send(_ check: TeachabilityCheck) async {
        guard let deviceId = WidgetSharedStorage.deviceId, let endpoint else { return }
        var request = URLRequest(url: endpoint, timeoutInterval: 6)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: Any] = [
            "op": "teachability",
            "deviceId": deviceId,
            "desireId": check.desireId,
            "date": check.date,
            "learn": check.learn.map { $0 as Any } ?? NSNull(),
            "change": check.change.map { $0 as Any } ?? NSNull()
        ]
        request.httpBody = try? JSONSerialization.data(withJSONObject: body)

        guard let (_, response) = try? await URLSession.shared.data(for: request),
              let status = (response as? HTTPURLResponse)?.statusCode
        else { return }
        // 400 et 404 : date trop ancienne ou désir supprimé, renvoyer n'y changera rien.
        if status == 200 || status == 400 || status == 404 {
            TeachabilityStore.settle(check)
        }
    }

    /// Envoie ce qui attend, puis relit le serveur.
    static func sync() async {
        let state = TeachabilityStore.load()
        // Juste après un geste, les notes locales sont à jour : pas d'aller-retour de plus.
        if state.pending.isEmpty, let edit = state.lastEdit, abs(edit.timeIntervalSinceNow) < 30 { return }
        for check in state.checks where state.pending.contains(check.key) {
            await send(check)
        }
        if let response = await fetch() { TeachabilityStore.merge(response) }
    }
}

// MARK: - Noter depuis le widget

struct RateTeachabilityIntent: AppIntent {
    static var title: LocalizedStringResource { "Noter mon Teachability Index" }
    static var isDiscoverable: Bool { false }

    @Parameter(title: "Désir")
    var desireId: Int

    @Parameter(title: "Volonté")
    var factor: String

    @Parameter(title: "Valeur")
    var value: Int

    /// Vrai : `value` s'ajoute à la note (boutons − et +).
    @Parameter(title: "Relatif")
    var relative: Bool

    init() {}

    init(desireId: Int, factor: TeachabilityFactor, value: Int, relative: Bool = false) {
        self.desireId = desireId
        self.factor = factor.rawValue
        self.value = value
        self.relative = relative
    }

    func perform() async throws -> some IntentResult {
        guard let chosen = TeachabilityFactor(rawValue: factor) else { return .result() }
        let amount = value
        let isRelative = relative
        let check = TeachabilityStore.edit(desireId: desireId, factor: chosen) { current in
            guard isRelative else { return amount }
            // Premier appui sur − ou + : on part du milieu.
            guard let current else { return 5 }
            return current + amount
        }
        await TeachabilityAPI.send(check)
        WidgetCenter.shared.reloadTimelines(ofKind: VibesArcTeachabilityWidget.kind)
        return .result()
    }
}

// MARK: - Choix du désir (« Modifier le widget »)

struct TeachabilitySubject: AppEntity {
    let id: Int
    let title: String

    /// Par défaut : aucun désir n'apparaît sur l'écran d'accueil sans avoir été choisi.
    static let general = TeachabilitySubject(id: 0, title: "En général")

    static var typeDisplayRepresentation: TypeDisplayRepresentation { "Désir" }
    static var defaultQuery: TeachabilitySubjectQuery { TeachabilitySubjectQuery() }
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(title)") }
}

struct TeachabilitySubjectQuery: EntityQuery {
    func entities(for identifiers: [Int]) async throws -> [TeachabilitySubject] {
        let known = all(TeachabilityStore.load().desires)
        // Un désir absent de la copie locale garde son widget : le titre reviendra à la synchro.
        return identifiers.map { id in
            known.first { $0.id == id } ?? TeachabilitySubject(id: id, title: "Désir")
        }
    }

    func suggestedEntities() async throws -> [TeachabilitySubject] {
        if let response = await TeachabilityAPI.fetch() { TeachabilityStore.merge(response) }
        return all(TeachabilityStore.load().desires)
    }

    func defaultResult() async -> TeachabilitySubject? { .general }

    private func all(_ desires: [TeachabilityDesire]) -> [TeachabilitySubject] {
        [TeachabilitySubject.general] + desires.map { TeachabilitySubject(id: $0.id, title: $0.title) }
    }
}

struct SelectTeachabilitySubjectIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource { "Teachability Index" }
    static var description: IntentDescription { "Choisis le désir à évaluer." }

    @Parameter(title: "Pour quel désir")
    var subject: TeachabilitySubject?
}

// MARK: - Timeline

struct TeachabilityEntry: TimelineEntry {
    let date: Date
    let subject: TeachabilitySubject
    let check: TeachabilityCheck
    /// Score des 14 derniers jours, du plus ancien à aujourd'hui (nil = pas évalué)
    let history: [Int?]
    let isWaiting: Bool

    init(date: Date, subject: TeachabilitySubject, state: TeachabilityStore.State) {
        let own = state.checks.filter { $0.desireId == subject.id }
        let today = TeachabilityStore.day(date)
        let calendar = Calendar.current
        self.date = date
        self.subject = subject
        self.check = own.first { $0.date == today }
            ?? TeachabilityCheck(desireId: subject.id, date: today, learn: nil, change: nil)
        self.history = (0..<14).reversed().map { back in
            guard let day = calendar.date(byAdding: .day, value: -back, to: date) else { return nil }
            let key = TeachabilityStore.day(day)
            return own.first { $0.date == key }?.score
        }
        self.isWaiting = own.contains { state.pending.contains($0.key) }
    }

    static func sample(learn: Int?, change: Int?, title: String = "En général") -> TeachabilityEntry {
        let now = Date()
        let past: [(Int, Int, Int)] = [(12, 7, 2), (11, 8, 2), (9, 8, 3), (8, 7, 4), (6, 9, 4), (5, 8, 5), (3, 9, 5), (1, 9, 6)]
        var state = TeachabilityStore.State()
        state.checks = past.map { back, learn, change in
            TeachabilityCheck(desireId: 0, date: TeachabilityStore.day(now.addingTimeInterval(-Double(back) * 86_400)),
                              learn: learn, change: change)
        }
        state.checks.append(TeachabilityCheck(desireId: 0, date: TeachabilityStore.day(now), learn: learn, change: change))
        return TeachabilityEntry(date: now, subject: TeachabilitySubject(id: 0, title: title), state: state)
    }
}

struct TeachabilityProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> TeachabilityEntry {
        .sample(learn: 9, change: 4)
    }

    func snapshot(for configuration: SelectTeachabilitySubjectIntent, in context: Context) async -> TeachabilityEntry {
        if context.isPreview { return .sample(learn: 9, change: 4) }
        return entry(at: Date(), configuration, TeachabilityStore.load())
    }

    func timeline(for configuration: SelectTeachabilitySubjectIntent, in context: Context) async -> Timeline<TeachabilityEntry> {
        await TeachabilityAPI.sync()
        let state = TeachabilityStore.load()
        let now = Date()
        var entries = [entry(at: now, configuration, state)]
        // À minuit, une nouvelle évaluation vide, même sans réseau.
        let calendar = Calendar.current
        if let midnight = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: now)) {
            entries.append(entry(at: midnight, configuration, state))
        }
        let delay: TimeInterval = state.pending.isEmpty ? 3 * 3600 : 15 * 60
        return Timeline(entries: entries, policy: .after(now.addingTimeInterval(delay)))
    }

    private func entry(at date: Date, _ configuration: SelectTeachabilitySubjectIntent,
                       _ state: TeachabilityStore.State) -> TeachabilityEntry {
        let chosen = configuration.subject ?? .general
        // Le titre suit celui du désir s'il a été renommé.
        let title = state.desires.first { $0.id == chosen.id }?.title ?? chosen.title
        return TeachabilityEntry(date: date, subject: TeachabilitySubject(id: chosen.id, title: title), state: state)
    }
}

// MARK: - Éléments communs

private enum TeachabilityStyle {
    static let ground = Color(red: 0.07, green: 0.24, blue: 0.29)
    static let fill = Color(red: 1.00, green: 0.82, blue: 0.29)
    static let onFill = Color(red: 0.16, green: 0.13, blue: 0.02)

    static func font(_ size: CGFloat, _ weight: Font.Weight) -> Font {
        .system(size: size, weight: weight, design: .rounded)
    }
}

/// Le carré 10 × 10 : largeur = apprendre, hauteur = changer, aire = score.
struct TeachabilityArea: View {
    let check: TeachabilityCheck

    var body: some View {
        GeometryReader { proxy in
            let side = min(proxy.size.width, proxy.size.height)
            ZStack(alignment: .bottomLeading) {
                Rectangle().fill(.white.opacity(0.16))
                Rectangle()
                    .fill(TeachabilityStyle.fill)
                    .frame(width: side * CGFloat(check.learn ?? 0) / 10,
                           height: side * CGFloat(check.change ?? 0) / 10)
                    .widgetAccentable()
            }
            .frame(width: side, height: side)
            .clipShape(RoundedRectangle(cornerRadius: side * 0.10, style: .continuous))
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }
}

struct TeachabilityScore: View {
    let check: TeachabilityCheck
    let size: CGFloat

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 2) {
            Text(check.score.map { "\($0)" } ?? "–")
                .font(TeachabilityStyle.font(size, .heavy))
                .contentTransition(.numericText())
            Text("/100")
                .font(TeachabilityStyle.font(max(12, size * 0.38), .bold))
                .opacity(0.8)
        }
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(check.score.map { "Teachability Index : \($0) sur 100" } ?? "Teachability Index pas encore évalué")
    }
}

/// Onze cases, de 0 à 10 : un seul appui donne la note.
struct TeachabilityScale: View {
    let check: TeachabilityCheck
    let factor: TeachabilityFactor
    let labelSize: CGFloat
    @Environment(\.widgetRenderingMode) private var renderingMode

    private var value: Int? { factor == .learn ? check.learn : check.change }

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack(spacing: 4) {
                Text(factor.word).font(TeachabilityStyle.font(labelSize, .bold))
                Text(factor.question)
                    .font(TeachabilityStyle.font(labelSize, .medium))
                    .opacity(0.8)
                    .minimumScaleFactor(0.8)
                Spacer(minLength: 0)
            }
            .lineLimit(1)
            HStack(spacing: 2) {
                ForEach(0...10, id: \.self) { note in cell(note) }
            }
            .frame(maxHeight: .infinity)
        }
    }

    private func cell(_ note: Int) -> some View {
        let on = value.map { note <= $0 } ?? false
        let plain = renderingMode == .fullColor
        let color: Color = on
            ? (plain ? TeachabilityStyle.fill : .white.opacity(0.40))
            : .white.opacity(plain ? 0.16 : 0.10)
        return Button(intent: RateTeachabilityIntent(desireId: check.desireId, factor: factor, value: note)) {
            Text("\(note)")
                .font(TeachabilityStyle.font(13, note == value ? .heavy : .semibold))
                .foregroundStyle(on && plain ? TeachabilityStyle.onFill : .white)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(color, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(factor.word) : \(note) sur 10")
        .accessibilityAddTraits(note == value ? .isSelected : [])
    }
}

/// − note + : pour le petit format, où onze cases seraient trop étroites.
struct TeachabilityStepper: View {
    let check: TeachabilityCheck
    let factor: TeachabilityFactor

    private var value: Int? { factor == .learn ? check.learn : check.change }

    var body: some View {
        HStack(spacing: 4) {
            step(-1, icon: "minus", disabled: value == 0)
            VStack(spacing: -1) {
                Text(value.map { "\($0)" } ?? "–")
                    .font(TeachabilityStyle.font(17, .heavy))
                    .contentTransition(.numericText())
                Text(factor.word)
                    .font(TeachabilityStyle.font(11, .semibold))
                    .opacity(0.85)
            }
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .frame(maxWidth: .infinity)
            step(1, icon: "plus", disabled: value == 10)
        }
    }

    private func step(_ delta: Int, icon: String, disabled: Bool) -> some View {
        Button(intent: RateTeachabilityIntent(desireId: check.desireId, factor: factor, value: delta, relative: true)) {
            Image(systemName: icon)
                .font(.system(size: 14, weight: .heavy))
                .frame(width: 36)
                .frame(maxHeight: .infinity)
                .background(.white.opacity(disabled ? 0.08 : 0.18), in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(disabled)
        .accessibilityLabel("\(factor.word), \(delta > 0 ? "un point de plus" : "un point de moins")")
    }
}

/// 14 jours : une barre par jour évalué, un point sinon.
struct TeachabilityHistory: View {
    let history: [Int?]

    var body: some View {
        HStack(alignment: .bottom, spacing: 4) {
            ForEach(Array(history.enumerated()), id: \.offset) { index, score in
                GeometryReader { proxy in
                    VStack {
                        Spacer(minLength: 0)
                        if let score {
                            RoundedRectangle(cornerRadius: 3, style: .continuous)
                                .fill(index == history.count - 1 ? TeachabilityStyle.fill : TeachabilityStyle.fill.opacity(0.55))
                                .frame(height: max(3, proxy.size.height * CGFloat(score) / 100))
                        } else {
                            Circle().fill(.white.opacity(0.3)).frame(width: 4, height: 4)
                        }
                    }
                    .frame(maxWidth: .infinity)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(history.compactMap { $0 }.count) évaluations sur les 14 derniers jours")
    }
}

// MARK: - Vues par taille

struct TeachabilityWidgetView: View {
    let entry: TeachabilityEntry
    @Environment(\.widgetFamily) private var family

    private var check: TeachabilityCheck { entry.check }

    var body: some View {
        Group {
            switch family {
            case .accessoryCircular: circular
            case .systemMedium: medium
            case .systemLarge: large
            default: small
            }
        }
        .foregroundStyle(.white)
        .containerBackground(TeachabilityStyle.ground, for: .widget)
    }

    private var name: some View {
        HStack(spacing: 4) {
            Text(entry.subject.title)
                .font(TeachabilityStyle.font(15, .bold))
                .lineLimit(1)
            if entry.isWaiting {
                Image(systemName: "icloud.slash")
                    .font(.system(size: 12, weight: .semibold))
                    .opacity(0.8)
                    .accessibilityLabel("Pas encore synchronisé")
            }
        }
    }

    private var small: some View {
        VStack(spacing: 6) {
            HStack {
                TeachabilityScore(check: check, size: 30)
                Spacer(minLength: 4)
                TeachabilityArea(check: check)
            }
            .frame(height: 36)
            TeachabilityStepper(check: check, factor: .learn)
            TeachabilityStepper(check: check, factor: .change)
        }
    }

    private var medium: some View {
        VStack(spacing: 6) {
            HStack(spacing: 10) {
                TeachabilityArea(check: check)
                name
                Spacer(minLength: 4)
                TeachabilityScore(check: check, size: 28)
                    .layoutPriority(1)
            }
            .frame(height: 30)
            TeachabilityScale(check: check, factor: .learn, labelSize: 12)
            TeachabilityScale(check: check, factor: .change, labelSize: 12)
        }
    }

    private var large: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 16) {
                TeachabilityArea(check: check)
                VStack(alignment: .leading, spacing: 4) {
                    name
                    TeachabilityScore(check: check, size: 44)
                    Text(check.lever)
                        .font(TeachabilityStyle.font(13, .semibold))
                        .lineLimit(2)
                        .minimumScaleFactor(0.85)
                }
                Spacer(minLength: 0)
            }
            .frame(height: 112)
            TeachabilityScale(check: check, factor: .learn, labelSize: 13)
                .frame(height: 54)
            TeachabilityScale(check: check, factor: .change, labelSize: 13)
                .frame(height: 54)
            TeachabilityHistory(history: entry.history)
                .frame(maxHeight: .infinity)
        }
    }

    private var circular: some View {
        Gauge(value: Double(check.score ?? 0), in: 0...100) {
            Text("TI")
        } currentValueLabel: {
            Text(check.score.map { "\($0)" } ?? "–")
                .font(TeachabilityStyle.font(20, .heavy))
        }
        .gaugeStyle(.accessoryCircularCapacity)
        .privacySensitive()
        .accessibilityLabel(check.score.map { "Teachability Index : \($0) sur 100" } ?? "Teachability Index pas encore évalué")
    }
}

// MARK: - Widget

struct VibesArcTeachabilityWidget: Widget {
    static let kind = "VibesArcTeachability"

    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: Self.kind, intent: SelectTeachabilitySubjectIntent.self, provider: TeachabilityProvider()) { entry in
            TeachabilityWidgetView(entry: entry)
        }
        .configurationDisplayName("Vibes Arc · Teachability")
        .description("Note ta volonté d'apprendre et ta volonté de changer, pour un désir ou en général.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular])
    }
}

// MARK: - Previews

#Preview("Teachability · petit", as: .systemSmall) {
    VibesArcTeachabilityWidget()
} timeline: {
    TeachabilityEntry.sample(learn: nil, change: nil)
    TeachabilityEntry.sample(learn: 9, change: 3)
    TeachabilityEntry.sample(learn: 10, change: 10)
}

#Preview("Teachability · moyen", as: .systemMedium) {
    VibesArcTeachabilityWidget()
} timeline: {
    TeachabilityEntry.sample(learn: nil, change: nil)
    TeachabilityEntry.sample(learn: 9, change: 3, title: "Ouvrir mon propre studio de création")
}

#Preview("Teachability · grand", as: .systemLarge) {
    VibesArcTeachabilityWidget()
} timeline: {
    TeachabilityEntry.sample(learn: nil, change: nil)
    TeachabilityEntry.sample(learn: 9, change: 3)
}
