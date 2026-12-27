//
//  SegmentAlarms.swift
//  Vibes Arc
//
//  Vraies alarmes (AlarmKit, iOS 26) pour les moments à heure fixe. Le bouton
//  « Mon intention » ouvre l'app sur le moment.
//

import ActivityKit
import AlarmKit
import AppIntents
import Foundation
import SwiftUI

nonisolated struct SegmentAlarmMetadata: AlarmMetadata {}

nonisolated struct OpenSegmentIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Définir mon intention"
    static let openAppWhenRun = true
    static let isDiscoverable = false

    @Parameter(title: "Clé du moment")
    var key: String

    @Parameter(title: "Moment")
    var label: String

    init() {}

    init(key: String, label: String) {
        self.key = key
        self.label = label
    }

    func perform() async throws -> some IntentResult {
        let key = key
        let label = label
        await MainActor.run { SegmentRouter.shared.open(key: key, label: label) }
        return .result()
    }
}

enum SegmentAlarms {
    static var isDenied: Bool { AlarmManager.shared.authorizationState == .denied }

    static func requestAuthorization() async -> Bool {
        do {
            return try await AlarmManager.shared.requestAuthorization() == .authorized
        } catch {
            print("[Segment] autorisation d'alarme : \(error)")
            return false
        }
    }

    /// Une alarme par moment, avec l'identifiant du moment : on remplace, on n'empile pas.
    static func apply(_ moments: [SegmentMoment]) async {
        let manager = AlarmManager.shared
        for alarm in (try? manager.alarms) ?? [] {
            try? manager.cancel(id: alarm.id)
        }
        guard manager.authorizationState == .authorized else { return }
        for moment in moments where moment.isOn && moment.usesAlarm {
            do {
                try await schedule(moment)
            } catch {
                print("[Segment] alarme non programmée (\(moment.label)) : \(error)")
            }
        }
    }

    private static func schedule(_ moment: SegmentMoment) async throws {
        guard case .time(let hour, let minute, let weekdaysOnly) = moment.trigger else { return }

        let workdays: [Locale.Weekday] = [.monday, .tuesday, .wednesday, .thursday, .friday]
        let days: [Locale.Weekday] = weekdaysOnly ? workdays : workdays + [.saturday, .sunday]
        let schedule = Alarm.Schedule.relative(.init(
            time: .init(hour: hour, minute: minute),
            repeats: .weekly(days)
        ))

        let alert = AlarmPresentation.Alert(
            title: LocalizedStringResource(stringLiteral: moment.label),
            secondaryButton: AlarmButton(text: "Mon intention", textColor: .white, systemImageName: "pencil"),
            secondaryButtonBehavior: .custom
        )
        let attributes = AlarmAttributes<SegmentAlarmMetadata>(
            presentation: AlarmPresentation(alert: alert),
            metadata: SegmentAlarmMetadata(),
            tintColor: .purple
        )
        let configuration = AlarmManager.AlarmConfiguration<SegmentAlarmMetadata>.alarm(
            schedule: schedule,
            attributes: attributes,
            secondaryIntent: OpenSegmentIntent(key: moment.key, label: moment.label)
        )
        _ = try await AlarmManager.shared.schedule(id: moment.id, configuration: configuration)
    }
}
