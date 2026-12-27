//
//  SegmentMomentsView.swift
//  Vibes Arc
//
//  Choisir quand l'iPhone demande une intention : à une heure, en arrivant ou en partant d'un lieu.
//

import CoreLocation
import MapKit
import SwiftUI
import UIKit
import UserNotifications

struct SegmentMomentsView: View {
    private let store = SegmentMomentStore.shared
    @State private var editing: SegmentMoment?
    @State private var editingPlace: SegmentPlace?
    @State private var notificationsDenied = false
    @State private var locationDenied = false
    @Environment(\.scenePhase) private var scenePhase

    private var needsLocation: Bool { store.moments.contains { $0.isOn && $0.trigger.placeID != nil } }
    private var needsAlarm: Bool { store.moments.contains { $0.isOn && $0.usesAlarm } }

    var body: some View {
        List {
            warnings

            Section {
                ForEach(store.moments) { moment in
                    HStack {
                        Button { editing = moment } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(moment.label).foregroundStyle(Color.primary)
                                Text(store.summary(of: moment) + (moment.usesAlarm ? ", alarme" : ""))
                                    .font(.subheadline).foregroundStyle(.secondary)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .contentShape(.rect)
                        }
                        .buttonStyle(.plain)
                        Toggle(moment.label, isOn: Binding(
                            get: { moment.isOn },
                            set: { isOn in
                                var changed = moment
                                changed.isOn = isOn
                                store.save(changed)
                            }
                        ))
                        .labelsHidden()
                    }
                }
                .onDelete { offsets in offsets.map { store.moments[$0] }.forEach(store.delete) }

                Button("Ajouter un moment", systemImage: "plus") {
                    editing = SegmentMoment(key: "work_arrival", label: "Arrivée au travail", trigger: .time(hour: 8, minute: 30, weekdaysOnly: true))
                }
            } header: {
                Text("Moments")
            } footer: {
                Text("Trois à cinq moments suffisent. Au-delà, on finit par ne plus les voir.")
            }

            Section {
                ForEach(store.places) { place in
                    Button { editingPlace = place } label: {
                        Text(place.name).foregroundStyle(Color.primary)
                    }
                }
                .onDelete { offsets in offsets.map { store.places[$0] }.forEach(store.delete) }

                Button("Ajouter un lieu", systemImage: "plus") { editingPlace = .new }
            } header: {
                Text("Lieux")
            } footer: {
                Text("Tes lieux restent sur cet iPhone. C’est iOS qui remarque ton arrivée, parfois avec quelques minutes de retard. Supprimer un lieu supprime ses moments.")
            }

            Section {
                Text("En voiture, à la fin de ton réveil ou quand le mode Sommeil s’arrête\u{00A0}: dans l’app Raccourcis, crée une automatisation et choisis l’action «\u{00A0}Demander une intention\u{00A0}» de Vibes Arc.")
                    .foregroundStyle(.secondary)
            } header: {
                Text("D’autres moments")
            }
        }
        .navigationTitle("Mes moments")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(item: $editing) { SegmentMomentEditor(moment: $0) }
        .sheet(item: $editingPlace) { SegmentPlaceEditor(place: $0) { _ in } }
        .task { await checkPermissions() }
        .onChange(of: store.moments) { Task { await checkPermissions() } }
        .onChange(of: scenePhase) { _, phase in
            guard phase == .active else { return }
            Task { await checkPermissions() }
        }
    }

    @ViewBuilder
    private var warnings: some View {
        if notificationsDenied || (needsLocation && locationDenied) || (needsAlarm && SegmentAlarms.isDenied) {
            Section {
                if notificationsDenied {
                    Text("Les notifications sont refusées\u{00A0}: ton iPhone ne pourra rien te demander.")
                }
                if needsLocation && locationDenied {
                    Text("La position est refusée ou approximative\u{00A0}: les moments liés à un lieu ne se déclencheront pas.")
                }
                if needsAlarm && SegmentAlarms.isDenied {
                    Text("Les alarmes sont refusées\u{00A0}: tes moments en alarme ne sonneront pas.")
                }
                if let url = URL(string: UIApplication.openSettingsURLString) {
                    Link("Ouvrir les réglages", destination: url)
                }
            }
        }
    }

    private func checkPermissions() async {
        notificationsDenied = await NotificationScheduler.authorizationStatus() == .denied
        let manager = CLLocationManager()
        locationDenied = [.denied, .restricted].contains(manager.authorizationStatus)
            || (manager.authorizationStatus != .notDetermined && manager.accuracyAuthorization == .reducedAccuracy)
    }
}

// MARK: - Un moment

private struct SegmentMomentEditor: View {
    enum When: Hashable { case time, arrive, leave }

    @Environment(\.dismiss) private var dismiss
    private let store = SegmentMomentStore.shared
    private let original: SegmentMoment

    @State private var key: String
    @State private var customLabel: String
    @State private var when: When
    @State private var time: Date
    @State private var weekdaysOnly: Bool
    @State private var placeID: UUID?
    @State private var style: SegmentReminderStyle
    @State private var newPlace: SegmentPlace?
    @State private var isSaving = false

    init(moment: SegmentMoment) {
        original = moment
        _key = State(initialValue: moment.key)
        _customLabel = State(initialValue: moment.key == "custom" ? moment.label : "")
        _style = State(initialValue: moment.style)
        var hour = 8, minute = 30, weekdays = false, place: UUID?, kind = When.time
        switch moment.trigger {
        case .time(let h, let m, let w): (hour, minute, weekdays) = (h, m, w)
        case .arrive(let id): (kind, place) = (.arrive, id)
        case .leave(let id): (kind, place) = (.leave, id)
        }
        _when = State(initialValue: kind)
        _placeID = State(initialValue: place)
        _weekdaysOnly = State(initialValue: weekdays)
        _time = State(initialValue: Calendar.current.date(bySettingHour: hour, minute: minute, second: 0, of: .now) ?? .now)
    }

    private var label: String {
        if key == "custom" { return customLabel.trimmingCharacters(in: .whitespaces) }
        return SegmentCatalog.all.first { $0.key == key }?.label ?? key
    }

    private var isValid: Bool { !label.isEmpty && (when == .time || store.place(placeID) != nil) }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("Moment", selection: $key) {
                        ForEach(SegmentCatalog.all) { Text($0.label).tag($0.key) }
                        Text("Un moment à moi").tag("custom")
                    }
                    if key == "custom" { TextField("Nom du moment", text: $customLabel) }
                }

                Section {
                    Picker("Quand me demander", selection: $when) {
                        Text("À une heure").tag(When.time)
                        Text("En arrivant").tag(When.arrive)
                        Text("En partant").tag(When.leave)
                    }
                    .pickerStyle(.segmented)

                    if when == .time {
                        DatePicker("Heure", selection: $time, displayedComponents: .hourAndMinute)
                        Toggle("Du lundi au vendredi seulement", isOn: $weekdaysOnly)
                    } else {
                        if !store.places.isEmpty {
                            Picker("Lieu", selection: $placeID) {
                                Text("Choisir").tag(UUID?.none)
                                ForEach(store.places) { Text($0.name).tag(UUID?.some($0.id)) }
                            }
                        }
                        Button("Ajouter un lieu", systemImage: "plus") { newPlace = .new }
                    }
                }

                if when == .time {
                    Section {
                        Picker("Comment", selection: $style) {
                            Text("Notification").tag(SegmentReminderStyle.notification)
                            Text("Alarme").tag(SegmentReminderStyle.alarm)
                        }
                        .pickerStyle(.segmented)
                    } footer: {
                        Text(style == .alarm
                             ? "L’alarme sonne même en mode silencieux ou Ne pas déranger, jusqu’à ce que tu l’arrêtes."
                             : "Tu peux répondre depuis la notification, sans ouvrir l’app.")
                    }
                } else {
                    Section {
                        Text("Pour un lieu, iOS ne permet qu’une notification\u{00A0}: une alarme doit connaître son heure d’avance.")
                            .foregroundStyle(.secondary)
                    }
                }
            }
            .navigationTitle("Moment")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Annuler") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Garder") { Task { await save() } }.disabled(!isValid || isSaving)
                }
            }
            .sheet(item: $newPlace) { place in
                SegmentPlaceEditor(place: place) { placeID = $0.id }
            }
        }
    }

    private func save() async {
        isSaving = true
        var moment = original
        moment.key = key
        moment.label = label
        moment.style = style
        moment.isOn = true
        switch (when, placeID) {
        case (.arrive, let id?): moment.trigger = .arrive(placeID: id)
        case (.leave, let id?): moment.trigger = .leave(placeID: id)
        default:
            let parts = Calendar.current.dateComponents([.hour, .minute], from: time)
            moment.trigger = .time(hour: parts.hour ?? 8, minute: parts.minute ?? 0, weekdaysOnly: weekdaysOnly)
        }
        // On demande l'autorisation au moment où elle devient utile, puis on programme.
        if moment.usesAlarm {
            _ = await SegmentAlarms.requestAuthorization()
        } else {
            _ = await NotificationScheduler.requestAuthorization()
        }
        store.save(moment)
        dismiss()
    }
}

// MARK: - Un lieu

extension SegmentPlace {
    /// Sans coordonnées : l'éditeur s'ouvre sur la position actuelle.
    static var new: SegmentPlace { SegmentPlace(name: "", latitude: 0, longitude: 0) }
    var isNew: Bool { latitude == 0 && longitude == 0 }
}

private struct SegmentPlaceEditor: View {
    @Environment(\.dismiss) private var dismiss
    let onSave: (SegmentPlace) -> Void

    @State private var place: SegmentPlace
    @State private var camera: MapCameraPosition
    @State private var center: CLLocationCoordinate2D?
    @State private var locationManager = CLLocationManager()

    init(place: SegmentPlace, onSave: @escaping (SegmentPlace) -> Void) {
        self.onSave = onSave
        _place = State(initialValue: place)
        if place.isNew {
            _camera = State(initialValue: .userLocation(fallback: .automatic))
            _center = State(initialValue: nil)
        } else {
            _camera = State(initialValue: .region(MKCoordinateRegion(center: place.coordinate, latitudinalMeters: 900, longitudinalMeters: 900)))
            _center = State(initialValue: place.coordinate)
        }
    }

    private var name: String { place.name.trimmingCharacters(in: .whitespaces) }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Maison, bureau, salle de sport", text: $place.name)
                }
                Section {
                    Map(position: $camera) {
                        UserAnnotation()
                        if let center {
                            MapCircle(center: center, radius: place.radius)
                                .foregroundStyle(.purple.opacity(0.18))
                                .stroke(.purple, lineWidth: 1.5)
                        }
                    }
                    .mapControls {
                        MapUserLocationButton()
                        MapScaleView()
                    }
                    .onMapCameraChange(frequency: .continuous) { center = $0.region.center }
                    .overlay {
                        Image(systemName: "mappin")
                            .font(.title)
                            .foregroundStyle(.purple)
                            .offset(y: -14)
                            .allowsHitTesting(false)
                            .accessibilityHidden(true)
                    }
                    .frame(height: 320)
                    .listRowInsets(EdgeInsets())

                    VStack(alignment: .leading) {
                        Text("Zone de \(Int(place.radius)) mètres autour du repère")
                        Slider(value: $place.radius, in: 100...500, step: 50) { Text("Taille de la zone") }
                    }
                } footer: {
                    Text("Déplace la carte pour mettre le repère sur ton lieu. Zoome pour être précis.")
                }
            }
            .navigationTitle("Lieu")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Annuler") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Garder") { save() }.disabled(name.isEmpty || center == nil)
                }
            }
            .onAppear {
                if locationManager.authorizationStatus == .notDetermined { locationManager.requestWhenInUseAuthorization() }
            }
        }
    }

    private func save() {
        guard let center else { return }
        place.name = name
        place.latitude = center.latitude
        place.longitude = center.longitude
        SegmentMomentStore.shared.save(place)
        onSave(place)
        dismiss()
    }
}
