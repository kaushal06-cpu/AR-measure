// ARMeasureTests/MeasurementMathTests.swift
import XCTest
import simd
@testable import ARMeasure

final class MeasurementMathTests: XCTestCase {
    func testEuclideanDistance3D() {
        let a = SIMD3<Float>(0, 0, 0)
        let b = SIMD3<Float>(0.3, 0.4, 0)
        XCTAssertEqual(MeasurementMath.euclideanDistance(a, b), 0.5, accuracy: 1e-6)
    }

    func testPolygonArea3DHorizontalAndVertical() {
        let floor = [
            SIMD3<Float>(0, 0, 0),
            SIMD3<Float>(2.5, 0, 0),
            SIMD3<Float>(2.5, 0, 4.0),
            SIMD3<Float>(0, 0, 4.0),
        ]
        XCTAssertEqual(MeasurementMath.polygonArea3D(floor), 10.0, accuracy: 1e-5)

        let wallTriangle = [
            SIMD3<Float>(0, 0, 0),
            SIMD3<Float>(3, 0, 0),
            SIMD3<Float>(0, 2, 0),
        ]
        XCTAssertEqual(MeasurementMath.polygonArea3D(wallTriangle), 3.0, accuracy: 1e-5)
    }

    func testAngleAndHeight() {
        let angle = MeasurementMath.angleDegrees(
            a: SIMD3<Float>(1, 0, 0),
            vertex: SIMD3<Float>(0, 0, 0),
            c: SIMD3<Float>(0, 1, 0)
        )
        XCTAssertEqual(angle, 90.0, accuracy: 1e-4)
        XCTAssertEqual(MeasurementMath.verticalHeight(SIMD3<Float>(0, 0.2, 0), SIMD3<Float>(1, 1.7, 2)), 1.5, accuracy: 1e-5)
    }

    func testUnitConversionsAndCalibration() {
        XCTAssertEqual(MeasurementMath.formatDistance(0.0856, unit: .millimeters), "85.6 mm")
        XCTAssertEqual(MeasurementMath.formatDistance(0.423, unit: .centimeters), "42.3 cm")
        let cal = MeasurementMath.calibrationResult(measuredMeters: 0.0873, knownMeters: 0.0856)
        XCTAssertEqual(0.0873 * cal.factor, 0.0856, accuracy: 1e-6)
    }
}
