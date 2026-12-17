import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Eraser,
  Flashlight,
  Grid,
  ImagePlus,
  Magnet,
  Moon,
  Pause,
  Play,
  Plus,
  Redo2,
  Ruler,
  Save,
  Sun,
  Undo2,
  Volume2,
} from 'lucide-react';
import {
  ARViewport,
  type ARViewportHandle,
  type CameraPlaneMode,
  type CameraPreset,
} from './components/ARViewport';
import { CalibrationModal } from './components/CalibrationModal';
import { HistoryView } from './components/HistoryView';
import { NativeDeliverablesView } from './components/NativeDeliverablesView';
import { OnboardingModal } from './components/OnboardingModal';
import { SaveMeasurementModal } from './components/SaveMeasurementModal';
import {
  angleDegrees,
  applyCalibrationScale,
  estimateErrorRange,
  euclideanDistance,
  formatDistance,
  polygonArea3D,
  polygonPerimeter,
  polylineLength,
  trackingQualityStatus,
  verticalHeight,
  type MeasurementMode,
  type TrackingQuality,
  type UnitType,
  type Vec3,
} from './domain/measurementMath';
import type { AnchorPoint, AppTab, CalibrationState, SavedMeasurement } from './domain/types';
import {
  formatMeasurementPrimaryValue,
  hasCompletedOnboarding,
  loadCalibration,
  loadPreferredUnit,
  loadSavedMeasurements,
  loadThemeMode,
  markOnboardingCompleted,
  persistCalibration,
  persistPreferredUnit,
  persistSavedMeasurements,
  persistThemeMode,
  speakMeasurement,
} from './utils/storageAndExport';

const UNITS: UnitType[] = ['mm', 'cm', 'm', 'in', 'ft_in'];
const UNIT_LABELS: Record<UnitType, string> = {
  mm: 'mm',
  cm: 'cm',
  m: 'm',
  in: 'in',
  ft_in: 'ft+in',
};

const MODE_LABELS: Array<{ id: MeasurementMode; label: string }> = [
  { id: 'distance', label: 'Distance' },
  { id: 'path', label: 'Path' },
  { id: 'area', label: 'Area' },
  { id: 'angle', label: 'Angle' },
  { id: 'height', label: 'Height' },
];

const TRACKING_OPTIONS: Array<{ id: TrackingQuality; label: string }> = [
  { id: 'lidar_normal', label: 'LiDAR Mesh (Normal)' },
  { id: 'plane_normal', label: 'Plane Raycast (Normal)' },
  { id: 'limited_motion', label: 'Limited Motion' },
  { id: 'low_light', label: 'Low Light' },
  { id: 'no_texture', label: 'Featureless Surface' },
];

export default function App() {
  const viewportRef = useRef<ARViewportHandle | null>(null);
  const arContainerRef = useRef<HTMLDivElement | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('measure');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadThemeMode());
  const [unit, setUnit] = useState<UnitType>(() => loadPreferredUnit());
  const [mode, setMode] = useState<MeasurementMode>('distance');
  const [trackingQuality, setTrackingQuality] = useState<TrackingQuality>('lidar_normal');
  const [calibration, setCalibration] = useState<CalibrationState>(() => loadCalibration());

  const [points, setPoints] = useState<AnchorPoint[]>([]);
  const [undoStack, setUndoStack] = useState<AnchorPoint[][]>([]);
  const [redoStack, setRedoStack] = useState<AnchorPoint[][]>([]);
  const preDragSnapshotRef = useRef<AnchorPoint[] | null>(null);

  const [snapEnabled, setSnapEnabled] = useState(true);
  const [flashlightOn, setFlashlightOn] = useState(false);
  const [lidarOverlayVisible, setLidarOverlayVisible] = useState(true);
  const [cameraPassthrough, setCameraPassthrough] = useState(false);
  const [cameraLiveActive, setCameraLiveActive] = useState(false);
  const [hasPhotoBackdrop, setHasPhotoBackdrop] = useState(false);
  const [webXrSupported, setWebXrSupported] = useState(false);
  const [webXrActive, setWebXrActive] = useState(false);
  const [cameraPlaneMode, setCameraPlaneMode] = useState<CameraPlaneMode>('front');
  const [cameraPlaneDistance, setCameraPlaneDistance] = useState(0.8);
  const [cameraScaleFactor, setCameraScaleFactor] = useState(1);
  const [cameraScaleLabel, setCameraScaleLabel] = useState<string | null>(null);
  const [showCameraScalePanel, setShowCameraScalePanel] = useState(false);
  const [customRefValue, setCustomRefValue] = useState('10');
  const [customRefUnit, setCustomRefUnit] = useState<'mm' | 'cm' | 'm' | 'in' | 'ft'>('cm');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const [blockedHint, setBlockedHint] = useState<string | null>(null);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return false;
    }
    return !hasCompletedOnboarding();
  });
  const [showCalibration, setShowCalibration] = useState(false);
  const [saveModalData, setSaveModalData] = useState<{ open: boolean; screenshot?: string }>({
    open: false,
  });

  const [savedMeasurements, setSavedMeasurements] = useState<SavedMeasurement[]>(() =>
    loadSavedMeasurements()
  );

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    persistThemeMode(theme);
  }, [theme]);

  // Persist unit & calibration & history
  useEffect(() => {
    persistPreferredUnit(unit);
  }, [unit]);

  useEffect(() => {
    persistCalibration(calibration);
  }, [calibration]);

  useEffect(() => {
    persistSavedMeasurements(savedMeasurements);
  }, [savedMeasurements]);

  // Auto-clear blocked hint when tracking returns to normal
  useEffect(() => {
    if (trackingQualityStatus(trackingQuality).canPlace) {
      setBlockedHint(null);
    }
  }, [trackingQuality]);

  const is2dCameraOrPhoto = cameraPassthrough && !webXrActive;
  const effectiveCalibrationFactor = is2dCameraOrPhoto ? cameraScaleFactor : calibration.factor;

  // Compute live measurement metrics
  const metrics = useMemo(() => {
    const vecs = points.map((p) => p.position);
    const cal = effectiveCalibrationFactor;
    if (mode === 'distance') {
      if (vecs.length < 2) return null;
      const d = applyCalibrationScale(euclideanDistance(vecs[0], vecs[1]), cal);
      return {
        valueMeters: d,
        error: estimateErrorRange(d, trackingQuality),
      };
    }
    if (mode === 'path') {
      if (vecs.length < 2) return null;
      const total = applyCalibrationScale(polylineLength(vecs), cal);
      return {
        valueMeters: total,
        error: estimateErrorRange(total, trackingQuality),
      };
    }
    if (mode === 'area') {
      if (vecs.length < 3) return null;
      const perim = applyCalibrationScale(polygonPerimeter(vecs, true), cal);
      const area = polygonArea3D(vecs) * cal * cal;
      return {
        valueMeters: perim,
        areaSqMeters: area,
        error: estimateErrorRange(perim, trackingQuality),
      };
    }
    if (mode === 'angle') {
      if (vecs.length < 3) return null;
      const deg = angleDegrees(vecs[0], vecs[1], vecs[2]);
      return {
        valueMeters: deg,
        error: estimateErrorRange(0.5, trackingQuality),
      };
    }
    if (mode === 'height') {
      if (vecs.length < 2) return null;
      const h = applyCalibrationScale(verticalHeight(vecs[0], vecs[1]), cal);
      return {
        valueMeters: h,
        error: estimateErrorRange(h, trackingQuality),
      };
    }
    return null;
  }, [points, mode, effectiveCalibrationFactor, trackingQuality]);

  const primaryDisplay = metrics
    ? formatMeasurementPrimaryValue(mode, metrics.valueMeters, unit, metrics.areaSqMeters)
    : null;

  const pushHistoryAndSetPoints = useCallback((nextPoints: AnchorPoint[]) => {
    setPoints((prev) => {
      setUndoStack((u) => [...u, prev]);
      setRedoStack([]);
      return nextPoints;
    });
  }, []);

  const handleAddPoint = useCallback(
    (pt: AnchorPoint) => {
      setPoints((prev) => {
        setUndoStack((u) => [...u, prev]);
        setRedoStack([]);
        // Distance & Height use 2 anchors; Angle uses 3 anchors (reset when starting new span)
        if ((mode === 'distance' || mode === 'height') && prev.length >= 2) {
          return [pt];
        }
        if (mode === 'angle' && prev.length >= 3) {
          return [pt];
        }
        return [...prev, pt];
      });
    },
    [mode]
  );

  const handlePreviewDragPoint = useCallback(
    (id: string, position: Vec3, snapped: boolean, snapLabel?: string) => {
      setPoints((prev) => {
        if (!preDragSnapshotRef.current) {
          preDragSnapshotRef.current = prev;
        }
        return prev.map((p) => (p.id === id ? { ...p, position, snapped, snapLabel } : p));
      });
    },
    []
  );

  const handleCommitDragPoint = useCallback(() => {
    if (preDragSnapshotRef.current) {
      const snapshot = preDragSnapshotRef.current;
      preDragSnapshotRef.current = null;
      setUndoStack((u) => [...u, snapshot]);
      setRedoStack([]);
    }
  }, []);

  const handleUndo = () => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setRedoStack((r) => [...r, points]);
      setPoints(previous);
      return u.slice(0, -1);
    });
  };

  const handleRedo = () => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setUndoStack((u) => [...u, points]);
      setPoints(next);
      return r.slice(0, -1);
    });
  };

  const handleClear = () => {
    if (points.length === 0) return;
    pushHistoryAndSetPoints([]);
  };

  const handleModeChange = (nextMode: MeasurementMode) => {
    setMode(nextMode);
    if (points.length > 0) {
      pushHistoryAndSetPoints([]);
    }
  };

  const handleCycleUnit = () => {
    const idx = UNITS.indexOf(unit);
    setUnit(UNITS[(idx + 1) % UNITS.length]);
  };

  const handleOpenSaveModal = () => {
    if (!metrics) return;
    const shot = viewportRef.current?.captureSnapshot() ?? undefined;
    setSaveModalData({ open: true, screenshot: shot });
  };

  const handleSaveMeasurement = (name: string, tag: string) => {
    if (!metrics) return;
    const newEntry: SavedMeasurement = {
      id: `meas-${Date.now()}`,
      name,
      tag,
      mode,
      points: points.map((p) => p.position),
      valueMeters: metrics.valueMeters,
      areaSqMeters: metrics.areaSqMeters,
      errorPlusMinusMeters: metrics.error.plusMinusMeters,
      trackingQuality,
      calibrationFactor: effectiveCalibrationFactor,
      screenshotDataUrl: saveModalData.screenshot,
      createdAt: new Date().toISOString(),
    };
    setSavedMeasurements((prev) => [newEntry, ...prev]);
  };

  const handleDeleteSaved = (id: string) => {
    setSavedMeasurements((prev) => prev.filter((m) => m.id !== id));
  };

  const handleLoadIntoViewport = (m: SavedMeasurement) => {
    setMode(m.mode);
    setPoints(
      m.points.map((pos, idx) => ({
        id: `loaded-${idx}`,
        position: pos,
        snapped: false,
      }))
    );
    setUndoStack([]);
    setRedoStack([]);
    setActiveTab('measure');
  };

  const handleFocusObject = (preset: CameraPreset) => {
    setActiveTab('measure');
    setTimeout(() => {
      viewportRef.current?.focusPreset(preset);
    }, 60);
  };

  const resetCameraScale = () => {
    setCameraScaleFactor(1);
    setCameraScaleLabel(null);
    setShowCameraScalePanel(false);
  };

  const handleOpenCamera = () => {
    setPoints([]);
    setUndoStack([]);
    setRedoStack([]);
    resetCameraScale();
    setCameraPassthrough(true);
    viewportRef.current?.openCamera();
  };

  const handleCloseCamera = () => {
    setPoints([]);
    setUndoStack([]);
    setRedoStack([]);
    resetCameraScale();
    setHasPhotoBackdrop(false);
    setWebXrActive(false);
    viewportRef.current?.closeCamera();
    if (flashlightOn) {
      viewportRef.current?.setFlashlight(false);
      setFlashlightOn(false);
    }
    setCameraPassthrough(false);
    setCameraLiveActive(false);
  };

  const handleToggleCamera = () => {
    if (cameraPassthrough) {
      handleCloseCamera();
    } else {
      handleOpenCamera();
    }
  };

  const handleStartWebXr = () => {
    setPoints([]);
    setUndoStack([]);
    setRedoStack([]);
    resetCameraScale();
    setCameraPassthrough(true);
    viewportRef.current?.startWebXrAr();
  };

  const applyCameraReferenceScale = (actualMeters: number, label: string) => {
    if (points.length < 2 || actualMeters <= 0) return;
    const rawMeters =
      mode === 'height'
        ? verticalHeight(points[0].position, points[1].position)
        : euclideanDistance(points[0].position, points[1].position);
    if (rawMeters <= 1e-5) return;
    setCameraScaleFactor(actualMeters / rawMeters);
    setCameraScaleLabel(label);
    setShowCameraScalePanel(false);
  };

  const handleApplyCustomRefScale = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = parseFloat(customRefValue);
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    const meters =
      customRefUnit === 'mm'
        ? numeric / 1000
        : customRefUnit === 'cm'
          ? numeric / 100
          : customRefUnit === 'in'
            ? numeric * 0.0254
            : customRefUnit === 'ft'
              ? numeric * 0.3048
              : numeric;
    applyCameraReferenceScale(meters, `${numeric} ${customRefUnit}`);
  };

  const handleToggleFlashlight = () => {
    const next = !flashlightOn;
    setFlashlightOn(next);
    viewportRef.current?.setFlashlight(next);
  };

  // Ensure camera & hardware torch close cleanly when switching away from AR Viewport
  useEffect(() => {
    if (activeTab !== 'measure') {
      if (cameraPassthrough) {
        viewportRef.current?.closeCamera();
        setCameraPassthrough(false);
        setCameraLiveActive(false);
        setHasPhotoBackdrop(false);
        setWebXrActive(false);
        resetCameraScale();
      }
      if (flashlightOn) {
        viewportRef.current?.setFlashlight(false);
        setFlashlightOn(false);
      }
    }
  }, [activeTab, cameraPassthrough, flashlightOn]);

  const trackingInfo = trackingQualityStatus(trackingQuality);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Three-Zone Top Bar Contract */}
      <header className="h-14 px-3 md:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center justify-between gap-3 md:gap-8 shrink-0 z-30 no-print">
        {/* Zone 1: Single Text Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('measure');
          }}
          className="font-display text-base md:text-lg font-bold tracking-tight whitespace-nowrap shrink-0"
        >
          AR Measure
        </a>

        {/* Zone 2: Concise Single-Line Navigation Links */}
        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-3 md:gap-6 text-xs md:text-sm font-medium overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => setActiveTab('measure')}
            className={`whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'measure'
                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            AR Viewport
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'history'
                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            History ({savedMeasurements.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('native')}
            className={`whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'native'
                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Native SDK
          </button>
          <button
            type="button"
            onClick={() => setShowCalibration(true)}
            className="whitespace-nowrap shrink-0 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            Calibrate
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          {activeTab === 'measure' ? (
            <button
              type="button"
              onClick={handleOpenSaveModal}
              disabled={!metrics}
              className="inline-flex items-center gap-1.5 px-2.5 md:px-4 py-1.5 md:py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Save Span</span>
              <span className="sm:hidden">Save</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('measure')}
              className="inline-flex items-center gap-1.5 px-3 md:px-4 py-1.5 md:py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              Measure Now
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 relative flex flex-col min-h-[calc(100vh-3.5rem)]">
        {activeTab === 'measure' && (
          <div
            ref={arContainerRef}
            className="absolute inset-0"
            data-point-count={points.length}
            data-tracking-quality={trackingQuality}
            data-primary-value={primaryDisplay ?? 'none'}
          >
            <ARViewport
              ref={viewportRef}
              points={points}
              mode={mode}
              unit={unit}
              trackingQuality={trackingQuality}
              calibrationFactor={effectiveCalibrationFactor}
              snapEnabled={snapEnabled}
              flashlightOn={flashlightOn}
              lidarOverlayVisible={lidarOverlayVisible}
              cameraPassthrough={cameraPassthrough}
              cameraPlaneMode={cameraPlaneMode}
              cameraPlaneDistance={cameraPlaneDistance}
              xrOverlayElement={arContainerRef.current}
              onCameraActiveChange={setCameraLiveActive}
              onPhotoBackdropChange={(hasPhoto) => {
                setHasPhotoBackdrop(hasPhoto);
                if (hasPhoto) {
                  setPoints([]);
                  resetCameraScale();
                }
              }}
              onWebXrSupportChange={setWebXrSupported}
              onWebXrActiveChange={setWebXrActive}
              onRequestCloseCamera={handleCloseCamera}
              onAddPoint={handleAddPoint}
              onPreviewDragPoint={handlePreviewDragPoint}
              onCommitDragPoint={handleCommitDragPoint}
              onBlockedTap={(hint) => setBlockedHint(hint)}
            />

            {/* Top-Left Compact Tracking & Camera Focus Bar (solid rgba, no backdrop-blur over WebGL) */}
            <div className="absolute top-3 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex flex-wrap items-center gap-2 bg-slate-950/90 border border-white/15 rounded-lg px-3 py-1.5 text-white">
                <label htmlFor="tracking-quality-select" className="text-[11px] text-slate-400">
                  Tracking
                </label>
                <select
                  id="tracking-quality-select"
                  value={trackingQuality}
                  onChange={(e) => setTrackingQuality(e.target.value as TrackingQuality)}
                  className="bg-slate-900 border border-white/15 rounded px-2 py-1 text-xs font-medium text-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                >
                  {TRACKING_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-slate-300">{trackingInfo.hint}</span>
              </div>

              <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleCamera}
                  aria-pressed={cameraPassthrough}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                    cameraPassthrough
                      ? 'bg-amber-500 border-amber-400 text-slate-950'
                      : 'bg-slate-950/90 border-white/15 text-white hover:bg-slate-900'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  {cameraPassthrough ? 'Close Camera' : 'Open Camera'}
                </button>

                {webXrSupported && !webXrActive && (
                  <button
                    type="button"
                    onClick={handleStartWebXr}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30 text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    Live 3D AR
                  </button>
                )}

                {cameraPassthrough && cameraLiveActive ? (
                  <div className="flex flex-wrap items-center gap-1.5 bg-slate-950/90 border border-white/15 rounded-lg px-2.5 py-1 text-white">
                    {!webXrActive && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            hasPhotoBackdrop
                              ? viewportRef.current?.resumeLiveCamera()
                              : viewportRef.current?.freezeCameraFrame()
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium whitespace-nowrap"
                        >
                          {hasPhotoBackdrop ? (
                            <>
                              <Play className="w-3 h-3" />
                              Live Video
                            </>
                          ) : (
                            <>
                              <Pause className="w-3 h-3" />
                              Freeze Frame
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => viewportRef.current?.openPhotoPicker()}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium whitespace-nowrap"
                        >
                          <ImagePlus className="w-3 h-3" />
                          Photo
                        </button>

                        <button
                          type="button"
                          onClick={() => setShowCameraScalePanel((s) => !s)}
                          aria-expanded={showCameraScalePanel}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold whitespace-nowrap transition-colors ${
                            cameraScaleLabel
                              ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300'
                              : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                          }`}
                        >
                          <Ruler className="w-3 h-3" />
                          {cameraScaleLabel ? `Scaled: ${cameraScaleLabel}` : 'Set Real Scale'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setCameraPlaneMode((m) => (m === 'front' ? 'table' : 'front'));
                            resetCameraScale();
                          }}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium whitespace-nowrap"
                        >
                          {cameraPlaneMode === 'front' ? 'Front Plane' : 'Table Plane'}
                        </button>

                        <label
                          htmlFor="camera-plane-distance"
                          className="text-[11px] font-mono text-slate-300 tabular-nums whitespace-nowrap"
                        >
                          Depth {cameraPlaneDistance.toFixed(2)} m
                        </label>
                        <input
                          id="camera-plane-distance"
                          type="range"
                          min="0.3"
                          max="3.5"
                          step="0.05"
                          value={cameraPlaneDistance}
                          onChange={(e) => {
                            setCameraPlaneDistance(parseFloat(e.target.value));
                            resetCameraScale();
                          }}
                          className="w-20 sm:w-24 accent-amber-500"
                        />
                      </>
                    )}
                    {webXrActive && (
                      <span className="px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                        WebXR Metric 3D Active
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-1 bg-slate-950/90 border border-white/15 rounded-lg p-1 text-white">
                    {(
                      [
                        { id: 'workbench', label: 'Workbench' },
                        { id: 'credit_card', label: 'Card (85.6mm)' },
                        { id: 'a4_sheet', label: 'A4 (297mm)' },
                        { id: 'room_overview', label: 'Room' },
                      ] as const
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => viewportRef.current?.focusPreset(preset.id)}
                        className="px-2.5 py-1 rounded text-[11px] font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Tracking Blocked Alert */}
            {(!trackingInfo.canPlace || blockedHint) && (
              <div
                role="alert"
                className="absolute top-20 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-lg bg-rose-950/95 border border-rose-500/50 text-rose-100 text-xs font-medium shadow-lg"
              >
                Point placement paused: {blockedHint ?? trackingInfo.hint}
              </div>
            )}

            {/* Collapsible Unified Bottom Control Dock + Stacked Readout */}
            <div className="absolute bottom-3 md:bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(960px,95vw)] flex flex-col items-center">
              {/* Inline Real-Life Reference Scale Calibrator for Photo / 2D Live Camera */}
              {is2dCameraOrPhoto && cameraLiveActive && showCameraScalePanel && (
                <div className="mb-2 w-[min(420px,95vw)] rounded-xl bg-slate-950/95 border border-amber-500/40 text-slate-100 p-3.5 shadow-2xl space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-amber-300">
                      Set Real-Life Scale for Camera / Photo
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCameraScalePanel(false)}
                      className="text-[11px] text-slate-400 hover:text-white"
                    >
                      Done
                    </button>
                  </div>

                  {points.length < 2 ? (
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Tap 2 points across any known object in your photo or camera view (e.g. a credit card, A4 sheet, or ruler), then pick its real length here so every measurement matches real life.
                    </p>
                  ) : (
                    <>
                      <p className="text-xs text-slate-300">
                        Current 2-point span equals this real-world length:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: 'Card (85.6 mm)', meters: 0.0856 },
                          { label: 'Card H (54 mm)', meters: 0.05398 },
                          { label: 'A4 W (210 mm)', meters: 0.21 },
                          { label: 'A4 L (297 mm)', meters: 0.297 },
                          { label: '30 cm Ruler', meters: 0.3 },
                          { label: '1 m', meters: 1.0 },
                          { label: '1 ft', meters: 0.3048 },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => applyCameraReferenceScale(preset.meters, preset.label)}
                            className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-amber-500 hover:text-slate-950 border border-white/10 text-[11px] font-medium transition-colors"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      <form onSubmit={handleApplyCustomRefScale} className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          value={customRefValue}
                          onChange={(e) => setCustomRefValue(e.target.value)}
                          aria-label="Known object length"
                          className="w-24 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 font-mono text-xs text-white"
                        />
                        <select
                          value={customRefUnit}
                          onChange={(e) =>
                            setCustomRefUnit(e.target.value as 'mm' | 'cm' | 'm' | 'in' | 'ft')
                          }
                          aria-label="Known object unit"
                          className="px-2 py-1.5 rounded-lg bg-slate-900 border border-white/15 font-mono text-xs text-white"
                        >
                          <option value="mm">mm</option>
                          <option value="cm">cm</option>
                          <option value="m">m</option>
                          <option value="in">in</option>
                          <option value="ft">ft</option>
                        </select>
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold whitespace-nowrap"
                        >
                          Apply Scale
                        </button>
                      </form>
                    </>
                  )}

                  {cameraScaleLabel && (
                    <div className="pt-1 border-t border-white/10 flex items-center justify-between">
                      <span className="text-[11px] text-emerald-300">Active: {cameraScaleLabel}</span>
                      <button
                        type="button"
                        onClick={resetCameraScale}
                        className="text-[11px] text-rose-300 hover:text-rose-200 underline"
                      >
                        Reset 1:1
                      </button>
                    </div>
                  )}
                </div>
              )}

              {primaryDisplay && metrics && (
                <div className="mb-2 flex items-center gap-3 px-4 py-1.5 rounded-lg bg-slate-950/95 border border-white/20 text-white shadow-xl">
                  <div>
                    <div className="font-mono text-base sm:text-lg font-bold tabular-nums leading-tight">
                      {primaryDisplay}
                    </div>
                    <div className="font-mono text-[11px] text-slate-300 tabular-nums flex flex-wrap items-center gap-1.5">
                      {is2dCameraOrPhoto && !cameraScaleLabel ? (
                        <>
                          <span className="text-amber-300">
                            Unscaled 2D ({cameraPlaneDistance.toFixed(2)}m est.)
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowCameraScalePanel(true)}
                            className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-sans font-semibold hover:bg-amber-400"
                          >
                            Set Real Scale
                          </button>
                        </>
                      ) : is2dCameraOrPhoto && cameraScaleLabel ? (
                        <span className="text-emerald-300">
                          Real Scale ({cameraScaleLabel}) · ±{formatDistance(metrics.error.plusMinusMeters, unit)}
                        </span>
                      ) : webXrActive ? (
                        <span className="text-emerald-300">
                          WebXR Metric 3D · ±{formatDistance(metrics.error.plusMinusMeters, unit)}
                        </span>
                      ) : (
                        <span>
                          Est. error ±{formatDistance(metrics.error.plusMinusMeters, unit)} · {metrics.error.confidenceLabel}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakMeasurement(`${mode} measurement: ${primaryDisplay}`)}
                    aria-label="Read measurement aloud"
                    className="p-2 rounded-md hover:bg-white/10 text-slate-200"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setDockCollapsed((v) => !v)}
                className="mb-1.5 inline-flex items-center gap-1 px-3 py-1 rounded-t-lg bg-slate-950/90 border border-white/15 text-[11px] font-medium text-slate-300 hover:text-white"
              >
                {dockCollapsed ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    Show Controls
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    Hide Controls
                  </>
                )}
              </button>

              {!dockCollapsed && (
                <div className="w-full rounded-xl bg-slate-950/92 border border-white/15 px-3 py-2.5 text-white shadow-2xl flex flex-wrap items-center justify-between gap-2">
                  {/* Measurement Mode Switcher */}
                  <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-white/10 overflow-x-auto">
                    {MODE_LABELS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleModeChange(m.id)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                          mode === m.id
                            ? 'bg-amber-500 text-slate-950 font-semibold'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {/* Primary Action + History Stack */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={undoStack.length === 0}
                      aria-label="Undo last point"
                      className="p-2 rounded-lg border border-white/10 hover:bg-white/10 disabled:opacity-35"
                    >
                      <Undo2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleRedo}
                      disabled={redoStack.length === 0}
                      aria-label="Redo point"
                      className="p-2 rounded-lg border border-white/10 hover:bg-white/10 disabled:opacity-35"
                    >
                      <Redo2 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => viewportRef.current?.placeAtReticle()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Add Point
                    </button>

                    <button
                      type="button"
                      onClick={handleClear}
                      disabled={points.length === 0}
                      aria-label="Clear all points"
                      className="p-2 rounded-lg border border-white/10 hover:bg-white/10 disabled:opacity-35"
                    >
                      <Eraser className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Utility Toggles */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCycleUnit}
                      aria-label={`Change unit, current ${UNIT_LABELS[unit]}`}
                      className="px-2.5 py-1.5 rounded-lg border border-white/15 bg-slate-900 font-mono text-xs font-semibold hover:bg-slate-800 whitespace-nowrap"
                    >
                      {UNIT_LABELS[unit]}
                    </button>

                    <button
                      type="button"
                      onClick={() => setSnapEnabled((s) => !s)}
                      aria-pressed={snapEnabled}
                      aria-label="Toggle magnetic edge snapping"
                      className={`p-2 rounded-lg border transition-colors ${
                        snapEnabled
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                          : 'border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Magnet className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setLidarOverlayVisible((v) => !v)}
                      aria-pressed={lidarOverlayVisible}
                      aria-label="Toggle LiDAR mesh overlay"
                      className={`p-2 rounded-lg border transition-colors ${
                        lidarOverlayVisible
                          ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                          : 'border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Grid className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleFlashlight}
                      aria-pressed={flashlightOn}
                      aria-label={flashlightOn ? 'Turn off flashlight' : 'Turn on flashlight'}
                      className={`p-2 rounded-lg border transition-colors ${
                        flashlightOn
                          ? 'border-amber-400/70 bg-amber-400/20 text-amber-300'
                          : 'border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Flashlight className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleCamera}
                      aria-pressed={cameraPassthrough}
                      aria-label={cameraPassthrough ? 'Close live device camera' : 'Open live device camera'}
                      className={`p-2 rounded-lg border transition-colors ${
                        cameraPassthrough
                          ? 'border-amber-400/70 bg-amber-400/20 text-amber-300'
                          : 'border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Camera className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                      className="p-2 rounded-lg border border-white/10 text-slate-300 hover:text-white"
                    >
                      {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="flex-1 overflow-y-auto">
            <HistoryView
              measurements={savedMeasurements}
              unit={unit}
              onDelete={handleDeleteSaved}
              onLoadIntoViewport={handleLoadIntoViewport}
            />
          </div>
        )}

        {activeTab === 'native' && (
          <div className="flex-1 overflow-y-auto">
            <NativeDeliverablesView />
          </div>
        )}
      </main>

      {/* Modals */}
      <OnboardingModal
        isOpen={showOnboarding}
        onDismiss={() => {
          markOnboardingCompleted();
          setShowOnboarding(false);
        }}
      />

      <CalibrationModal
        isOpen={showCalibration}
        calibration={calibration}
        currentMeasuredMeters={
          points.length >= 2
            ? euclideanDistance(points[0].position, points[1].position)
            : null
        }
        onClose={() => setShowCalibration(false)}
        onFocusObject={handleFocusObject}
        onApplyCalibration={setCalibration}
      />

      <SaveMeasurementModal
        isOpen={saveModalData.open}
        mode={mode}
        valueMeters={metrics?.valueMeters ?? 0}
        areaSqMeters={metrics?.areaSqMeters}
        unit={unit}
        screenshotDataUrl={saveModalData.screenshot}
        onClose={() => setSaveModalData({ open: false })}
        onSave={handleSaveMeasurement}
      />
    </div>
  );
}
