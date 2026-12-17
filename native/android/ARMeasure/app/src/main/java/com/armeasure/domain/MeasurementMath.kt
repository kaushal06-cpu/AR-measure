// app/src/main/java/com/armeasure/domain/MeasurementMath.kt
package com.armeasure.domain

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

data class Vec3(val x: Float, val y: Float, val z: Float)

enum class MeasurementUnit(val label: String) {
    MM("mm"),
    CM("cm"),
    M("m"),
    IN("in"),
    FT_IN("ft+in"),
}

enum class MeasurementMode {
    DISTANCE,
    PATH,
    AREA,
    ANGLE,
    HEIGHT,
}

enum class TrackingQuality(val canPlace: Boolean, val hint: String) {
    DEPTH_NORMAL(true, "Depth mesh ready. Tap to place point."),
    PLANE_NORMAL(true, "Plane ready. Tap to place point."),
    LIMITED_MOTION(false, "Move slowly"),
    LOW_LIGHT(false, "Add more light"),
    FEATURELESS_SURFACE(false, "Point at a textured surface"),
}

object MeasurementMath {
    /**
     * Euclidean distance between two 3D world-space points in meters.
     * d = sqrt((bx - ax)^2 + (by - ay)^2 + (bz - az)^2)
     */
    fun euclideanDistance(a: Vec3, b: Vec3): Double {
        val dx = (b.x - a.x).toDouble()
        val dy = (b.y - a.y).toDouble()
        val dz = (b.z - a.z).toDouble()
        return sqrt(dx * dx + dy * dy + dz * dz)
    }

    fun polylineLength(points: List<Vec3>): Double {
        if (points.size < 2) return 0.0
        var total = 0.0
        for (i in 1 until points.size) {
            total += euclideanDistance(points[i - 1], points[i])
        }
        return total
    }

    fun polygonPerimeter(points: List<Vec3>): Double {
        if (points.size < 3) return polylineLength(points)
        return polylineLength(points) + euclideanDistance(points.last(), points.first())
    }

    /**
     * Exact 3D surface area in m^2 using Newell's method for arbitrary tilted planes.
     */
    fun polygonArea3D(points: List<Vec3>): Double {
        if (points.size < 3) return 0.0
        var nx = 0.0
        var ny = 0.0
        var nz = 0.0
        for (i in points.indices) {
            val curr = points[i]
            val next = points[(i + 1) % points.size]
            nx += (curr.y - next.y).toDouble() * (curr.z + next.z).toDouble()
            ny += (curr.z - next.z).toDouble() * (curr.x + next.x).toDouble()
            nz += (curr.x - next.x).toDouble() * (curr.y + next.y).toDouble()
        }
        return 0.5 * sqrt(nx * nx + ny * ny + nz * nz)
    }

    fun angleDegrees(a: Vec3, vertex: Vec3, c: Vec3): Double {
        val bax = (a.x - vertex.x).toDouble()
        val bay = (a.y - vertex.y).toDouble()
        val baz = (a.z - vertex.z).toDouble()

        val bcx = (c.x - vertex.x).toDouble()
        val bcy = (c.y - vertex.y).toDouble()
        val bcz = (c.z - vertex.z).toDouble()

        val magBA = sqrt(bax * bax + bay * bay + baz * baz)
        val magBC = sqrt(bcx * bcx + bcy * bcy + bcz * bcz)
        if (magBA < 1e-6 || magBC < 1e-6) return 0.0

        val cosTheta = max(-1.0, min(1.0, (bax * bcx + bay * bcy + baz * bcz) / (magBA * magBC)))
        return acos(cosTheta) * 180.0 / PI
    }

    fun verticalHeight(a: Vec3, b: Vec3): Double = abs((b.y - a.y).toDouble())

    fun smoothSamples(samples: List<Vec3>): Vec3 {
        if (samples.isEmpty()) return Vec3(0f, 0f, 0f)
        if (samples.size <= 2) {
            val n = samples.size.toFloat()
            return Vec3(
                samples.sumOf { it.x.toDouble() }.toFloat() / n,
                samples.sumOf { it.y.toDouble() }.toFloat() / n,
                samples.sumOf { it.z.toDouble() }.toFloat() / n,
            )
        }
        val centroid = Vec3(
            samples.map { it.x }.average().toFloat(),
            samples.map { it.y }.average().toFloat(),
            samples.map { it.z }.average().toFloat(),
        )
        val filtered = if (samples.size >= 4) {
            val outlierIdx = samples.indices.maxByOrNull { euclideanDistance(samples[it], centroid) } ?: -1
            samples.filterIndexed { index, _ -> index != outlierIdx }
        } else {
            samples
        }
        val count = filtered.size.toFloat()
        return Vec3(
            filtered.sumOf { it.x.toDouble() }.toFloat() / count,
            filtered.sumOf { it.y.toDouble() }.toFloat() / count,
            filtered.sumOf { it.z.toDouble() }.toFloat() / count,
        )
    }

    fun formatDistance(meters: Double, unit: MeasurementUnit): String {
        val safe = max(0.0, meters)
        return when (unit) {
            MeasurementUnit.MM -> String.format("%.1f mm", safe * 1000.0)
            MeasurementUnit.CM -> String.format("%.1f cm", safe * 100.0)
            MeasurementUnit.M -> String.format("%.3f m", safe)
            MeasurementUnit.IN -> String.format("%.2f in", safe / 0.0254)
            MeasurementUnit.FT_IN -> {
                val totalInches = safe / 0.0254
                var feet = floor(totalInches / 12.0).toInt()
                var rem = totalInches - feet * 12.0
                if (rem >= 11.95) {
                    feet += 1
                    rem = 0.0
                }
                String.format("%d' %.1f\"", feet, rem)
            }
        }
    }
}
