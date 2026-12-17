// ARMeasure/Presentation/ARMeasureView.swift
// SwiftUI HIG-compliant full-screen AR view with center reticle, floating action bar, and VoiceOver support.

import AVFoundation
import RealityKit
import SwiftData
import SwiftUI

public struct ARMeasureView: View {
    @StateObject private var sessionController = ARMeasureSessionController()
    @State private var placedPoints: [SIMD3<Float>] = []
    @State private var undoStack: [[SIMD3<Float>]] = []
    @State private var redoStack: [[SIMD3<Float>]] = []
    @State private var selectedMode: MeasurementMode = .distance
    @State private var selectedUnit: MeasurementUnit = .centimeters
    @State private var calibrationFactor: Double = 1.0
    @State private var showCalibration = false
    @State private var showHistory = false

    private let speechSynthesizer = AVSpeechSynthesizer()

    public init() {}

    public var body: some View {
        ZStack {
            ARViewContainer(controller: sessionController)
                .ignoresSafeArea()
                .gesture(
                    DragGesture(minimumDistance: 0)
                        .onEnded { value in
                            if abs(value.translation.width) < 8 && abs(value.translation.height) < 8 {
                                placePoint(at: value.location)
                            }
                        }
                )

            // Center Reticle
            ReticleView(confidence: sessionController.trackingConfidence)
                .accessibilityLabel(sessionController.trackingConfidence.userHint)

            VStack {
                // Top Status Bar
                HStack {
                    Text(sessionController.trackingConfidence.userHint)
                        .font(.footnote.weight(.medium))
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(.ultraThinMaterial, in: Capsule())

                    Spacer()

                    Button {
                        sessionController.toggleFlashlight()
                    } label: {
                        Image(systemName: sessionController.isFlashlightOn ? "flashlight.on.fill" : "flashlight.off.fill")
                            .frame(width: 44, height: 44)
                            .background(.ultraThinMaterial, in: Circle())
                    }
                    .accessibilityLabel("Toggle Flashlight")
                }
                .padding(.horizontal)

                Spacer()

                // Live Measurement Readout
                if placedPoints.count >= 2 {
                    let raw = MeasurementMath.euclideanDistance(placedPoints[placedPoints.count - 2], placedPoints.last!)
                    let calibrated = raw * calibrationFactor
                    let formatted = MeasurementMath.formatDistance(calibrated, unit: selectedUnit)
                    Text(formatted)
                        .font(.system(.title2, design: .monospaced, weight: .bold))
                        .padding(.horizontal, 16)
                        .padding(.vertical, 8)
                        .background(.black.opacity(0.75), in: RoundedRectangle(cornerRadius: 10))
                        .foregroundStyle(.white)
                        .accessibilityLabel("Measured distance \(formatted)")
                }

                // Floating Action Bar
                HStack(spacing: 16) {
                    Button(action: undo) {
                        Image(systemName: "arrow.uturn.backward")
                            .frame(width: 44, height: 44)
                    }
                    .disabled(undoStack.isEmpty)
                    .accessibilityLabel("Undo point")

                    Button(action: placePointAtCenter) {
                        Image(systemName: "plus")
                            .font(.title2.weight(.bold))
                            .frame(width: 60, height: 60)
                            .background(sessionController.trackingConfidence.canPlacePoint ? Color.orange : Color.gray)
                            .foregroundStyle(.black)
                            .clipShape(Circle())
                    }
                    .disabled(!sessionController.trackingConfidence.canPlacePoint)
                    .accessibilityLabel("Add anchor point")

                    Button {
                        cycleUnit()
                    } label: {
                        Text(selectedUnit.rawValue.uppercased())
                            .font(.caption.monospaced().bold())
                            .frame(width: 44, height: 44)
                    }
                    .accessibilityLabel("Switch measurement unit")
                }
                .padding(.horizontal, 20)
                .padding(.vertical, 10)
                .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 24))
                .padding(.bottom, 16)
            }
        }
    }

    private func placePointAtCenter() {
        let center = CGPoint(x: UIScreen.main.bounds.midX, y: UIScreen.main.bounds.midY)
        placePoint(at: center)
    }

    private func placePoint(at screenPoint: CGPoint) {
        guard let worldPt = sessionController.lockedSmoothedPoint(at: screenPoint) else { return }
        undoStack.append(placedPoints)
        redoStack.removeAll()
        placedPoints.append(worldPt)
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()

        if placedPoints.count >= 2 && UIAccessibility.isVoiceOverRunning {
            let d = MeasurementMath.euclideanDistance(placedPoints[placedPoints.count - 2], placedPoints.last!) * calibrationFactor
            let utterance = AVSpeechUtterance(string: MeasurementMath.formatDistance(d, unit: selectedUnit))
            speechSynthesizer.speak(utterance)
        }
    }

    private func undo() {
        guard let prev = undoStack.popLast() else { return }
        redoStack.append(placedPoints)
        placedPoints = prev
    }

    private func cycleUnit() {
        let all = MeasurementUnit.allCases
        if let idx = all.firstIndex(of: selectedUnit) {
            selectedUnit = all[(idx + 1) % all.count]
        }
    }
}

private struct ARViewContainer: UIViewRepresentable {
    let controller: ARMeasureSessionController

    func makeUIView(context: Context) -> ARView {
        let view = ARView(frame: .zero)
        controller.configureSession(on: view)
        return view
    }

    func updateUIView(_ uiView: ARView, context: Context) {}
}

private struct ReticleView: View {
    let confidence: TrackingConfidence

    var color: Color {
        switch confidence {
        case .lidarNormal: return .green
        case .planeNormal: return .cyan
        case .limitedMotion, .featurelessSurface: return .orange
        case .lowLight: return .red
        }
    }

    var body: some View {
        Circle()
            .strokeBorder(color, lineWidth: 2)
            .frame(width: 34, height: 34)
            .overlay(Circle().fill(color).frame(width: 5, height: 5))
    }
}
