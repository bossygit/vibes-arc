//
//  SegmentShortcut.swift
//  Vibes Arc
//
//  Action « Demander une intention » pour l'app Raccourcis. Elle permet de brancher les
//  automatisations d'iOS : voiture (CarPlay, Bluetooth), fin du réveil, mode Sommeil…
//

import AppIntents
import Foundation

nonisolated enum SegmentMomentOption: String, AppEnum {
    case wake, morning_prep, breakfast, phone_call, commute, work_arrival
    case deep_work, meeting, money, return_home, evening, sleep

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Moment"

    static let caseDisplayRepresentations: [SegmentMomentOption: DisplayRepresentation] = [
        .wake: "Réveil au lit",
        .morning_prep: "Préparation matinale",
        .breakfast: "Repas / Petit-déjeuner",
        .phone_call: "Appel téléphonique",
        .commute: "Trajet / Déplacement",
        .work_arrival: "Arrivée au travail",
        .deep_work: "Travail profond",
        .meeting: "Réunion / Rendez-vous",
        .money: "Négociation / Argent",
        .return_home: "Retour à la maison",
        .evening: "Soirée",
        .sleep: "Coucher / Sommeil",
    ]
}

nonisolated struct AskSegmentIntentionIntent: AppIntent {
    static let title: LocalizedStringResource = "Demander une intention"
    static let description = IntentDescription("Envoie une notification qui te demande comment tu veux vivre un moment.")

    @Parameter(title: "Moment")
    var moment: SegmentMomentOption

    init() {}

    func perform() async throws -> some IntentResult {
        let key = moment.rawValue
        let label = SegmentCatalog.all.first { $0.key == key }?.label ?? "Ce moment"
        try await SegmentReminders.askNow(key: key, label: label)
        return .result()
    }
}
