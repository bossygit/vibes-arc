//
//  SegmentIntendingView.swift
//  Vibes Arc
//
//  Segment Intending (Process #11 — Esther Hicks, Ask and It Is Given).
//  Avant un moment de la journée, décider comment on veut le vivre, en une phrase.
//

import SwiftUI

struct SegmentIntendingView: View {
    private let store = SegmentMomentStore.shared
    private let outbox = SegmentOutbox.shared
    private let router = SegmentRouter.shared

    @State private var key = "work_arrival"
    @State private var customLabel = ""
    @State private var feeling: String?
    @State private var intention = ""
    @State private var isSaving = false
    @State private var saved: (text: String, sent: Bool)?

    @State private var context = ""
    @State private var ideas: [String] = []
    @State private var isAsking = false
    @State private var askError: String?

    @State private var history: [SegmentIntendingEntry] = []
    @State private var historyError: String?
    @State private var outcomeError: String?

    @FocusState private var isWriting: Bool

    private static let outcomes = ["Mieux que prévu", "Comme voulu", "Autrement"]

    private var label: String {
        if key == "custom" { return customLabel.trimmingCharacters(in: .whitespaces) }
        return SegmentCatalog.all.first { $0.key == key }?.label ?? key
    }

    private var phrase: String { intention.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        ScrollViewReader { proxy in
            List {
                if let saved {
                    savedSection(saved).id("top")
                } else {
                    composer.id("top")
                    aids
                }
                reminders
                past
            }
            .onChange(of: router.request, initial: true) { _, request in
                guard let request else { return }
                open(request)
                router.request = nil
                withAnimation { proxy.scrollTo("top", anchor: .top) }
            }
        }
        .navigationTitle("Segment Intending")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("OK") { isWriting = false }
            }
        }
        .refreshable { await refresh() }
        .task { await refresh() }
    }

    // MARK: - Poser une intention

    private var composer: some View {
        Section {
            Picker("Moment", selection: $key) {
                ForEach(SegmentCatalog.all) { Text($0.label).tag($0.key) }
                Text("Un autre moment").tag("custom")
            }
            .onChange(of: key) { old, _ in
                // On ne remplace que la phrase proposée, jamais ce qui a été écrit.
                if let feeling, intention == SegmentCatalog.draft(key: old, feeling: feeling) {
                    intention = SegmentCatalog.draft(key: key, feeling: feeling)
                }
                ideas = []
            }
            if key == "custom" {
                TextField("Un appel, une visite, un trajet", text: $customLabel)
            }

            VStack(alignment: .leading, spacing: 10) {
                Text("Comment veux-tu le vivre\u{00A0}?").font(.headline)
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 8)], spacing: 8) {
                    ForEach(SegmentCatalog.feelings, id: \.self) { item in
                        Button { choose(item) } label: {
                            Text(SegmentCatalog.capitalized(item))
                                .font(.subheadline.weight(.medium))
                                .lineLimit(1)
                                .minimumScaleFactor(0.8)
                                .frame(maxWidth: .infinity, minHeight: 44)
                                .foregroundStyle(feeling == item ? Color.white : Color.primary)
                                .background(feeling == item ? Color.purple : Color(.tertiarySystemFill), in: .rect(cornerRadius: 10))
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(feeling == item ? .isSelected : [])
                    }
                }
            }
            .padding(.vertical, 4)

            TextField("Une phrase au présent, avec tes mots", text: $intention, axis: .vertical)
                .font(.title3)
                .lineLimit(2...5)
                .focused($isWriting)

            Button {
                Task { await save() }
            } label: {
                Text(isSaving ? "J’enregistre…" : "C’est mon intention")
                    .fontWeight(.semibold)
                    .frame(maxWidth: .infinity, minHeight: 32)
            }
            .buttonStyle(.borderedProminent)
            .tint(.purple)
            .disabled(isSaving || phrase.isEmpty || label.isEmpty)
        }
    }

    private var aids: some View {
        Section {
            DisclosureGroup("C’est difficile en ce moment") {
                Text("Quand c’est lourd, commence par t’alléger. Écris du positif 17 secondes sur un sujet facile, comme la mer ou une chanson que tu aimes, puis reviens ici.")
                    .foregroundStyle(.secondary)
                NavigationLink("Ouvrir Focus 17/68") { FocusHoldView() }
            }
            DisclosureGroup("Demander des idées à l’IA") {
                TextField("Que va-t-il se passer\u{00A0}? (facultatif)", text: $context, axis: .vertical)
                Button {
                    Task { await ask() }
                } label: {
                    HStack {
                        Text(isAsking ? "Je cherche…" : ideas.isEmpty ? "Trois idées" : "Trois autres idées")
                        if isAsking { Spacer(); ProgressView() }
                    }
                }
                .disabled(isAsking || label.isEmpty)
                if let askError {
                    Text(askError).font(.callout).foregroundStyle(.red)
                }
                ForEach(ideas, id: \.self) { idea in
                    Button { intention = idea } label: {
                        HStack(alignment: .firstTextBaseline) {
                            Text(idea).foregroundStyle(Color.primary).multilineTextAlignment(.leading)
                            Spacer()
                            if intention == idea { Image(systemName: "checkmark").foregroundStyle(.purple) }
                        }
                    }
                }
            }
        }
    }

    private func savedSection(_ saved: (text: String, sent: Bool)) -> some View {
        Section {
            VStack(alignment: .leading, spacing: 12) {
                Label(label, systemImage: "checkmark").foregroundStyle(.purple).fontWeight(.medium)
                Text(saved.text).font(.title2.bold())
                Text("Lis-la une fois, lentement, et ressens-la. Ensuite, vis ton moment.").foregroundStyle(.secondary)
            }
            .padding(.vertical, 6)
            Button("Préparer un autre moment") { reset() }
        } footer: {
            if !saved.sent {
                Text("Elle est gardée sur ton iPhone et sera envoyée à la prochaine ouverture de l’app avec du réseau.")
            }
        }
    }

    // MARK: - Rappels

    private var reminders: some View {
        Section {
            ForEach(store.moments.filter(\.isOn)) { moment in
                Button {
                    open(SegmentRequest(key: moment.key, label: moment.label))
                } label: {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(moment.label).foregroundStyle(Color.primary)
                        Text(store.summary(of: moment)).font(.subheadline).foregroundStyle(.secondary)
                    }
                }
            }
            NavigationLink(store.moments.isEmpty ? "Choisir mes moments" : "Régler mes moments") {
                SegmentMomentsView()
            }
        } header: {
            Text("Mes rappels")
        } footer: {
            if store.moments.isEmpty {
                Text("Ton iPhone peut te demander une intention quand tu arrives au travail, quand tu rentres chez toi, ou à l’heure de ton choix.")
            }
        }
    }

    // MARK: - Les moments passés

    @ViewBuilder
    private var past: some View {
        if !outbox.pending.isEmpty {
            Section {
                ForEach(outbox.pending) { item in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(item.label).font(.subheadline).foregroundStyle(.secondary)
                        Text(item.intention)
                    }
                }
                Button("Envoyer maintenant") { Task { await outbox.flush(); await refresh() } }
            } header: {
                Text("En attente d’envoi")
            } footer: {
                if let error = outbox.lastError { Text(error) }
            }
        }

        Section {
            if let historyError {
                Text(historyError).foregroundStyle(.secondary)
            }
            ForEach(history.prefix(12)) { entry in
                VStack(alignment: .leading, spacing: 4) {
                    Text("\(Self.day(entry.createdAt)), \(entry.segmentLabel)").font(.subheadline).foregroundStyle(.secondary)
                    Text(entry.chosenIntention ?? "Sans intention notée")
                    if let outcome = entry.outcome {
                        Text(outcome).font(.subheadline.weight(.medium)).foregroundStyle(.purple)
                    } else if Self.isRecent(entry.createdAt) {
                        Menu("Comment c’était\u{00A0}?") {
                            ForEach(Self.outcomes, id: \.self) { outcome in
                                Button(outcome) { Task { await rate(entry, outcome) } }
                            }
                        }
                        .font(.subheadline)
                        .frame(minHeight: 36)
                    }
                }
                .padding(.vertical, 2)
            }
        } header: {
            if !history.isEmpty || historyError != nil { Text("Mes derniers moments") }
        } footer: {
            if let outcomeError { Text(outcomeError).foregroundStyle(.red) }
        }
    }

    // MARK: - Actions

    private func open(_ request: SegmentRequest) {
        let known = SegmentCatalog.all.contains { $0.key == request.key }
        saved = nil
        feeling = nil
        intention = ""
        ideas = []
        key = known ? request.key : "custom"
        customLabel = known ? "" : request.label
    }

    private func reset() {
        saved = nil
        feeling = nil
        intention = ""
        ideas = []
        context = ""
    }

    private func choose(_ item: String) {
        let isDraft = feeling.map { intention == SegmentCatalog.draft(key: key, feeling: $0) } ?? false
        if phrase.isEmpty || isDraft { intention = SegmentCatalog.draft(key: key, feeling: item) }
        feeling = item
    }

    private func save() async {
        isWriting = false
        isSaving = true
        let text = phrase
        let sent = await outbox.send(key: key, label: label, intention: text, intentions: ideas, context: context.isEmpty ? nil : context)
        isSaving = false
        saved = (text, sent)
        await refresh()
    }

    private func ask() async {
        isAsking = true
        askError = nil
        defer { isAsking = false }
        do {
            ideas = try await SegmentIntendingService.shared.proposeIntentions(
                segmentKey: key, segmentLabel: label, context: context, emotionalSetpoint: nil
            )
        } catch {
            askError = "L’IA ne répond pas. Tu peux écrire ta phrase toi-même, ou réessayer."
        }
    }

    private func rate(_ entry: SegmentIntendingEntry, _ outcome: String) async {
        outcomeError = nil
        do {
            try await SegmentIntendingService.shared.saveOutcome(entryId: entry.id, outcome: outcome)
            await refresh()
        } catch {
            outcomeError = "Pas enregistré. Vérifie ta connexion et réessaie."
        }
    }

    private func refresh() async {
        do {
            history = try await SegmentIntendingService.shared.loadHistory()
            historyError = nil
        } catch {
            // Vue quittée ou rafraîchissement interrompu : rien à signaler
            if !Task.isCancelled { historyError = error.localizedDescription }
        }
    }

    // MARK: - Dates

    private static func date(_ iso: String) -> Date? {
        // Supabase renvoie l'heure UTC avec des microsecondes ; la seconde suffit.
        try? Date(String(iso.prefix(19)) + "Z", strategy: .iso8601)
    }

    private static func day(_ iso: String) -> String {
        guard let date = date(iso) else { return String(iso.prefix(10)) }
        return date.formatted(.dateTime.weekday(.wide).day().month(.wide).locale(Locale(identifier: "fr_FR")))
    }

    /// Au-delà d'hier, on ne demande plus comment c'était.
    private static func isRecent(_ iso: String) -> Bool {
        guard let date = date(iso) else { return false }
        return Calendar.current.isDateInToday(date) || Calendar.current.isDateInYesterday(date)
    }
}
