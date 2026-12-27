//
//  SegmentReminders.swift
//  Vibes Arc
//
//  Programme les rappels Segment Intending :
//  - lieux : iOS surveille lui-même la zone et affiche la notification, même app fermée
//    (la position « pendant l'utilisation » suffit, l'app ne reçoit aucun suivi) ;
//  - heures : notification, ou vraie alarme (AlarmKit) qui sonne même en mode silencieux.
//

import CoreLocation
import Foundation
import UserNotifications

enum SegmentReminders {
    static let identifierPrefix = "vibes-arc-segment-"
    static let categoryIdentifier = "SEGMENT_INTENTION"
    static let writeAction = "segment.write"
    static let feelingActionPrefix = "segment.feeling."
    /// Trois ressentis proposés directement dans la notification.
    static let quickFeelings = ["calme", "confiance", "joie"]

    nonisolated static let keyField = "segmentKey"
    nonisolated static let labelField = "segmentLabel"

    /// Les programmations se suivent : deux changements rapprochés ne se mélangent pas.
    private static var current: Task<Void, Never>?

    static func registerCategory() {
        let quick = quickFeelings.map {
            UNNotificationAction(identifier: feelingActionPrefix + $0, title: "Avec \($0)", options: [])
        }
        let write = UNTextInputNotificationAction(
            identifier: writeAction,
            title: "Écrire mon intention",
            options: [],
            textInputButtonTitle: "Garder",
            textInputPlaceholder: "Une phrase au présent"
        )
        let category = UNNotificationCategory(
            identifier: categoryIdentifier,
            actions: quick + [write],
            intentIdentifiers: [],
            options: []
        )
        UNUserNotificationCenter.current().setNotificationCategories([category])
    }

    static func apply(moments: [SegmentMoment], places: [SegmentPlace]) {
        let previous = current
        current = Task {
            await previous?.value
            await schedule(moments: moments, places: places)
            await SegmentAlarms.apply(moments)
        }
    }

    /// Demande une intention tout de suite (raccourcis et automatisations iOS).
    static func askNow(key: String, label: String) async throws {
        let request = UNNotificationRequest(
            identifier: identifierPrefix + "now-" + key,
            content: content(key: key, label: label),
            trigger: nil
        )
        try await UNUserNotificationCenter.current().add(request)
    }

    private static func schedule(moments: [SegmentMoment], places: [SegmentPlace]) async {
        let center = UNUserNotificationCenter.current()
        let old = await center.pendingNotificationRequests()
            .map(\.identifier)
            .filter { $0.hasPrefix(identifierPrefix) }
        center.removePendingNotificationRequests(withIdentifiers: old)

        for moment in moments where moment.isOn && !moment.usesAlarm {
            for (index, trigger) in triggers(for: moment, places: places).enumerated() {
                let request = UNNotificationRequest(
                    identifier: "\(identifierPrefix)\(moment.id.uuidString)-\(index)",
                    content: content(key: moment.key, label: moment.label),
                    trigger: trigger
                )
                do {
                    try await center.add(request)
                } catch {
                    print("[Segment] rappel non programmé (\(moment.label)) : \(error)")
                }
            }
        }
    }

    private static func triggers(for moment: SegmentMoment, places: [SegmentPlace]) -> [UNNotificationTrigger] {
        switch moment.trigger {
        case .time(let hour, let minute, let weekdaysOnly):
            // Dans le calendrier grégorien, 1 = dimanche : lundi à vendredi = 2 à 6.
            let days: [Int?] = weekdaysOnly ? [2, 3, 4, 5, 6] : [nil]
            return days.map { day in
                var components = DateComponents()
                components.hour = hour
                components.minute = minute
                components.weekday = day
                return UNCalendarNotificationTrigger(dateMatching: components, repeats: true)
            }
        case .arrive(let placeID), .leave(let placeID):
            guard let place = places.first(where: { $0.id == placeID }) else { return [] }
            let region = CLCircularRegion(
                center: place.coordinate,
                radius: max(100, place.radius),
                identifier: moment.id.uuidString
            )
            if case .arrive = moment.trigger {
                region.notifyOnEntry = true
                region.notifyOnExit = false
            } else {
                region.notifyOnEntry = false
                region.notifyOnExit = true
            }
            return [UNLocationNotificationTrigger(region: region, repeats: true)]
        }
    }

    private static func content(key: String, label: String) -> UNMutableNotificationContent {
        let content = UNMutableNotificationContent()
        content.title = label
        content.body = "Comment veux-tu vivre ce moment\u{00A0}?"
        content.sound = .default
        content.categoryIdentifier = categoryIdentifier
        content.threadIdentifier = "segment"
        content.userInfo = [keyField: key, labelField: label]
        return content
    }
}

// MARK: - Réponses aux notifications

final class SegmentNotificationDelegate: NSObject, UNUserNotificationCenterDelegate {
    static let shared = SegmentNotificationDelegate()

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        // Les autres notifications (coach) gardent leur comportement : rien quand l'app est ouverte.
        notification.request.content.categoryIdentifier == SegmentReminders.categoryIdentifier ? [.banner, .list, .sound] : []
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse
    ) async {
        let content = response.notification.request.content
        guard content.categoryIdentifier == SegmentReminders.categoryIdentifier,
              let key = content.userInfo[SegmentReminders.keyField] as? String,
              let label = content.userInfo[SegmentReminders.labelField] as? String
        else { return }

        if let typed = (response as? UNTextInputNotificationResponse)?.userText.trimmingCharacters(in: .whitespacesAndNewlines) {
            // Validée vide : on ouvre l'app plutôt que de perdre le geste.
            guard !typed.isEmpty else { return SegmentRouter.shared.open(key: key, label: label) }
            await SegmentOutbox.shared.send(key: key, label: label, intention: typed)
        } else if response.actionIdentifier.hasPrefix(SegmentReminders.feelingActionPrefix) {
            let feeling = String(response.actionIdentifier.dropFirst(SegmentReminders.feelingActionPrefix.count))
            await SegmentOutbox.shared.send(key: key, label: label, intention: SegmentCatalog.draft(key: key, feeling: feeling))
        } else if response.actionIdentifier == UNNotificationDefaultActionIdentifier {
            SegmentRouter.shared.open(key: key, label: label)
        }
    }
}
