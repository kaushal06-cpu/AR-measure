// ARMeasure/Domain/MeasurementMath.swift
// Pure Swift 6 domain math isolated from ARKit/RealityKit for deterministic unit testing.

import Foundation
import simd

public enum MeasurementUnit: String, CaseIterable, Codable, Sendable {
    case millimeters = "mm"
    case centimeters = "cm"
    case meters = "m"
    case inches = "in"
    case feetInches = "ft_in"
}

public enum MeasurementMode: String, CaseIterable, Codable, Sendable {
    case distance
    case path
    case area
    case angle
    case height
}

public enum TrackingConfidence: String, Sendable {
    case lidarNormal
    case planeNormal
    case limitedMotion
    case lowLight
    case featurelessSurface

    public var canPlacePoint: Bool {
        self == .lidarNormal || self == .planeNormal
    }

    public var userHint: String {
        switch self {
        case .lidarNormal: return String(localized: "hint.ready_lidar", defaultValue: "LiDAR mesh ready. Tap to place point.")
        case .planeNormal: return String(localized: "hint.ready_plane", defaultValue: "Plane detected. Tap to place point.")
        case .limitedMotion: return String(localized: "hint.move_slowly", defaultValue: "Move slowly")
        case .lowLight: return String(localized: "hint.add_light", defaultValue: "Add more light")
        case .featurelessSurface: return String(localized: "hint.textured_surface", defaultValue: "Point at a textured surface")
        }
    }
}

public struct MeasurementMath {
    /// Euclidean distance between two 3D world-space points in meters.
    /// d = ||B - A||_2 = sqrt((Bx - Ax)^2 + (By - Ay)^2 + (Bz - Az)^2)
    public static func euclideanDistance(_ a: SIMD3<Float>, _ b: SIMD3<Float>) -> Double {
        Double(simd_distance(a, b))
    }

    /// Total length of an open multi-point path in meters.
    public static func polylineLength(_ points: [SIMD3<Float>]) -> Double {
        guard points.count >= 2 else { return 0 }
        return zip(points, points.dropFirst()).reduce(0) { acc, pair in
            acc + euclideanDistance(pair.0, pair.1)
        }
    }

    /// Perimeter of a closed 3D polygon in meters.
    public static func polygonPerimeter(_ points: [SIMD3<Float>]) -> Double {
        guard points.count >= 3 else { return polylineLength(points) }
        return polylineLength(points) + euclideanDistance(points.last!, points.first!)
    }

    /// Computes exact 3D surface area in square meters using Newell's method.
    /// Works accurately for horizontal floors, vertical walls, and sloped planes.
    public static func polygonArea3D(_ points: [SIMD3<Float>]) -> Double {
        guard points.count >= 3 else { return 0 }
        var normal = SIMD3<Double>(0, 0, 0)
        for i in 0..<points.count {
            let curr = SIMD3<Double>(points[i])
            let next = SIMD3<Double>(points[(i + 1) % points.count])
            normal.x += (curr.y - next.y) * (curr.z + next.z)
            normal.y += (curr.z - next.z) * (curr.x + next.x)
            normal.z += (curr.x - next.x) * (curr.y + next.y)
        }
        return 0.5 * simd_length(normal)
    }

    /// Interior angle in degrees [0, 180] at vertex B formed by rays BA and BC.
    public static func angleDegrees(a: SIMD3<Float>, vertex b: SIMD3<Float>, c: SIMD3<Float>) -> Double {
        let ba = SIMD3<Double>(a - b)
        let bc = SIMD3<Double>(c - b)
        let magBA = simd_length(ba)
        let magBC = simd_length(bc)
        guard magBA > 1e-6, magBC > 1e-6 else { return 0 }
        let cosTheta = max(-1.0, min(1.0, simd_dot(ba, bc) / (magBA * magBC)))
        return acos(cosTheta) * 180.0 / .pi
    }

    /// Vertical height difference along the gravity-aligned Y axis in meters.
    public static func verticalHeight(_ a: SIMD3<Float>, _ b: SIMD3<Float>) -> Double {
        Double(abs(b.y - a.y))
    }

    /// Trimmed-mean multi-frame smoothing: rejects the single furthest outlier when >= 4 samples exist.
    public static func smoothSamples(_ samples: [SIMD3<Float>]) -> SIMD3<Float> {
        guard !samples.isEmpty else { return .zero }
        guard samples.count > 2 else {
            return samples.reduce(.zero, +) / Float(samples.count)
        }
        let centroid = samples.reduce(.zero, +) / Float(samples.count)
        var filtered = samples
        if samples.count >= 4 {
            if let outlierIndex = samples.enumerated().max(by: {
                simd_distance($0.element, centroid) < simd_distance($1.element, centroid)
            })?.offset {
                filtered.remove(at: outlierIndex)
            }
        }
        return filtered.reduce(.zero, +) / Float(filtered.count)
    }

    /// Calibration factor = knownMeters / measuredMeters.
    public static func calibrationResult(measuredMeters: Double, knownMeters: Double) -> (factor: Double, errorPercent: Double) {
        guard measuredMeters > 1e-6, knownMeters > 1e-6 else { return (1.0, 0.0) }
        let factor = knownMeters / measuredMeters
        let errorPercent = ((measuredMeters - knownMeters) / knownMeters) * 100.0
        return (factor, errorPercent)
    }

    /// Estimated +/- error margin in meters based on tracking mode and span.
    public static func estimatedErrorMeters(distanceMeters: Double, confidence: TrackingConfidence) -> Double {
        let baseFloor = (confidence == .lidarNormal) ? 0.002 : 0.005
        let pct = (confidence == .lidarNormal) ? 0.008 : 0.018
        return baseFloor + distanceMeters * pct
    }

    /// Formats meters into the user's selected display unit.
    public static func formatDistance(_ meters: Double, unit: MeasurementUnit) -> String {
        let safe = max(0, meters)
        switch unit {
        case .millimeters:
            return String(format: "%.1f mm", safe * 1000.0)
        case .centimeters:
            return String(format: "%.1f cm", safe * 100.0)
        case .meters:
            return String(format: "%.3f m", safe)
        case .inches:
            return String(format: "%.2f in", safe / 0.0254)
        case .feetInches:
            let totalInches = safe / 0.0254
            var feet = Int(floor(totalInches / 12.0))
            var rem = totalInches - Double(feet) * 12.0
            if rem >= 11.95 {
                feet += 1
                rem = 0
            }
            return String(format: "%d' %.1f\"", feet, rem)
        }
    }
}
