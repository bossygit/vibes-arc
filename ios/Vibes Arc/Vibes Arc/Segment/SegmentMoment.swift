//
//  SegmentMoment.swift
//  Vibes Arc
//
//  Segment Intending : les moments qui déclenchent un rappel (heure ou lieu),
//  et les phrases de départ. Mêmes clés et mêmes phrases que la version web.
//

import CoreLocation
import Foundation
import Observation

// MARK: - Modèles

nonisolated struct SegmentPlace: Codable, Identifiable, Hashable, Sendable {
    var id = UUID()
    var name: String
    var latitude: Double
    var longitude: Double
    /// iOS n'est pas fiable en dessous d'une centaine de mètres.
    var radius: Double = 150

    var coordinate: CLLocationCoordinate2D {
        CLLocationCoordinate2D(latitude: latitude, longitude: longitude)
    }
}

nonisolated enum SegmentTrigger: Codable, Hashable, Sendable {
    case time(hour: Int, minute: Int, weekdaysOnly: Bool)
    case arrive(placeID: UUID)
    case leave(placeID: UUID)

    var placeID: UUID? {
        switch self {
        case .time: return nil
        case .arrive(let id), .leave(let id): return id
        }
    }
}

nonisolated enum SegmentReminderStyle: String, Codable, Hashable, Sendable {
    case notification
    case alarm
}

nonisolated struct SegmentMoment: Codable, Identifiable, Hashable, Sendable {
    var id = UUID()
    /// Clé prédéfinie, ou « custom »
    var key: String
    var label: String
    var trigger: SegmentTrigger
    var style: SegmentReminderStyle = .notification
    var isOn = true

    /// Une alarme ne peut sonner qu'à une heure connue d'avance.
    var usesAlarm: Bool {
        if case .time = trigger { return style == .alarm }
        return false
    }
}

// MARK: - Catalogue

nonisolated enum SegmentCatalog {
    static let all: [SegmentDefinition] = [
        SegmentDefinition(key: "wake", label: "Réveil au lit", emoji: "🛏️"),
        SegmentDefinition(key: "morning_prep", label: "Préparation matinale", emoji: "🚿"),
        SegmentDefinition(key: "breakfast", label: "Repas / Petit-déjeuner", emoji: "🥣"),
        SegmentDefinition(key: "phone_call", label: "Appel téléphonique", emoji: "📞"),
        SegmentDefinition(key: "commute", label: "Trajet / Déplacement", emoji: "🚗"),
        SegmentDefinition(key: "work_arrival", label: "Arrivée au travail", emoji: "🏢"),
        SegmentDefinition(key: "deep_work", label: "Travail profond", emoji: "🧠"),
        SegmentDefinition(key: "meeting", label: "Réunion / Rendez-vous", emoji: "🤝"),
        SegmentDefinition(key: "money", label: "Négociation / Argent", emoji: "💰"),
        SegmentDefinition(key: "return_home", label: "Retour à la maison", emoji: "🏠"),
        SegmentDefinition(key: "evening", label: "Soirée", emoji: "🌙"),
        SegmentDefinition(key: "sleep", label: "Coucher / Sommeil", emoji: "😴"),
    ]

    static let feelings = ["calme", "confiance", "légèreté", "clarté", "joie", "gratitude", "patience", "énergie"]

    /// Une phrase de départ, au présent, que l'on ajuste avec ses mots.
    static func draft(key: String, feeling: String) -> String {
        switch key {
        case "wake": return "Je commence cette journée avec \(feeling)."
        case "morning_prep": return "Je me prépare avec \(feeling)."
        case "breakfast": return "Je savoure ce repas avec \(feeling)."
        case "phone_call": return "J’écoute et je parle avec \(feeling)."
        case "commute": return "Je fais ce trajet avec \(feeling), et j’arrive bien."
        case "work_arrival": return "J’arrive au travail avec \(feeling)."
        case "deep_work": return "Je travaille avec \(feeling), une chose à la fois."
        case "meeting": return "J’entre dans cette réunion avec \(feeling)."
        case "money": return "Je parle d’argent avec \(feeling)."
        case "return_home": return "Je rentre chez moi avec \(feeling)."
        case "evening": return "Je passe cette soirée avec \(feeling)."
        case "sleep": return "Je termine cette journée avec \(feeling), et je laisse le reste à demain."
        default: return "Je vis ce moment avec \(feeling)."
        }
    }

    static func capitalized(_ text: String) -> String {
        text.prefix(1).uppercased() + text.dropFirst()
    }
}

// MARK: - Stockage (cet iPhone)

@Observable
final class SegmentMomentStore {
    static let shared = SegmentMomentStore()

    private(set) var moments: [SegmentMoment]
    private(set) var places: [SegmentPlace]

    private static let momentsKey = "segment_moments_v1"
    private static let placesKey = "segment_places_v1"

    private init() {
        moments = Self.read(Self.momentsKey) ?? []
        places = Self.read(Self.placesKey) ?? []
    }

    func place(_ id: UUID?) -> SegmentPlace? {
        guard let id else { return nil }
        return places.first { $0.id == id }
    }

    func save(_ moment: SegmentMoment) {
        if let index = moments.firstIndex(where: { $0.id == moment.id }) {
            moments[index] = moment
        } else {
            moments.append(moment)
        }
        persist()
    }

    func delete(_ moment: SegmentMoment) {
        moments.removeAll { $0.id == moment.id }
        persist()
    }

    func save(_ place: SegmentPlace) {
        if let index = places.firstIndex(where: { $0.id == place.id }) {
            places[index] = place
        } else {
            places.append(place)
        }
        persist()
    }

    /// Supprimer un lieu supprime aussi les moments qui en dépendent : ils ne pourraient plus se déclencher.
    func delete(_ place: SegmentPlace) {
        places.removeAll { $0.id == place.id }
        moments.removeAll { $0.trigger.placeID == place.id }
        persist()
    }

    /// « En arrivant : Maison », « 06:30, du lundi au vendredi »
    func summary(of moment: SegmentMoment) -> String {
        switch moment.trigger {
        case .time(let hour, let minute, let weekdaysOnly):
            let time = String(format: "%02d:%02d", hour, minute)
            return "\(time), \(weekdaysOnly ? "du lundi au vendredi" : "tous les jours")"
        case .arrive(let id):
            return "En arrivant\u{00A0}: \(place(id)?.name ?? "lieu supprimé")"
        case .leave(let id):
            return "En partant\u{00A0}: \(place(id)?.name ?? "lieu supprimé")"
        }
    }

    private func persist() {
        Self.write(moments, Self.momentsKey)
        Self.write(places, Self.placesKey)
        SegmentReminders.apply(moments: moments, places: places)
    }

    private static func read<T: Decodable>(_ key: String) -> T? {
        guard let data = UserDefaults.standard.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(T.self, from: data)
    }

    private static func write<T: Encodable>(_ value: T, _ key: String) {
        guard let data = try? JSONEncoder().encode(value) else { return }
        UserDefaults.standard.set(data, forKey: key)
    }
}
