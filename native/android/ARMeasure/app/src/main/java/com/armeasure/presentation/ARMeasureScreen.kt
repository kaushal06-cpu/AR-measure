// app/src/main/java/com/armeasure/presentation/ARMeasureScreen.kt
package com.armeasure.presentation

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.FlashlightOn
import androidx.compose.material.icons.filled.Undo
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import com.armeasure.domain.MeasurementMath
import com.armeasure.domain.MeasurementUnit
import com.armeasure.domain.TrackingQuality
import com.armeasure.domain.Vec3

@Composable
fun ARMeasureScreen(
    trackingQuality: TrackingQuality,
    placedPoints: List<Vec3>,
    unit: MeasurementUnit,
    calibrationFactor: Double,
    onAddPointAtCenter: () -> Unit,
    onUndo: () -> Unit,
    onCycleUnit: () -> Unit,
    onToggleFlashlight: () -> Unit,
    arSurfaceContent: @Composable () -> Unit,
) {
    val haptics = LocalHapticFeedback.current

    Box(modifier = Modifier.fillMaxSize()) {
        // Full-screen Filament / ARCore surface
        arSurfaceContent()

        // Center Reticle
        val reticleColor = when (trackingQuality) {
            TrackingQuality.DEPTH_NORMAL -> Color(0xFF10B981)
            TrackingQuality.PLANE_NORMAL -> Color(0xFF38BDF8)
            TrackingQuality.LIMITED_MOTION, TrackingQuality.FEATURELESS_SURFACE -> Color(0xFFF59E0B)
            TrackingQuality.LOW_LIGHT -> Color(0xFFEF4444)
        }

        Canvas(
            modifier = Modifier
                .size(44.dp)
                .align(Alignment.Center)
                .semantics { contentDescription = trackingQuality.hint }
        ) {
            drawCircle(color = reticleColor, style = Stroke(width = 4f))
            drawCircle(color = reticleColor, radius = 5f)
        }

        // Top Tracking Banner & Flashlight
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(horizontal = 16.dp, vertical = 12.dp)
                .align(Alignment.TopCenter),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Surface(
                shape = RoundedCornerShape(8.dp),
                color = MaterialTheme.colorScheme.surface.copy(alpha = 0.88f),
            ) {
                Text(
                    text = trackingQuality.hint,
                    style = MaterialTheme.typography.labelMedium,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                )
            }

            FilledTonalIconButton(onClick = onToggleFlashlight) {
                Icon(Icons.Default.FlashlightOn, contentDescription = "Toggle flashlight")
            }
        }

        // Bottom Floating Action Bar + Readout
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(bottom = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (placedPoints.size >= 2) {
                val dist = MeasurementMath.euclideanDistance(placedPoints[placedPoints.size - 2], placedPoints.last()) * calibrationFactor
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = Color.Black.copy(alpha = 0.82f)
                ) {
                    Text(
                        text = MeasurementMath.formatDistance(dist, unit),
                        color = Color.White,
                        fontFamily = FontFamily.Monospace,
                        style = MaterialTheme.typography.titleLarge,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
                    )
                }
            }

            Surface(
                shape = RoundedCornerShape(28.dp),
                tonalElevation = 4.dp
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    IconButton(onClick = onUndo, enabled = placedPoints.isNotEmpty()) {
                        Icon(Icons.Default.Undo, contentDescription = "Undo point")
                    }

                    FloatingActionButton(
                        onClick = {
                            if (trackingQuality.canPlace) {
                                haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                                onAddPointAtCenter()
                            }
                        },
                        shape = CircleShape,
                        containerColor = if (trackingQuality.canPlace) Color(0xFFF59E0B) else MaterialTheme.colorScheme.surfaceVariant,
                    ) {
                        Icon(Icons.Default.Add, contentDescription = "Place anchor point")
                    }

                    TextButton(onClick = onCycleUnit) {
                        Text(unit.label.uppercase(), fontFamily = FontFamily.Monospace)
                    }
                }
            }
        }
    }
}
