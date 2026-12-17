// app/src/main/java/com/armeasure/ar/ARCoreDepthController.kt
package com.armeasure.ar

import android.content.Context
import com.armeasure.domain.MeasurementMath
import com.armeasure.domain.TrackingQuality
import com.armeasure.domain.Vec3
import com.google.ar.core.ArCoreApk
import com.google.ar.core.Config
import com.google.ar.core.DepthPoint
import com.google.ar.core.Frame
import com.google.ar.core.HitResult
import com.google.ar.core.Plane
import com.google.ar.core.Point
import com.google.ar.core.Session
import com.google.ar.core.TrackingFailureReason
import com.google.ar.core.TrackingState
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class ARCoreDepthController @Inject constructor() {
    private val sampleBuffer = ArrayDeque<Vec3>(6)

    fun checkAvailability(context: Context): Boolean {
        val availability = ArCoreApk.getInstance().checkAvailability(context)
        return availability.isSupported
    }

    fun configureSession(session: Session, context: Context) {
        val config = Config(session).apply {
            planeFindingMode = Config.PlaneFindingMode.HORIZONTAL_AND_VERTICAL
            lightEstimationMode = Config.LightEstimationMode.ENVIRONMENTAL_HDR
            focusMode = Config.FocusMode.AUTO
            depthMode = if (session.isDepthModeSupported(Config.DepthMode.AUTOMATIC)) {
                Config.DepthMode.AUTOMATIC
            } else {
                Config.DepthMode.DISABLED
            }
        }
        session.configure(config)
    }

    fun evaluateTrackingQuality(frame: Frame, hasDepth: Boolean): TrackingQuality {
        val camera = frame.camera
        if (camera.trackingState == TrackingState.TRACKING) {
            val pixelIntensity = frame.lightEstimate.pixelIntensity
            if (pixelIntensity < 0.16f) return TrackingQuality.LOW_LIGHT
            return if (hasDepth) TrackingQuality.DEPTH_NORMAL else TrackingQuality.PLANE_NORMAL
        }
        return when (camera.trackingFailureReason) {
            TrackingFailureReason.INSUFFICIENT_LIGHT -> TrackingQuality.LOW_LIGHT
            TrackingFailureReason.EXCESSIVE_MOTION -> TrackingQuality.LIMITED_MOTION
            TrackingFailureReason.INSUFFICIENT_FEATURES -> TrackingQuality.FEATURELESS_SURFACE
            else -> TrackingQuality.LIMITED_MOTION
        }
    }

    /**
     * Hit-tests ARCore frame prioritizing DepthPoint -> Plane -> Feature Point,
     * then applies multi-frame outlier-rejected smoothing.
     */
    fun hitTestSmoothed(frame: Frame, screenX: Float, screenY: Float): Vec3? {
        val hits: List<HitResult> = frame.hitTest(screenX, screenY)
        val bestHit = hits.firstOrNull { hit ->
            when (val trackable = hit.trackable) {
                is DepthPoint -> true
                is Plane -> trackable.isPoseInPolygon(hit.hitPose)
                is Point -> trackable.orientationMode == Point.OrientationMode.ESTIMATED_SURFACE_NORMAL
                else -> false
            }
        } ?: return null

        val pose = bestHit.hitPose
        val point = Vec3(pose.tx(), pose.ty(), pose.tz())
        if (sampleBuffer.size >= 6) sampleBuffer.removeFirst()
        sampleBuffer.addLast(point)
        return MeasurementMath.smoothSamples(sampleBuffer.toList())
    }

    fun clearSampleBuffer() {
        sampleBuffer.clear()
    }
}
