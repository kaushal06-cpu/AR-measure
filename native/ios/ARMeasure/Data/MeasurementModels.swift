// ARMeasure/Data/MeasurementModels.swift
// Offline-first SwiftData persistence + optional opt-in cloud sync protocol.

import Foundation
import SwiftData

@Model
public final class SavedMeasurementEntity {
    @Attribute(.unique) public var id: UUID
    public var name: String
    public var tag: String
    public var modeRaw: String
    public var valueMeters: Double
    public var areaSqMeters: Double?
    public var errorMeters: Double
    public var calibrationFactor: Double
    public var encodedPointsJSON: Data
    public var screenshotPNG: Data?
    public var createdAt: Date
    public var syncedToCloud: Bool

    public init(
        id: UUID = UUID(),
        name: String,
        tag: String,
        modeRaw: String,
        valueMeters: Double,
        areaSqMeters: Double? = nil,
        errorMeters: Double,
        calibrationFactor: Double,
        encodedPointsJSON: Data,
        screenshotPNG: Data? = nil,
        createdAt: Date = .now,
        syncedToCloud: Bool = false
    ) {
        self.id = id
        self.name = name
        self.tag = tag
        self.modeRaw = modeRaw
        self.valueMeters = valueMeters
        self.areaSqMeters = areaSqMeters
        self.errorMeters = errorMeters
        self.calibrationFactor = calibrationFactor
        self.encodedPointsJSON = encodedPointsJSON
        self.screenshotPNG = screenshotPNG
        self.createdAt = createdAt
        self.syncedToCloud = syncedToCloud
    }
}

public protocol OptionalCloudSyncService: Sendable {
    var isOptedIn: Bool { get async }
    func uploadIfOptedIn(_ entityID: UUID) async throws
}
