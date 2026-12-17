// ARMeasure/ML/CoreMLEdgeSnapper.swift
// On-device Vision / Core ML contour & edge detection for magnetic snapping of AR points.

import CoreVideo
import Foundation
import Vision

public actor CoreMLEdgeSnapper {
    private var lastEdgePointsNormalized: [CGPoint] = []

    /// Extracts prominent object boundary points from the current camera pixel buffer on-device.
    /// Zero frames leave the device.
    public func analyzeFrame(pixelBuffer: CVPixelBuffer) async {
        let request = VNDetectContoursRequest()
        request.contrastAdjustment = 1.6
        request.detectsDarkOnLight = true

        let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, orientation: .right)
        do {
            try handler.perform([request])
            guard let observation = request.results?.first else { return }
            var extracted: [CGPoint] = []
            for i in 0..<min(observation.contourCount, 24) {
                if let contour = try? observation.contour(at: i), contour.pointCount > 4 {
                    for pt in contour.normalizedPoints {
                        // Vision normalized coords: origin bottom-left -> UIKit top-left
                        extracted.append(CGPoint(x: CGFloat(pt.x), y: 1.0 - CGFloat(pt.y)))
                    }
                }
            }
            self.lastEdgePointsNormalized = extracted
        } catch {
            // Fallback gracefully to un-snapped raycast
        }
    }

    /// Snaps a normalized screen coordinate [0,1]x[0,1] to the closest detected object edge within threshold.
    public func snapScreenPoint(_ normalizedPoint: CGPoint, threshold: CGFloat = 0.028) -> (point: CGPoint, snapped: Bool) {
        var bestPoint = normalizedPoint
        var bestDist = threshold

        for edgePt in lastEdgePointsNormalized {
            let dx = edgePt.x - normalizedPoint.x
            let dy = edgePt.y - normalizedPoint.y
            let dist = hypot(dx, dy)
            if dist < bestDist {
                bestDist = dist
                bestPoint = edgePt
            }
        }
        return (bestPoint, bestPoint != normalizedPoint)
    }
}
