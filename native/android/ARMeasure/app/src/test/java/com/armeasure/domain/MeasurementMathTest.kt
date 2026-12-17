// app/src/test/java/com/armeasure/domain/MeasurementMathTest.kt
package com.armeasure.domain

import org.junit.Assert.assertEquals
import org.junit.Test

class MeasurementMathTest {
    @Test
    fun euclideanDistance_computesExact3DLength() {
        val a = Vec3(0f, 0f, 0f)
        val b = Vec3(0.3f, 0.4f, 0f)
        assertEquals(0.5, MeasurementMath.euclideanDistance(a, b), 1e-6)
    }

    @Test
    fun polygonArea3D_computesFloorAndWallAreas() {
        val rect = listOf(Vec3(0f, 0f, 0f), Vec3(2f, 0f, 0f), Vec3(2f, 0f, 3f), Vec3(0f, 0f, 3f))
        assertEquals(6.0, MeasurementMath.polygonArea3D(rect), 1e-5)
    }

    @Test
    fun angleAndUnits_formatCorrectly() {
        val deg = MeasurementMath.angleDegrees(Vec3(1f, 0f, 0f), Vec3(0f, 0f, 0f), Vec3(0f, 1f, 0f))
        assertEquals(90.0, deg, 1e-4)
        assertEquals("85.6 mm", MeasurementMath.formatDistance(0.0856, MeasurementUnit.MM))
        assertEquals("42.3 cm", MeasurementMath.formatDistance(0.423, MeasurementUnit.CM))
    }
}
