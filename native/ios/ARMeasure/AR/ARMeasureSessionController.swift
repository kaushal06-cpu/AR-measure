// ARMeasure/AR/ARMeasureSessionController.swift
// Swift 6 ARKit + RealityKit controller with LiDAR scene reconstruction, fallback raycasting,
// multi-frame smoothing, draggable 3D anchors, and thermal throttling management.

import ARKit
import Combine
import RealityKit
import UIKit

@MainActor
public final class ARMeasureSessionController: NSObject, ObservableObject, ARSessionDelegate {
    @Published public private(set) var trackingConfidence: TrackingConfidence = .limitedMotion
    @Published public private(set) var hasLiDAR: Bool = ARWorldTrackingConfiguration.supportsSceneReconstruction(.mesh)
    @Published public private(set) var isThermalThrottled: Bool = false
    @Published public private(set) var isFlashlightOn: Bool = false

    public weak var arView: ARView?
    private var frameSampleBuffer: [SIMD3<Float>] = []
    private let maxSamples = 6
    private var anchorEntities: [UUID: AnchorEntity] = [:]

    public override init() {
        super.init()
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleThermalStateChange),
            name: ProcessInfo.thermalStateDidChangeNotification,
            object: nil
        )
    }

    public static func isDeviceSupported() -> Bool {
        ARWorldTrackingConfiguration.isSupported
    }

    public func configureSession(on view: ARView) {
        self.arView = view
        view.session.delegate = self

        let config = ARWorldTrackingConfiguration()
        config.planeDetection = [.horizontal, .vertical]
        config.environmentTexturing = .automatic

        // Prefer LiDAR mesh + smoothed scene depth when hardware supports it
        if ARWorldTrackingConfiguration.supportsSceneReconstruction(.mesh) {
            config.sceneReconstruction = .mesh
        }
        if ARWorldTrackingConfiguration.supportsFrameSemantics(.smoothedSceneDepth) {
            config.frameSemantics.insert(.smoothedSceneDepth)
        }

        // 60 fps target; reduced dynamically under thermal throttling
        view.renderOptions = [.disableMotionBlur, .disableGroundingShadows]
        view.session.run(config, options: [.resetTracking, .removeExistingAnchors])
    }

    public func pauseSession() {
        arView?.session.pause()
    }

    /// Raycasts from screen point using the highest-fidelity target available:
    /// 1) Existing plane geometry, 2) Estimated plane / LiDAR mesh via ARKit raycastQuery.
    public func sampleWorldPoint(at screenPoint: CGPoint) -> SIMD3<Float>? {
        guard let view = arView, trackingConfidence.canPlacePoint else { return nil }

        // Priority 1: Existing plane geometry (most stable on flat surfaces)
        if let query = view.makeRaycastQuery(from: screenPoint, allowing: .existingPlaneGeometry, alignment: .any),
           let hit = view.session.raycast(query).first {
            return extractPosition(from: hit.worldTransform)
        }

        // Priority 2: Estimated plane / LiDAR scene reconstruction mesh
        if let query = view.makeRaycastQuery(from: screenPoint, allowing: .estimatedPlane, alignment: .any),
           let hit = view.session.raycast(query).first {
            return extractPosition(from: hit.worldTransform)
        }

        return nil
    }

    /// Collects and smooths N consecutive samples before locking an anchor point.
    public func lockedSmoothedPoint(at screenPoint: CGPoint) -> SIMD3<Float>? {
        guard let sample = sampleWorldPoint(at: screenPoint) else { return nil }
        frameSampleBuffer.append(sample)
        if frameSampleBuffer.count > maxSamples {
            frameSampleBuffer.removeFirst()
        }
        return MeasurementMath.smoothSamples(frameSampleBuffer)
    }

    public func resetSampleBuffer() {
        frameSampleBuffer.removeAll(keepingCapacity: true)
    }

    public func toggleFlashlight() {
        guard let device = AVCaptureDevice.default(for: .video), device.hasTorch else { return }
        do {
            try device.lockForConfiguration()
            let nextState = !isFlashlightOn
            device.torchMode = nextState ? .on : .off
            isFlashlightOn = nextState
            device.unlockForConfiguration()
        } catch {
            // Ignore torch errors cleanly
        }
    }

    public func captureSnapshot(completion: @escaping (UIImage?) -> Void) {
        guard let view = arView else {
            completion(nil)
            return
        }
        view.snapshot(saveToHDR: false) { image in
            completion(image)
        }
    }

    // MARK: - ARSessionDelegate

    nonisolated public func session(_ session: ARSession, didUpdate frame: ARFrame) {
        let lightIntensity = frame.lightEstimate?.ambientIntensity ?? 1000
        let trackingState = frame.camera.trackingState
        let featureCount = frame.rawFeaturePoints?.points.count ?? 50

        Task { @MainActor [weak self] in
            guard let self else { return }
            self.trackingConfidence = self.evaluateTracking(
                state: trackingState,
                ambientLumens: lightIntensity,
                featureCount: featureCount
            )
        }
    }

    private func evaluateTracking(
        state: ARCamera.TrackingState,
        ambientLumens: CGFloat,
        featureCount: Int
    ) -> TrackingConfidence {
        if ambientLumens < 140 {
            return .lowLight
        }
        switch state {
        case .normal:
            if featureCount < 12 && !hasLiDAR {
                return .featurelessSurface
            }
            return hasLiDAR ? .lidarNormal : .planeNormal
        case .limited(.excessiveMotion), .limited(.initializing), .limited(.relocalizing):
            return .limitedMotion
        case .limited(.insufficientFeatures):
            return .featurelessSurface
        case .notAvailable:
            return .limitedMotion
        @unknown default:
            return .limitedMotion
        }
    }

    @objc private func handleThermalStateChange() {
        let state = ProcessInfo.processInfo.thermalState
        isThermalThrottled = (state == .serious || state == .critical)
        if isThermalThrottled {
            // Reduce GPU fill load to prevent OS thermal shutdown
            arView?.contentScaleFactor = 1.0
        } else {
            arView?.contentScaleFactor = UIScreen.main.scale
        }
    }

    private func extractPosition(from matrix: simd_float4x4) -> SIMD3<Float> {
        SIMD3<Float>(matrix.columns.3.x, matrix.columns.3.y, matrix.columns.3.z)
    }
}
