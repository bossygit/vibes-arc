//
//  SegmentMomentTests.swift
//  Vibes ArcTests
//

import Foundation
import Testing
@testable import Vibes_Arc

@MainActor
struct SegmentMomentTests {

    @Test func chaqueMomentAUnePhraseAvecLeRessenti() {
        for segment in SegmentCatalog.all {
            for feeling in SegmentCatalog.feelings {
                #expect(SegmentCatalog.draft(key: segment.key, feeling: feeling).contains("avec \(feeling)"))
            }
        }
    }

    @Test func leCatalogueEtLesRaccourcisOntLesMemesCles() {
        #expect(Set(SegmentCatalog.all.map(\.key)) == Set(SegmentMomentOption.caseDisplayRepresentations.keys.map(\.rawValue)))
    }

    @Test func uneAlarmeDemandeUneHeure() {
        let time = SegmentMoment(key: "wake", label: "Réveil", trigger: .time(hour: 6, minute: 0, weekdaysOnly: false), style: .alarm)
        let place = SegmentMoment(key: "return_home", label: "Maison", trigger: .arrive(placeID: UUID()), style: .alarm)
        #expect(time.usesAlarm)
        #expect(!place.usesAlarm)
    }

    @Test func unMomentSurvitALaSauvegarde() throws {
        let moment = SegmentMoment(key: "commute", label: "Trajet", trigger: .leave(placeID: UUID()))
        let copy = try JSONDecoder().decode(SegmentMoment.self, from: JSONEncoder().encode(moment))
        #expect(copy == moment)
    }
}
