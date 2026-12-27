//
//  SegmentOutbox.swift
//  Vibes Arc
//
//  Ouverture d'un moment depuis une notification, et envoi des intentions. Sans réseau,
//  l'intention est gardée sur l'iPhone et repart à la prochaine ouverture.
//

import Foundation
import Observation

struct SegmentRequest: Equatable {
    let key: String
    let label: String
}

/// Moment demandé par une notification, une alarme ou un raccourci.
@Observable
final class SegmentRouter {
    static let shared = SegmentRouter()
    var request: SegmentRequest?

    func open(key: String, label: String) {
        request = SegmentRequest(key: key, label: label)
    }
}

nonisolated struct PendingIntention: Codable, Identifiable, Sendable {
    var id = UUID()
    let key: String
    let label: String
    let intention: String
    var intentions: [String] = []
    var context: String?
}

@Observable
final class SegmentOutbox {
    static let shared = SegmentOutbox()

    private(set) var pending: [PendingIntention]
    private(set) var lastError: String?
    private var isFlushing = false

    private static let storageKey = "segment_outbox_v1"

    private init() {
        let data = UserDefaults.standard.data(forKey: Self.storageKey) ?? Data()
        pending = (try? JSONDecoder().decode([PendingIntention].self, from: data)) ?? []
    }

    /// Garde d'abord, envoie ensuite : une coupure ne perd jamais une phrase. Renvoie true si elle est partie.
    @discardableResult
    func send(key: String, label: String, intention: String, intentions: [String] = [], context: String? = nil) async -> Bool {
        let item = PendingIntention(key: key, label: label, intention: intention, intentions: intentions, context: context)
        pending.append(item)
        persist()
        await flush()
        return !pending.contains { $0.id == item.id }
    }

    func flush() async {
        guard !isFlushing else { return }
        isFlushing = true
        defer { isFlushing = false }
        while let item = pending.first {
            do {
                try await SegmentIntendingService.shared.saveEntry(
                    segmentKey: item.key,
                    segmentLabel: item.label,
                    context: item.context,
                    intentions: item.intentions,
                    chosenIntention: item.intention,
                    emotionalSetpoint: nil
                )
                pending.removeAll { $0.id == item.id }
                persist()
                lastError = nil
            } catch {
                lastError = error.localizedDescription
                return
            }
        }
    }

    private func persist() {
        guard let data = try? JSONEncoder().encode(pending) else { return }
        UserDefaults.standard.set(data, forKey: Self.storageKey)
    }
}
