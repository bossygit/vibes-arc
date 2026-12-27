//
//  Vibes_ArcApp.swift
//  Vibes Arc
//
//  Created by smartvision on 11/03/2026.
//

import SwiftUI
import UserNotifications

@main
struct Vibes_ArcApp: App {
    init() {
        _ = WidgetSharedStorage.ensureDeviceId()
        // Avant la fin du lancement : sinon la réponse à une notification est perdue.
        UNUserNotificationCenter.current().delegate = SegmentNotificationDelegate.shared
        SegmentReminders.registerCategory()
        Task {
            // Replanifier tôt au lancement (skip si journée complète).
            await NotificationScheduler.refreshSchedule()
        }
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}
