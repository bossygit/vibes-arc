//
//  VibesArcSerieWidget.swift
//  VibesArcWidgets
//
//  Widget « Série » : une mascotte en forme d'arc qui se remplit jusqu'à
//  l'objectif du jour (57 % des habitudes), la série de jours gagnés et des
//  cases à cocher directement depuis l'écran d'accueil.
//  Données : champ `daily` de /api/widgets/v2.
//

import AppIntents
import Foundation
import SwiftUI
import WidgetKit

// MARK: - Modèles

struct DailyResponse: Codable {
    let today: String
    let daily: DailyGoal?
}

struct DailyGoal: Codable {
    let goalRate: Double
    let done: Int
    let total: Int
    let goal: Int
    let reached: Bool
    let streak: Int
    let week: [GoalDay]
    let habits: [GoalHabit]

    var remaining: Int { max(0, goal - done) }
    var isPerfect: Bool { total > 0 && done >= total }
    /// Remplissage de l'arc : 1 = objectif atteint (et non 100 % des habitudes).
    var fill: Double { goal > 0 ? min(1, Double(done) / Double(goal)) : 0 }
    var percent: Int { total > 0 ? Int((Double(done) / Double(total) * 100).rounded()) : 0 }
    var goalPercent: Int { Int((goalRate * 100).rounded()) }
    var pending: [GoalHabit] { habits.filter { !$0.done } }
}

struct GoalDay: Codable, Identifiable {
    let date: String
    let done: Int
    let goal: Int
    let reached: Bool
    let isToday: Bool
    let isFuture: Bool

    var id: String { date }
}

struct GoalHabit: Codable, Identifiable {
    let habitId: Int
    let name: String
    let type: String
    let done: Bool

    var id: Int { habitId }
    /// L'écran d'accueil est visible par d'autres : le nom d'une habitude à
    /// arrêter n'y est jamais affiché.
    var displayName: String { type == "stop" ? "Tenir bon" : name }
}

// MARK: - Réseau

enum SerieAPI {
    static let baseURL = "https://app-opal-mu.vercel.app"
    private static let cacheKey = "serieWidgetCache"

    static func fetch(deviceId: String) async -> DailyResponse? {
        var components = URLComponents(string: "\(baseURL)/api/widgets/v2")
        components?.queryItems = [URLQueryItem(name: "deviceId", value: deviceId)]
        guard let url = components?.url else { return cached() }

        do {
            let (data, response) = try await URLSession.shared.data(from: url)
            guard (response as? HTTPURLResponse)?.statusCode == 200 else { return cached() }
            let decoded = try JSONDecoder().decode(DailyResponse.self, from: data)
            WidgetSharedStorage.defaults?.set(data, forKey: cacheKey)
            return decoded
        } catch {
            return cached()
        }
    }

    /// Dernière réponse connue, seulement si elle date d'aujourd'hui
    /// (même jour UTC que l'API) : hors réseau, le widget reste juste.
    private static func cached() -> DailyResponse? {
        guard let data = WidgetSharedStorage.defaults?.data(forKey: cacheKey),
              let decoded = try? JSONDecoder().decode(DailyResponse.self, from: data),
              decoded.today == String(ISO8601DateFormatter().string(from: Date()).prefix(10))
        else { return nil }
        return decoded
    }

    static func check(habitId: Int, completed: Bool) async throws {
        guard let deviceId = WidgetSharedStorage.deviceId,
              let url = URL(string: "\(baseURL)/api/widgets/check")
        else { throw URLError(.userAuthenticationRequired) }

        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: [
            "deviceId": deviceId,
            "habitId": habitId,
            "completed": completed
        ] as [String: Any])

        let (_, response) = try await URLSession.shared.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else {
            throw URLError(.badServerResponse)
        }
    }
}

// MARK: - Cocher depuis le widget

struct CheckHabitIntent: AppIntent {
    static var title: LocalizedStringResource { "Cocher une habitude" }
    static var isDiscoverable: Bool { false }

    @Parameter(title: "Habitude")
    var habitId: Int

    @Parameter(title: "Faite")
    var completed: Bool

    init() {}

    init(habitId: Int, completed: Bool) {
        self.habitId = habitId
        self.completed = completed
    }

    func perform() async throws -> some IntentResult {
        try await SerieAPI.check(habitId: habitId, completed: completed)
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

// MARK: - Humeur

enum SerieMood {
    case endormi, enRoute, soir, gagne, parfait

    init(goal: DailyGoal, hour: Int) {
        if goal.isPerfect {
            self = .parfait
        } else if goal.reached {
            self = .gagne
        } else if hour >= 18 {
            self = .soir
        } else if goal.done == 0 && hour < 12 {
            self = .endormi
        } else {
            self = .enRoute
        }
    }

    var background: Color {
        switch self {
        case .endormi: return Color(red: 0.04, green: 0.42, blue: 0.70)
        case .enRoute: return Color(red: 0.28, green: 0.24, blue: 0.80)
        case .soir:    return Color(red: 0.72, green: 0.23, blue: 0.16)
        case .gagne:   return Color(red: 0.08, green: 0.47, blue: 0.30)
        case .parfait: return Color(red: 1.00, green: 0.77, blue: 0.20)
        }
    }

    var ink: Color {
        self == .parfait ? Color(red: 0.23, green: 0.15, blue: 0.02) : .white
    }

    var arc: Color {
        self == .parfait ? Color(red: 0.93, green: 0.42, blue: 0.13) : Color(red: 1.00, green: 0.82, blue: 0.29)
    }

    /// Court, concret, jamais culpabilisant : on nomme le prochain pas.
    func message(_ goal: DailyGoal) -> String {
        let left = goal.remaining
        switch self {
        case .endormi:
            return "Commence par une"
        case .enRoute:
            if goal.done == 0 { return "Commence par une" }
            return left == 1 ? "Plus qu'une !" : "Bien parti, encore\u{00A0}\(left)"
        case .soir:
            if left == 1 { return "Plus qu'une !" }
            if goal.done == 0 { return "Une petite avant ce soir ?" }
            return goal.streak > 0 ? "Encore \(left) ce soir" : "Encore \(left), à ton rythme"
        case .gagne:
            return "Objectif atteint !"
        case .parfait:
            return "Journée parfaite !"
        }
    }
}

// MARK: - Timeline

struct SerieEntry: TimelineEntry {
    let date: Date
    let goal: DailyGoal?

    var mood: SerieMood {
        guard let goal else { return .endormi }
        return SerieMood(goal: goal, hour: Calendar.current.component(.hour, from: date))
    }
}

struct SerieProvider: TimelineProvider {
    func placeholder(in context: Context) -> SerieEntry {
        SerieEntry(date: Date(), goal: .sample(done: 3))
    }

    func getSnapshot(in context: Context, completion: @escaping (SerieEntry) -> Void) {
        completion(SerieEntry(date: Date(), goal: .sample(done: 5)))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<SerieEntry>) -> Void) {
        Task {
            let now = Date()
            var goal: DailyGoal?
            if let deviceId = WidgetSharedStorage.deviceId, !deviceId.isEmpty {
                goal = await SerieAPI.fetch(deviceId: deviceId)?.daily
            }

            // L'humeur change à midi et à 18 h, même sans nouvel appel réseau.
            let calendar = Calendar.current
            let moodChanges = [12, 18].compactMap {
                calendar.date(bySettingHour: $0, minute: 0, second: 0, of: now)
            }.filter { $0 > now }

            let entries = ([now] + moodChanges).map { SerieEntry(date: $0, goal: goal) }
            completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(30 * 60))))
        }
    }
}

// MARK: - Mascotte

/// Arche : montée à gauche, demi-cercle, descente à droite. Le tracé part du
/// pied gauche, donc `trim` la remplit dans le sens de la progression.
struct ArcBody: Shape {
    var lineWidth: CGFloat

    func path(in rect: CGRect) -> Path {
        let inset = lineWidth / 2
        let radius = rect.width / 2 - inset
        let centerY = rect.minY + inset + radius
        let footY = rect.maxY - inset
        var path = Path()
        path.move(to: CGPoint(x: rect.minX + inset, y: footY))
        path.addLine(to: CGPoint(x: rect.minX + inset, y: centerY))
        path.addArc(center: CGPoint(x: rect.midX, y: centerY), radius: radius,
                    startAngle: .degrees(180), endAngle: .degrees(0), clockwise: false)
        path.addLine(to: CGPoint(x: rect.maxX - inset, y: footY))
        return path
    }
}

struct Smile: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.minY))
        path.addQuadCurve(to: CGPoint(x: rect.maxX, y: rect.minY),
                          control: CGPoint(x: rect.midX, y: rect.maxY * 2))
        return path
    }
}

struct ArcMascot: View {
    let goal: DailyGoal
    let mood: SerieMood
    let width: CGFloat

    private var height: CGFloat { width * 0.80 }
    private var band: CGFloat { width * 0.23 }
    private var eye: CGFloat { width * 0.17 }
    private let pupil = Color(red: 0.12, green: 0.12, blue: 0.20)

    var body: some View {
        ZStack(alignment: .top) {
            ArcBody(lineWidth: band)
                .stroke(mood.ink.opacity(0.22), style: StrokeStyle(lineWidth: band, lineCap: .round))
            if goal.fill > 0 {
                ArcBody(lineWidth: band)
                    .trim(from: 0, to: goal.fill)
                    .stroke(mood.arc, style: StrokeStyle(lineWidth: band, lineCap: .round))
                    .widgetAccentable()
            }

            face.offset(y: -eye * 0.22)

            HStack(alignment: .firstTextBaseline, spacing: 1) {
                Text("\(goal.done)")
                    .font(.system(size: width * 0.25, weight: .heavy, design: .rounded))
                    .contentTransition(.numericText())
                Text("/\(goal.goal)")
                    .font(.system(size: width * 0.14, weight: .bold, design: .rounded))
                    .opacity(0.85)
            }
            .foregroundStyle(mood.ink)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .frame(width: width - band * 2 - 4)
            .frame(maxHeight: .infinity, alignment: .bottom)
        }
        .frame(width: width, height: height)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(goal.done) habitudes sur \(goal.goal) pour l'objectif du jour")
    }

    private var face: some View {
        VStack(spacing: eye * 0.10) {
            HStack(spacing: eye * 0.20) {
                eyeView
                eyeView
            }
            mouth
        }
    }

    @ViewBuilder private var eyeView: some View {
        ZStack {
            Circle().fill(.white)
            switch mood {
            case .endormi:
                Capsule().fill(pupil).frame(width: eye * 0.62, height: eye * 0.14)
            case .gagne, .parfait:
                // Yeux rieurs
                Smile()
                    .stroke(pupil, style: StrokeStyle(lineWidth: eye * 0.16, lineCap: .round))
                    .frame(width: eye * 0.52, height: eye * 0.20)
                    .rotationEffect(.degrees(180))
            case .enRoute:
                Circle().fill(pupil).frame(width: eye * 0.50)
            case .soir:
                // Regard levé vers la série
                Circle().fill(pupil).frame(width: eye * 0.56).offset(y: -eye * 0.14)
            }
        }
        .frame(width: eye, height: eye)
    }

    @ViewBuilder private var mouth: some View {
        switch mood {
        case .endormi:
            Capsule().fill(pupil).frame(width: eye * 0.40, height: eye * 0.12)
        case .soir:
            Circle().fill(pupil).frame(width: eye * 0.30, height: eye * 0.30)
        case .enRoute:
            Smile()
                .stroke(pupil, style: StrokeStyle(lineWidth: eye * 0.13, lineCap: .round))
                .frame(width: eye * 0.60, height: eye * 0.18)
        case .gagne, .parfait:
            Smile()
                .stroke(pupil, style: StrokeStyle(lineWidth: eye * 0.16, lineCap: .round))
                .frame(width: eye * 0.95, height: eye * 0.24)
        }
    }
}

// MARK: - Éléments communs

struct StreakBadge: View {
    let goal: DailyGoal
    let ink: Color

    var body: some View {
        HStack(spacing: 4) {
            Image(systemName: goal.reached ? "flame.fill" : "flame")
            Text("\(goal.streak)")
                .contentTransition(.numericText())
        }
        .font(.system(size: 17, weight: .heavy, design: .rounded))
        .foregroundStyle(ink)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Série de \(goal.streak) jours")
    }
}

struct HabitCheckRow: View {
    let habit: GoalHabit
    let ink: Color
    let height: CGFloat

    var body: some View {
        Button(intent: CheckHabitIntent(habitId: habit.habitId, completed: !habit.done)) {
            HStack(spacing: 8) {
                Image(systemName: habit.done ? "checkmark.circle.fill" : "circle")
                    .font(.system(size: 20, weight: .semibold))
                Text(habit.displayName)
                    .font(.system(size: 15, weight: .semibold, design: .rounded))
                    .lineLimit(1)
                    .opacity(habit.done ? 0.75 : 1)
                Spacer(minLength: 0)
            }
            .foregroundStyle(ink)
            .frame(maxWidth: .infinity, minHeight: height, maxHeight: height)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(habit.done ? "\(habit.displayName), faite" : "Cocher \(habit.displayName)")
    }
}

/// Semaine : plein = objectif atteint, point = au moins une habitude, vide = rien.
struct WeekRow: View {
    let days: [GoalDay]
    let mood: SerieMood
    private let letters = ["L", "M", "M", "J", "V", "S", "D"]

    var body: some View {
        HStack(spacing: 0) {
            ForEach(Array(days.prefix(7).enumerated()), id: \.element.id) { index, day in
                VStack(spacing: 4) {
                    Text(letters[index])
                        .font(.system(size: 12, weight: .bold, design: .rounded))
                        .opacity(day.isToday ? 1 : 0.8)
                    ZStack {
                        Circle().fill(day.reached ? mood.arc : mood.ink.opacity(day.isFuture ? 0.10 : 0.22))
                        if day.reached {
                            Image(systemName: "checkmark")
                                .font(.system(size: 11, weight: .heavy))
                                .foregroundStyle(Color(red: 0.23, green: 0.15, blue: 0.02))
                        } else if day.done > 0 {
                            Circle().fill(mood.arc).frame(width: 9, height: 9)
                        }
                        if day.isToday {
                            Circle().strokeBorder(mood.ink, lineWidth: 2)
                        }
                    }
                    .frame(width: 24, height: 24)
                }
                .frame(maxWidth: .infinity)
            }
        }
        .foregroundStyle(mood.ink)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(days.filter(\.reached).count) objectifs atteints cette semaine")
    }
}

// MARK: - Vues par taille

struct SerieWidgetView: View {
    let entry: SerieEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        Group {
            if let goal = entry.goal, goal.total > 0 {
                switch family {
                case .systemMedium: medium(goal)
                case .systemLarge:
                    // Une ligne de moins sur les petits écrans
                    ViewThatFits(in: .vertical) {
                        large(goal, rows: 5)
                        large(goal, rows: 4)
                    }
                default: small(goal)
                }
            } else {
                unavailable
            }
        }
        .containerBackground(entry.mood.background, for: .widget)
    }

    private func small(_ goal: DailyGoal) -> some View {
        VStack(spacing: 0) {
            HStack {
                StreakBadge(goal: goal, ink: entry.mood.ink)
                Spacer()
                percentLabel(goal)
            }
            Spacer(minLength: 4)
            ArcMascot(goal: goal, mood: entry.mood, width: 94)
            Spacer(minLength: 4)
            Text(entry.mood.message(goal))
                .font(.system(size: 13, weight: .bold, design: .rounded))
                .foregroundStyle(entry.mood.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
        }
    }

    private func medium(_ goal: DailyGoal) -> some View {
        HStack(spacing: 16) {
            VStack(spacing: 0) {
                HStack {
                    StreakBadge(goal: goal, ink: entry.mood.ink)
                    Spacer()
                    percentLabel(goal)
                }
                Spacer(minLength: 4)
                ArcMascot(goal: goal, mood: entry.mood, width: 104)
            }
            .frame(width: 112)

            VStack(alignment: .leading, spacing: 0) {
                Text(entry.mood.message(goal))
                    .font(.system(size: 17, weight: .heavy, design: .rounded))
                    .foregroundStyle(entry.mood.ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                Spacer(minLength: 2)
                habitRows(goal, count: 3, height: 32)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func large(_ goal: DailyGoal, rows: Int) -> some View {
        VStack(spacing: 0) {
            HStack(spacing: 16) {
                ArcMascot(goal: goal, mood: entry.mood, width: 112)
                VStack(alignment: .leading, spacing: 4) {
                    StreakBadge(goal: goal, ink: entry.mood.ink)
                    Text(entry.mood.message(goal))
                        .font(.system(size: 20, weight: .heavy, design: .rounded))
                        .lineLimit(2)
                        .minimumScaleFactor(0.8)
                    Text("\(goal.percent) % · objectif \(goal.goalPercent) %")
                        .font(.system(size: 13, weight: .semibold, design: .rounded))
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
                .foregroundStyle(entry.mood.ink)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            Spacer(minLength: 8)
            WeekRow(days: goal.week, mood: entry.mood)
            Spacer(minLength: 8)
            habitRows(goal, count: rows, height: 34)
        }
    }

    private func percentLabel(_ goal: DailyGoal) -> some View {
        Text("\(goal.percent) %")
            .font(.system(size: 13, weight: .bold, design: .rounded))
            .foregroundStyle(entry.mood.ink)
    }

    /// Les habitudes à faire d'abord (la plus facile en tête), puis les faites.
    private func habitRows(_ goal: DailyGoal, count: Int, height: CGFloat) -> some View {
        VStack(spacing: 0) {
            ForEach(goal.habits.prefix(count)) { habit in
                HabitCheckRow(habit: habit, ink: entry.mood.ink, height: height)
            }
        }
    }

    private var unavailable: some View {
        VStack(spacing: 8) {
            Image(systemName: "arrow.clockwise.icloud")
                .font(.system(size: 28, weight: .semibold))
            Text("Ouvre Vibes Arc pour synchroniser")
                .font(.system(size: 13, weight: .bold, design: .rounded))
                .multilineTextAlignment(.center)
        }
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

// MARK: - Widget

struct VibesArcSerieWidget: Widget {
    let kind: String = "VibesArcSerie"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: SerieProvider()) { entry in
            SerieWidgetView(entry: entry)
        }
        .configurationDisplayName("Vibes Arc · Série")
        .description("Remplis l'arc jusqu'à ton objectif du jour et garde ta série.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

// MARK: - Données d'exemple

extension DailyGoal {
    static func sample(done: Int, streak: Int = 1) -> DailyGoal {
        let names = ["Méditation", "Exercice physique", "Lecture livre", "Pratique de gratitude",
                     "3 Pivots", "Image Streaming", "Abondance", "Focus 17/68", "Segment Intending",
                     "Small act of kindness", "Recognize someone", "Design d'environnement",
                     "Manifestation KIA", "Tenir bon"]
        let habits = names.enumerated().map {
            GoalHabit(habitId: $0.offset, name: $0.element, type: "start", done: $0.offset < done)
        }
        let doneByDay: [Int] = [8, 3, 9, done, 0, 0, 0]
        let week = doneByDay.enumerated().map { index, count in
            GoalDay(date: "jour-\(index)", done: count, goal: 8, reached: count >= 8,
                    isToday: index == 3, isFuture: index > 3)
        }
        return DailyGoal(goalRate: 0.57, done: done, total: names.count, goal: 8,
                         reached: done >= 8, streak: streak, week: week,
                         habits: habits.filter { !$0.done } + habits.filter(\.done))
    }
}

// MARK: - Previews

private func previewDate(hour: Int) -> Date {
    Calendar.current.date(bySettingHour: hour, minute: 0, second: 0, of: .now) ?? .now
}

#Preview("Série · petit", as: .systemSmall) {
    VibesArcSerieWidget()
} timeline: {
    SerieEntry(date: previewDate(hour: 8), goal: .sample(done: 0))
    SerieEntry(date: previewDate(hour: 14), goal: .sample(done: 4))
    SerieEntry(date: previewDate(hour: 20), goal: .sample(done: 5))
    SerieEntry(date: previewDate(hour: 21), goal: .sample(done: 8, streak: 2))
    SerieEntry(date: previewDate(hour: 22), goal: .sample(done: 14, streak: 2))
    SerieEntry(date: .now, goal: nil)
}

#Preview("Série · moyen", as: .systemMedium) {
    VibesArcSerieWidget()
} timeline: {
    SerieEntry(date: previewDate(hour: 14), goal: .sample(done: 4))
    SerieEntry(date: previewDate(hour: 20), goal: .sample(done: 7))
}

#Preview("Série · grand", as: .systemLarge) {
    VibesArcSerieWidget()
} timeline: {
    SerieEntry(date: previewDate(hour: 14), goal: .sample(done: 4))
    SerieEntry(date: previewDate(hour: 21), goal: .sample(done: 8, streak: 2))
}
