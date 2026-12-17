import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  angleDegrees,
  applyCalibrationScale,
  estimateErrorRange,
  euclideanDistance,
  formatArea,
  formatDistance,
  polygonArea3D,
  polygonPerimeter,
  polylineLength,
  smoothFrameSamples,
  snapToTargets,
  trackingQualityStatus,
  verticalHeight,
  type MeasurementMode,
  type TrackingQuality,
  type UnitType,
  type Vec3,
} from '../domain/measurementMath';
import type { AnchorPoint } from '../domain/types';
import { buildARStudioScene, type SceneEnvironmentAssets } from '../three/arSceneBuilder';
import { triggerHaptic } from '../utils/storageAndExport';

export type CameraPreset = 'workbench' | 'credit_card' | 'a4_sheet' | 'room_overview';
export type CameraPlaneMode = 'front' | 'table';

export interface ARViewportHandle {
  placeAtReticle: () => void;
  captureSnapshot: () => string | null;
  focusPreset: (preset: CameraPreset) => void;
  openCamera: () => void;
  closeCamera: () => void;
  setFlashlight: (enabled: boolean) => void;
  freezeCameraFrame: () => void;
  resumeLiveCamera: () => void;
  openPhotoPicker: () => void;
  startWebXrAr: () => void;
  stopWebXrAr: () => void;
}

interface ScreenLabel {
  id: string;
  x: number;
  y: number;
  primaryText: string;
  secondaryText?: string;
  visible: boolean;
}

interface ARViewportProps {
  points: AnchorPoint[];
  mode: MeasurementMode;
  unit: UnitType;
  trackingQuality: TrackingQuality;
  calibrationFactor: number;
  snapEnabled: boolean;
  flashlightOn: boolean;
  lidarOverlayVisible: boolean;
  cameraPassthrough: boolean;
  cameraPlaneMode: CameraPlaneMode;
  cameraPlaneDistance: number;
  xrOverlayElement?: HTMLElement | null;
  onCameraActiveChange?: (active: boolean) => void;
  onPhotoBackdropChange?: (hasPhoto: boolean) => void;
  onWebXrSupportChange?: (supported: boolean) => void;
  onWebXrActiveChange?: (active: boolean) => void;
  onRequestCloseCamera?: () => void;
  onAddPoint: (point: AnchorPoint) => void;
  onPreviewDragPoint: (id: string, position: Vec3, snapped: boolean, snapLabel?: string) => void;
  onCommitDragPoint: () => void;
  onBlockedTap: (hint: string) => void;
}

const PRESET_VIEWS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  workbench: { pos: [0.0, 1.38, 0.92], target: [0.0, 0.78, -0.02] },
  credit_card: { pos: [-0.42, 0.98, 0.34], target: [-0.42, 0.75, 0.14] },
  a4_sheet: { pos: [0.24, 1.12, 0.38], target: [0.24, 0.75, 0.05] },
  room_overview: { pos: [1.65, 1.75, 1.85], target: [-0.1, 0.65, -0.35] },
};

// Reusable scratch vectors (zero allocation in render loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _proj = new THREE.Vector3();

export const ARViewport = React.forwardRef<ARViewportHandle, ARViewportProps>(function ARViewport(
  {
    points,
    mode,
    unit,
    trackingQuality,
    calibrationFactor,
    snapEnabled,
    flashlightOn,
    lidarOverlayVisible,
    cameraPassthrough,
    cameraPlaneMode,
    cameraPlaneDistance,
    xrOverlayElement,
    onCameraActiveChange,
    onPhotoBackdropChange,
    onWebXrSupportChange,
    onWebXrActiveChange,
    onRequestCloseCamera,
    onAddPoint,
    onPreviewDragPoint,
    onCommitDragPoint,
    onBlockedTap,
  }: ARViewportProps,
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const torchVideoRef = useRef<HTMLVideoElement | null>(null);
  const photoImgRef = useRef<HTMLImageElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const torchStreamRef = useRef<MediaStream | null>(null);
  const cameraTokenRef = useRef(0);
  const torchTokenRef = useRef(0);
  const cameraIntendedOpenRef = useRef(false);
  const torchIntendedOnRef = useRef(false);
  const torchNoticeTimerRef = useRef<number | null>(null);
  const wasLiveCameraRef = useRef(false);

  const xrSessionRef = useRef<XRSession | null>(null);
  const xrHitTestSourceRef = useRef<XRHitTestSource | null>(null);
  const xrRefSpaceRef = useRef<XRReferenceSpace | null>(null);
  const xrLastHitVecRef = useRef<Vec3 | null>(null);
  const xrActiveRef = useRef(false);

  const [hoverSnapLabel, setHoverSnapLabel] = useState<string | null>(null);
  const [isDraggingAnchor, setIsDraggingAnchor] = useState(false);
  const [screenLabels, setScreenLabels] = useState<ScreenLabel[]>([]);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [photoBackdropUrl, setPhotoBackdropUrl] = useState<string | null>(null);
  const [torchNotice, setTorchNotice] = useState<string | null>(null);
  const [webXrActive, setWebXrActive] = useState(false);
  const [xrSurfaceLocked, setXrSurfaceLocked] = useState(false);

  // Store latest props in refs so WebGL mount effect never restarts
  const propsRef = useRef({
    points,
    mode,
    unit,
    trackingQuality,
    calibrationFactor,
    snapEnabled,
    flashlightOn,
    lidarOverlayVisible,
    cameraPassthrough,
    cameraPlaneMode,
    cameraPlaneDistance,
    cameraReady,
    cameraError,
    photoBackdropUrl,
    webXrActive,
    onAddPoint,
    onPreviewDragPoint,
    onCommitDragPoint,
    onBlockedTap,
  });
  propsRef.current = {
    points,
    mode,
    unit,
    trackingQuality,
    calibrationFactor,
    snapEnabled,
    flashlightOn,
    lidarOverlayVisible,
    cameraPassthrough,
    cameraPlaneMode,
    cameraPlaneDistance,
    cameraReady,
    cameraError,
    photoBackdropUrl,
    webXrActive,
    onAddPoint,
    onPreviewDragPoint,
    onCommitDragPoint,
    onBlockedTap,
  };

  const sceneRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    assets: SceneEnvironmentAssets;
    measurementGroup: THREE.Group;
    anchorHandles: THREE.Mesh[];
    xrReticleMesh: THREE.Mesh;
    requestRender: () => void;
    cameraTransition: {
      active: boolean;
      targetPos: THREE.Vector3;
      targetLook: THREE.Vector3;
    };
    isSoftwareGl: boolean;
  } | null>(null);

  const showTorchNotice = (msg: string) => {
    setTorchNotice(msg);
    if (torchNoticeTimerRef.current !== null) {
      window.clearTimeout(torchNoticeTimerRef.current);
    }
    torchNoticeTimerRef.current = window.setTimeout(() => {
      setTorchNotice(null);
      torchNoticeTimerRef.current = null;
    }, 4500);
  };

  const applyTorchToTrack = async (
    track: MediaStreamTrack,
    enabled: boolean
  ): Promise<{ ok: boolean; reason?: 'unsupported' | 'error' }> => {
    try {
      const caps = track.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
      if (caps && 'torch' in caps && !caps.torch) {
        return { ok: false, reason: 'unsupported' };
      }
      await track.applyConstraints({
        advanced: [{ torch: enabled } as MediaTrackConstraintSet & { torch?: boolean }],
      });
      return { ok: true };
    } catch {
      return { ok: false, reason: 'error' };
    }
  };

  const stopTorchStream = () => {
    if (torchStreamRef.current) {
      torchStreamRef.current.getVideoTracks().forEach((track) => {
        void track
          .applyConstraints({
            advanced: [{ torch: false } as MediaTrackConstraintSet & { torch?: boolean }],
          })
          .catch(() => {});
        track.stop();
      });
      torchStreamRef.current = null;
    }
    if (torchVideoRef.current) {
      torchVideoRef.current.pause();
      torchVideoRef.current.srcObject = null;
    }
  };

  const setFlashlightFromGesture = (enabled: boolean) => {
    const token = ++torchTokenRef.current;
    torchIntendedOnRef.current = enabled;
    setTorchNotice(null);

    const liveTrack = streamRef.current?.getVideoTracks()[0];
    if (liveTrack && liveTrack.readyState === 'live') {
      void applyTorchToTrack(liveTrack, enabled).then((res) => {
        if (!enabled || torchTokenRef.current !== token) return;
        if (!res.ok) {
          showTorchNotice(
            'Device hardware flashlight is unsupported on this camera/browser; 3D spotlight active.'
          );
        }
      });
      return;
    }

    if (!enabled) {
      stopTorchStream();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      showTorchNotice('Hardware flashlight requires live camera access; virtual spotlight active.');
      return;
    }

    stopTorchStream();
    let pendingTorchStream: Promise<MediaStream>;
    try {
      pendingTorchStream = navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
    } catch {
      showTorchNotice('Unable to access hardware flashlight; virtual spotlight active.');
      return;
    }

    pendingTorchStream
      .then(async (stream) => {
        if (
          torchTokenRef.current !== token ||
          !torchIntendedOnRef.current ||
          streamRef.current !== null
        ) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        torchStreamRef.current = stream;
        if (torchVideoRef.current) {
          torchVideoRef.current.srcObject = stream;
          await torchVideoRef.current.play().catch(() => {});
        }
        if (torchTokenRef.current !== token || !torchIntendedOnRef.current) {
          stopTorchStream();
          return;
        }
        const track = stream.getVideoTracks()[0];
        const res = track ? await applyTorchToTrack(track, true) : { ok: false };
        if (!res.ok && torchTokenRef.current === token && torchIntendedOnRef.current) {
          stopTorchStream();
          showTorchNotice(
            'Hardware torch is unavailable in this browser or device (Android Chrome rear camera required); virtual spotlight active.'
          );
        }
      })
      .catch((err: unknown) => {
        if (torchTokenRef.current !== token || !torchIntendedOnRef.current) return;
        const errName = err instanceof DOMException ? err.name : (err as { name?: string })?.name ?? '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          showTorchNotice(
            'Allow Camera permission in browser settings to open the phone flashlight; virtual spotlight active.'
          );
        } else {
          showTorchNotice(
            'Hardware torch is unavailable on this device; virtual spotlight active.'
          );
        }
      });
  };

  const stopActiveStream = () => {
    if (streamRef.current) {
      streamRef.current.getVideoTracks().forEach((track) => {
        void track
          .applyConstraints({
            advanced: [{ torch: false } as MediaTrackConstraintSet & { torch?: boolean }],
          })
          .catch(() => {});
      });
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
  };

  const clearPhotoBackdrop = () => {
    setPhotoBackdropUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    onPhotoBackdropChange?.(false);
  };

  const stopWebXrArInternal = async () => {
    const session = xrSessionRef.current;
    xrSessionRef.current = null;
    if (xrHitTestSourceRef.current) {
      try {
        xrHitTestSourceRef.current.cancel();
      } catch {
        // ignore
      }
      xrHitTestSourceRef.current = null;
    }
    xrRefSpaceRef.current = null;
    xrLastHitVecRef.current = null;
    xrActiveRef.current = false;
    setWebXrActive(false);
    setXrSurfaceLocked(false);
    onWebXrActiveChange?.(false);

    const ctx = sceneRefs.current;
    if (ctx) {
      ctx.renderer.setAnimationLoop(null);
      ctx.renderer.xr.enabled = false;
      ctx.xrReticleMesh.visible = false;
      ctx.requestRender();
    }

    if (session) {
      await session.end().catch(() => {});
    }
  };

  const startWebXrArInternal = async () => {
    const ctx = sceneRefs.current;
    if (!ctx || !navigator.xr) {
      showTorchNotice('WebXR live 3D AR is not supported on this browser.');
      return;
    }
    stopTorchStream();
    stopActiveStream();
    clearPhotoBackdrop();
    setCameraError(null);
    setCameraStarting(true);

    try {
      const overlayRoot = xrOverlayElement ?? mountRef.current?.parentElement ?? undefined;
      const session = await navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test'],
        optionalFeatures: overlayRoot ? ['dom-overlay', 'local-floor'] : ['local-floor'],
        ...(overlayRoot ? { domOverlay: { root: overlayRoot } } : {}),
      } as XRSessionInit);

      xrSessionRef.current = session;
      xrActiveRef.current = true;
      setWebXrActive(true);
      onWebXrActiveChange?.(true);
      onCameraActiveChange?.(true);
      setCameraReady(true);
      setCameraStarting(false);

      ctx.renderer.xr.enabled = true;
      ctx.renderer.xr.setReferenceSpaceType('local');
      await ctx.renderer.xr.setSession(session);

      const refSpace = await session.requestReferenceSpace('local');
      const viewerSpace = await session.requestReferenceSpace('viewer');
      xrRefSpaceRef.current = refSpace;
      const hitTestSource = session.requestHitTestSource
        ? await session.requestHitTestSource({ space: viewerSpace })
        : undefined;
      xrHitTestSourceRef.current = hitTestSource ?? null;

      ctx.scene.background = null;
      ctx.scene.fog = null;
      ctx.renderer.setClearAlpha(0);
      ctx.assets.roomGroup.visible = false;
      ctx.assets.lidarOverlayGroup.visible = false;
      ctx.assets.planeOverlayGroup.visible = false;
      ctx.assets.liveCameraPlaneGroup.visible = false;

      let labelTick = 0;
      session.addEventListener('end', () => {
        void stopWebXrArInternal();
      });

      ctx.renderer.setAnimationLoop((_ts, frame?: XRFrame) => {
        if (!xrActiveRef.current) return;
        if (frame && xrHitTestSourceRef.current && xrRefSpaceRef.current) {
          const hits = frame.getHitTestResults(xrHitTestSourceRef.current);
          if (hits.length > 0) {
            const pose = hits[0].getPose(xrRefSpaceRef.current);
            if (pose) {
              ctx.xrReticleMesh.visible = true;
              ctx.xrReticleMesh.matrix.fromArray(pose.transform.matrix);
              ctx.xrReticleMesh.matrix.decompose(
                ctx.xrReticleMesh.position,
                ctx.xrReticleMesh.quaternion,
                ctx.xrReticleMesh.scale
              );
              xrLastHitVecRef.current = {
                x: pose.transform.position.x,
                y: pose.transform.position.y,
                z: pose.transform.position.z,
              };
              setXrSurfaceLocked(true);
            }
          } else {
            ctx.xrReticleMesh.visible = false;
            xrLastHitVecRef.current = null;
            setXrSurfaceLocked(false);
          }
        }
        ctx.renderer.render(ctx.scene, ctx.camera);
        labelTick += 1;
        if (labelTick % 3 === 0) {
          syncScreenLabels();
        }
      });
    } catch (err) {
      setCameraStarting(false);
      await stopWebXrArInternal();
      const msg = err instanceof Error ? err.message : 'Unable to start WebXR AR session.';
      setCameraError(
        `True 3D WebXR AR could not start (${msg}). Use Live Camera or Capture Photo below and set a known Reference Scale.`
      );
    }
  };

  const freezeLiveFrameInternal = () => {
    const videoEl = videoRef.current;
    if (!videoEl || videoEl.readyState < 2) return;
    const vw = videoEl.videoWidth || 1280;
    const vh = videoEl.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = vw;
    canvas.height = vh;
    const c2d = canvas.getContext('2d');
    if (!c2d) return;
    c2d.drawImage(videoEl, 0, 0, vw, vh);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    stopActiveStream();
    setPhotoBackdropUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return dataUrl;
    });
    onPhotoBackdropChange?.(true);
    setCameraReady(true);
    setCameraError(null);
    onCameraActiveChange?.(true);
  };

  const startCameraFromGesture = () => {
    if (xrActiveRef.current) {
      void stopWebXrArInternal();
    }
    const token = ++cameraTokenRef.current;
    cameraIntendedOpenRef.current = true;
    // Free any standalone torch stream before opening live camera to avoid device lock
    stopTorchStream();
    stopActiveStream();
    clearPhotoBackdrop();
    setCameraError(null);
    setCameraReady(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStarting(false);
      setCameraError(
        'Live video streaming is unavailable in this browser context. Use Photo / Native Camera below or switch browsers.'
      );
      onCameraActiveChange?.(false);
      return;
    }

    setCameraStarting(true);

    // Must be called synchronously inside user click stack to preserve browser user activation
    let pendingPromise: Promise<MediaStream>;
    try {
      pendingPromise = navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
    } catch (syncErr) {
      setCameraStarting(false);
      const msg = syncErr instanceof Error ? syncErr.message : 'Unable to request camera.';
      setCameraError(msg);
      onCameraActiveChange?.(false);
      return;
    }

    pendingPromise
      .then(async (stream) => {
        if (cameraTokenRef.current !== token || !cameraIntendedOpenRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const videoEl = videoRef.current;
        if (videoEl) {
          videoEl.srcObject = stream;
          await videoEl.play().catch(() => {});
        }
        if (cameraTokenRef.current !== token || !cameraIntendedOpenRef.current) {
          stopActiveStream();
          return;
        }
        if (propsRef.current.flashlightOn) {
          const track = stream.getVideoTracks()[0];
          if (track) {
            void applyTorchToTrack(track, true);
          }
        }
        setCameraReady(true);
        setCameraStarting(false);
        setCameraError(null);
        onCameraActiveChange?.(true);
      })
      .catch(async (err: unknown) => {
        if (cameraTokenRef.current !== token || !cameraIntendedOpenRef.current) {
          return;
        }
        const errName = err instanceof DOMException ? err.name : (err as { name?: string })?.name ?? '';

        // Only retry generic constraints for non-permission constraint/hardware errors
        if (errName === 'OverconstrainedError' || errName === 'ConstraintNotSatisfiedError') {
          try {
            const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            if (cameraTokenRef.current !== token || !cameraIntendedOpenRef.current) {
              fallbackStream.getTracks().forEach((t) => t.stop());
              return;
            }
            streamRef.current = fallbackStream;
            if (videoRef.current) {
              videoRef.current.srcObject = fallbackStream;
              await videoRef.current.play().catch(() => {});
            }
            setCameraReady(true);
            setCameraStarting(false);
            setCameraError(null);
            onCameraActiveChange?.(true);
            return;
          } catch {
            // Fall through to error message below
          }
        }

        let permState: string | null = null;
        try {
          if (navigator.permissions?.query) {
            const status = await navigator.permissions.query({ name: 'camera' as PermissionName });
            permState = status.state;
          }
        } catch {
          permState = null;
        }

        if (cameraTokenRef.current !== token || !cameraIntendedOpenRef.current) {
          return;
        }

        setCameraStarting(false);
        setCameraReady(false);
        onCameraActiveChange?.(false);

        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError' || permState === 'denied') {
          const inIframe = typeof window !== 'undefined' && window.self !== window.top;
          setCameraError(
            inIframe
              ? 'Camera access is blocked in this embedded preview or site permissions. Allow Camera in your browser site settings (lock/camera icon) and tap Retry Camera, or open a camera photo below.'
              : 'Camera permission is denied in browser settings. Enable Camera for this site and tap Retry Camera, or open a camera photo below.'
          );
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setCameraError('No camera hardware detected. Connect a camera and tap Retry Camera, or open a photo below.');
        } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
          setCameraError('Camera is busy in another app or tab. Close it and tap Retry Camera.');
        } else {
          setCameraError('Could not start live camera feed. Tap Retry Camera or open a camera photo below.');
        }
      });
  };

  const closeCameraInternal = () => {
    cameraTokenRef.current += 1;
    cameraIntendedOpenRef.current = false;
    if (xrActiveRef.current) {
      void stopWebXrArInternal();
    }
    stopActiveStream();
    clearPhotoBackdrop();
    setCameraReady(false);
    setCameraStarting(false);
    setCameraError(null);
    onCameraActiveChange?.(false);
  };

  const handlePhotoBackdropSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (xrActiveRef.current) {
      void stopWebXrArInternal();
    }
    stopActiveStream();
    const url = URL.createObjectURL(file);
    setPhotoBackdropUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return url;
    });
    onPhotoBackdropChange?.(true);
    setCameraError(null);
    setCameraStarting(false);
    setCameraReady(true);
    onCameraActiveChange?.(true);
  };

  // Detect WebXR immersive-ar availability once on mount
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.xr?.isSessionSupported) {
      navigator.xr
        .isSessionSupported('immersive-ar')
        .then((supported) => onWebXrSupportChange?.(supported))
        .catch(() => onWebXrSupportChange?.(false));
    } else {
      onWebXrSupportChange?.(false);
    }
  }, []);

  // Sync if parent closes cameraPassthrough externally & stop streams on unmount
  useEffect(() => {
    if (!cameraPassthrough) {
      closeCameraInternal();
    }
  }, [cameraPassthrough]);

  useEffect(() => {
    return () => {
      closeCameraInternal();
      stopTorchStream();
      if (torchNoticeTimerRef.current !== null) {
        window.clearTimeout(torchNoticeTimerRef.current);
      }
    };
  }, []);

  // Helper to compute 2D screen labels from current 3D measurement geometry
  const syncScreenLabels = () => {
    const ctx = sceneRefs.current;
    if (!ctx) return;
    const { camera, renderer } = ctx;
    const { points: pts, mode: currentMode, unit: currentUnit, trackingQuality: quality, calibrationFactor: cal } =
      propsRef.current;

    const width = renderer.domElement.clientWidth || 1;
    const height = renderer.domElement.clientHeight || 1;

    const projectToScreen = (p: Vec3): { x: number; y: number; visible: boolean } => {
      _proj.set(p.x, p.y, p.z).project(camera);
      const visible = _proj.z >= -1 && _proj.z <= 1;
      return {
        x: ((_proj.x + 1) / 2) * width,
        y: (-(_proj.y - 1) / 2) * height,
        visible,
      };
    };

    const labels: ScreenLabel[] = [];

    if (currentMode === 'distance' || currentMode === 'path') {
      for (let i = 1; i < pts.length; i += 1) {
        const a = pts[i - 1].position;
        const b = pts[i].position;
        const rawDist = euclideanDistance(a, b);
        const dist = applyCalibrationScale(rawDist, cal);
        const err = estimateErrorRange(dist, quality);
        const midPt: Vec3 = {
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2 + 0.035,
          z: (a.z + b.z) / 2,
        };
        const screen = projectToScreen(midPt);
        labels.push({
          id: `seg-${i}`,
          x: screen.x,
          y: screen.y,
          visible: screen.visible,
          primaryText: formatDistance(dist, currentUnit),
          secondaryText: `±${formatDistance(err.plusMinusMeters, currentUnit)}`,
        });
      }
      if (currentMode === 'path' && pts.length >= 3) {
        const total = applyCalibrationScale(polylineLength(pts.map((p) => p.position)), cal);
        const last = pts[pts.length - 1].position;
        const screen = projectToScreen({ x: last.x, y: last.y + 0.07, z: last.z });
        labels.push({
          id: 'path-total',
          x: screen.x,
          y: screen.y,
          visible: screen.visible,
          primaryText: `Total ${formatDistance(total, currentUnit)}`,
        });
      }
    } else if (currentMode === 'area' && pts.length >= 2) {
      const vecs = pts.map((p) => p.position);
      for (let i = 1; i < vecs.length; i += 1) {
        const a = vecs[i - 1];
        const b = vecs[i];
        const dist = applyCalibrationScale(euclideanDistance(a, b), cal);
        const screen = projectToScreen({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 0.025, z: (a.z + b.z) / 2 });
        labels.push({
          id: `poly-edge-${i}`,
          x: screen.x,
          y: screen.y,
          visible: screen.visible,
          primaryText: formatDistance(dist, currentUnit),
        });
      }
      if (vecs.length >= 3) {
        const area = polygonArea3D(vecs) * cal * cal;
        const perim = applyCalibrationScale(polygonPerimeter(vecs, true), cal);
        const centroid = vecs.reduce(
          (acc, v) => ({ x: acc.x + v.x / vecs.length, y: acc.y + v.y / vecs.length, z: acc.z + v.z / vecs.length }),
          { x: 0, y: 0, z: 0 }
        );
        const screen = projectToScreen({ x: centroid.x, y: centroid.y + 0.05, z: centroid.z });
        labels.push({
          id: 'poly-area',
          x: screen.x,
          y: screen.y,
          visible: screen.visible,
          primaryText: formatArea(area, currentUnit),
          secondaryText: `Perimeter ${formatDistance(perim, currentUnit)}`,
        });
      }
    } else if (currentMode === 'angle' && pts.length === 3) {
      const deg = angleDegrees(pts[0].position, pts[1].position, pts[2].position);
      const vertex = pts[1].position;
      const screen = projectToScreen({ x: vertex.x, y: vertex.y + 0.06, z: vertex.z });
      labels.push({
        id: 'angle-val',
        x: screen.x,
        y: screen.y,
        visible: screen.visible,
        primaryText: `${deg.toFixed(1)}°`,
        secondaryText: 'Interior Angle',
      });
    } else if (currentMode === 'height' && pts.length >= 2) {
      const a = pts[0].position;
      const b = pts[1].position;
      const h = applyCalibrationScale(verticalHeight(a, b), cal);
      const err = estimateErrorRange(h, quality);
      const midPt: Vec3 = { x: a.x, y: (a.y + b.y) / 2, z: a.z };
      const screen = projectToScreen(midPt);
      labels.push({
        id: 'height-val',
        x: screen.x,
        y: screen.y,
        visible: screen.visible,
        primaryText: `H ${formatDistance(h, currentUnit)}`,
        secondaryText: `±${formatDistance(err.plusMinusMeters, currentUnit)}`,
      });
    }

    setScreenLabels(labels);
  };

  // Mount Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f141c);
    scene.fog = new THREE.Fog(0x0f141c, 4.5, 11.0);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      48,
      (container.clientWidth || 1280) / (container.clientHeight || 720),
      0.03,
      30
    );
    camera.position.set(...PRESET_VIEWS.workbench.pos);

    // Three-point warm/cool studio lighting
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3f2e21, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.55);
    keyLight.position.set(1.8, 3.2, 2.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -2.2;
    keyLight.shadow.camera.right = 2.2;
    keyLight.shadow.camera.top = 2.2;
    keyLight.shadow.camera.bottom = -2.2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    rimLight.position.set(-2.0, 2.0, -2.0);
    scene.add(rimLight);

    const assets = buildARStudioScene(scene, renderer, isSoftwareGl);

    const xrReticleGeo = new THREE.RingGeometry(0.025, 0.036, 32).rotateX(-Math.PI / 2);
    const xrReticleMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      side: THREE.DoubleSide,
    });
    const xrReticleMesh = new THREE.Mesh(xrReticleGeo, xrReticleMat);
    xrReticleMesh.visible = false;
    scene.add(xrReticleMesh);

    const measurementGroup = new THREE.Group();
    scene.add(measurementGroup);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...PRESET_VIEWS.workbench.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.22;
    controls.maxDistance = 4.6;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.update();

    const cameraTransition = {
      active: false,
      targetPos: new THREE.Vector3(...PRESET_VIEWS.workbench.pos),
      targetLook: new THREE.Vector3(...PRESET_VIEWS.workbench.target),
    };

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTick = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const requestRender = () => {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTick) / 1000);
        lastTick = now;

        if (cameraTransition.active) {
          const factor = isSoftwareGl ? 1 : 1 - Math.exp(-9 * dt);
          camera.position.lerp(cameraTransition.targetPos, factor);
          controls.target.lerp(cameraTransition.targetLook, factor);
          if (
            camera.position.distanceTo(cameraTransition.targetPos) < 0.004 &&
            controls.target.distanceTo(cameraTransition.targetLook) < 0.004
          ) {
            camera.position.copy(cameraTransition.targetPos);
            controls.target.copy(cameraTransition.targetLook);
            cameraTransition.active = false;
          } else {
            renderDirty = true;
          }
        }

        // Aim flashlight from camera toward controls target
        assets.flashlightLight.position.copy(camera.position);
        assets.flashlightLight.target.position.copy(controls.target);
        assets.flashlightLight.target.updateMatrixWorld();

        if (controls.enabled) {
          controls.update();
        }
        renderer.render(scene, camera);
        syncScreenLabels();

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const handleControlsStart = () => {
      cameraTransition.active = false;
    };
    const handleControlsChange = () => {
      requestRender();
    };
    controls.addEventListener('start', handleControlsStart);
    controls.addEventListener('change', handleControlsChange);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    sceneRefs.current = {
      scene,
      camera,
      renderer,
      controls,
      assets,
      measurementGroup,
      anchorHandles: [],
      xrReticleMesh,
      requestRender,
      cameraTransition,
      isSoftwareGl,
    };

    // Raycaster interaction (tap to place, drag anchor handles)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const fallbackPlane = new THREE.Plane();
    const fallbackNormal = new THREE.Vector3();
    const fallbackPoint = new THREE.Vector3();
    let pointerDownPos = { x: 0, y: 0 };
    let draggingAnchorId: string | null = null;
    let lastHoverCheck = 0;

    const getNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const isLiveCameraMode = () =>
      propsRef.current.cameraPassthrough &&
      !propsRef.current.cameraError &&
      (propsRef.current.cameraReady || Boolean(propsRef.current.photoBackdropUrl));

    const getRaycastTargets = () =>
      isLiveCameraMode() ? [assets.liveCameraPlaneMesh] : assets.interactables;

    const raycastWithSmoothingAndSnap = (ndcX: number, ndcY: number) => {
      if (propsRef.current.webXrActive) {
        if (xrLastHitVecRef.current) {
          return { point: { ...xrLastHitVecRef.current }, snapped: false };
        }
        return null;
      }
      const sampleOffsets = [
        [0, 0],
        [0.0025, 0],
        [-0.0025, 0],
        [0, 0.0025],
        [0, -0.0025],
      ];
      const targets = getRaycastTargets();
      const samples: Vec3[] = [];
      for (const [ox, oy] of sampleOffsets) {
        raycaster.setFromCamera(new THREE.Vector2(ndcX + ox, ndcY + oy), camera);
        const hits = raycaster.intersectObjects(targets, false);
        if (hits.length > 0) {
          const p = hits[0].point;
          samples.push({ x: p.x, y: p.y, z: p.z });
        } else if (isLiveCameraMode()) {
          // Analytical front-plane fallback so taps above table horizon never silently fail
          fallbackNormal.set(0, 0, 1);
          fallbackPlane.setFromNormalAndCoplanarPoint(
            fallbackNormal,
            new THREE.Vector3(0, 0, -propsRef.current.cameraPlaneDistance)
          );
          if (raycaster.ray.intersectPlane(fallbackPlane, fallbackPoint)) {
            samples.push({ x: fallbackPoint.x, y: fallbackPoint.y, z: fallbackPoint.z });
          }
        }
      }
      if (samples.length === 0) return null;
      const smoothed = smoothFrameSamples(samples);
      if (propsRef.current.snapEnabled && !isLiveCameraMode()) {
        return snapToTargets(smoothed, assets.snapVertices, assets.snapEdges, 0.024);
      }
      return { point: smoothed, snapped: false };
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      getNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);

      const handles = sceneRefs.current?.anchorHandles ?? [];
      const handleHits = raycaster.intersectObjects(handles, false);
      if (handleHits.length > 0) {
        const anchorId = handleHits[0].object.userData.anchorId as string | undefined;
        if (anchorId) {
          draggingAnchorId = anchorId;
          setIsDraggingAnchor(true);
          controls.enabled = false;
          renderer.domElement.setPointerCapture(e.pointerId);
          triggerHaptic(10);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      getNdc(e.clientX, e.clientY);

      if (draggingAnchorId) {
        const res = raycastWithSmoothingAndSnap(pointerNdc.x, pointerNdc.y);
        if (res) {
          propsRef.current.onPreviewDragPoint(draggingAnchorId, res.point, res.snapped, res.snapLabel);
          setHoverSnapLabel(res.snapped ? res.snapLabel ?? 'Snapped' : null);
        }
        return;
      }

      const now = performance.now();
      if (now - lastHoverCheck < 45) return;
      lastHoverCheck = now;

      raycaster.setFromCamera(pointerNdc, camera);
      const handles = sceneRefs.current?.anchorHandles ?? [];
      const handleHits = raycaster.intersectObjects(handles, false);
      if (handleHits.length > 0) {
        renderer.domElement.style.cursor = 'grab';
        setHoverSnapLabel('Drag point to fine-tune');
        return;
      }

      if (propsRef.current.snapEnabled && !isLiveCameraMode()) {
        const surfaceHits = raycaster.intersectObjects(assets.interactables, false);
        if (surfaceHits.length > 0) {
          const hp = surfaceHits[0].point;
          const snapRes = snapToTargets({ x: hp.x, y: hp.y, z: hp.z }, assets.snapVertices, assets.snapEdges, 0.024);
          setHoverSnapLabel(snapRes.snapped ? snapRes.snapLabel ?? 'Magnetic Snap' : null);
          renderer.domElement.style.cursor = snapRes.snapped ? 'crosshair' : 'default';
          return;
        }
      }

      setHoverSnapLabel(null);
      renderer.domElement.style.cursor = isLiveCameraMode() ? 'crosshair' : 'default';
    };

    const onPointerUp = (e: PointerEvent) => {
      if (draggingAnchorId) {
        draggingAnchorId = null;
        setIsDraggingAnchor(false);
        controls.enabled = !isLiveCameraMode() && !propsRef.current.webXrActive;
        if (renderer.domElement.hasPointerCapture(e.pointerId)) {
          renderer.domElement.releasePointerCapture(e.pointerId);
        }
        propsRef.current.onCommitDragPoint();
        triggerHaptic(8);
        return;
      }

      if (e.button !== 0) return;
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      const maxTapDistSq = e.pointerType === 'touch' ? 324 : 64;
      if (dx * dx + dy * dy > maxTapDistSq) {
        return; // Camera orbit drag, not a tap
      }

      const status = trackingQualityStatus(propsRef.current.trackingQuality);
      if (!status.canPlace) {
        propsRef.current.onBlockedTap(status.hint);
        triggerHaptic([20, 30, 20]);
        return;
      }

      getNdc(e.clientX, e.clientY);
      const res = raycastWithSmoothingAndSnap(pointerNdc.x, pointerNdc.y);
      if (res) {
        propsRef.current.onAddPoint({
          id: `pt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          position: res.point,
          snapped: res.snapped,
          snapLabel: res.snapLabel,
        });
        triggerHaptic(12);
      } else if (propsRef.current.webXrActive) {
        propsRef.current.onBlockedTap('Move phone slowly over a textured surface until green reticle locks');
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      if (draggingAnchorId) {
        draggingAnchorId = null;
        setIsDraggingAnchor(false);
        controls.enabled = !isLiveCameraMode() && !propsRef.current.webXrActive;
        if (renderer.domElement.hasPointerCapture(e.pointerId)) {
          renderer.domElement.releasePointerCapture(e.pointerId);
        }
      }
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerCancel);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1280;
      const h = container.clientHeight || 720;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
      syncScreenLabels();
      requestRender();
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    onResize();
    renderer.render(scene, camera);
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerCancel);
      controls.removeEventListener('start', handleControlsStart);
      controls.removeEventListener('change', handleControlsChange);
      controls.dispose();
      xrReticleGeo.dispose();
      xrReticleMat.dispose();
      assets.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (dom.parentNode === container) {
        container.removeChild(dom);
      }
      sceneRefs.current = null;
    };
  }, []);

  // Sync visual overlays, lighting, and 3D measurement geometry whenever React state updates
  useEffect(() => {
    const ctx = sceneRefs.current;
    if (!ctx) return;
    const { scene, camera, controls, renderer, assets, measurementGroup, requestRender } = ctx;

    const liveCamActive =
      cameraPassthrough && !cameraError && (cameraReady || Boolean(photoBackdropUrl));

    // Background transparency for camera passthrough vs studio room
    if (liveCamActive) {
      scene.background = null;
      scene.fog = null;
      renderer.setClearAlpha(0);
      assets.roomGroup.visible = false;
      assets.lidarOverlayGroup.visible = false;
      assets.planeOverlayGroup.visible = false;
      assets.liveCameraPlaneGroup.visible = true;

      if (cameraPlaneMode === 'front') {
        assets.liveCameraPlaneGroup.position.set(0, 0, -cameraPlaneDistance);
        assets.liveCameraPlaneGroup.rotation.set(0, 0, 0);
      } else {
        assets.liveCameraPlaneGroup.position.set(0, -0.35, -cameraPlaneDistance);
        assets.liveCameraPlaneGroup.rotation.set(-Math.PI / 2, 0, 0);
      }

      ctx.cameraTransition.active = false;
      controls.enabled = false;
      camera.position.set(0, 0, 0);
      camera.lookAt(0, 0, -cameraPlaneDistance);
      camera.updateMatrixWorld(true);
      assets.liveCameraPlaneGroup.updateMatrixWorld(true);
      wasLiveCameraRef.current = true;
    } else {
      scene.background = new THREE.Color(0x0f141c);
      scene.fog = new THREE.Fog(0x0f141c, 4.5, 11.0);
      renderer.setClearAlpha(1);
      assets.roomGroup.visible = true;
      assets.liveCameraPlaneGroup.visible = false;
      assets.lidarOverlayGroup.visible = lidarOverlayVisible && trackingQuality === 'lidar_normal';
      assets.planeOverlayGroup.visible = lidarOverlayVisible && trackingQuality === 'plane_normal';
      controls.enabled = true;

      if (wasLiveCameraRef.current) {
        wasLiveCameraRef.current = false;
        camera.position.set(...PRESET_VIEWS.workbench.pos);
        controls.target.set(...PRESET_VIEWS.workbench.target);
        controls.update();
      }
    }

    assets.flashlightLight.intensity = flashlightOn ? 4.5 : 0;
    renderer.toneMappingExposure = trackingQuality === 'low_light' && !flashlightOn ? 0.35 : 1.08;

    // Rebuild 3D measurement markers & lines cleanly
    while (measurementGroup.children.length > 0) {
      const child = measurementGroup.children[0];
      measurementGroup.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }
    ctx.anchorHandles = [];

    const anchorGeo = new THREE.SphereGeometry(0.013, 20, 20);
    const touchColliderGeo = new THREE.SphereGeometry(0.032, 12, 12);
    const touchColliderMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const haloGeo = new THREE.RingGeometry(0.018, 0.025, 24);
    const lineColor =
      mode === 'area' ? 0x38bdf8 : mode === 'angle' ? 0xa78bfa : mode === 'height' ? 0x10b981 : 0xf59e0b;

    const anchorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: lineColor,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.1,
    });
    const snappedMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: lineColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const cylMat = new THREE.MeshStandardMaterial({
      color: lineColor,
      emissive: lineColor,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });

    const addCylinderSegment = (p1: Vec3, p2: Vec3, radius = 0.0035) => {
      _vecA.set(p1.x, p1.y, p1.z);
      _vecB.set(p2.x, p2.y, p2.z);
      const len = _vecA.distanceTo(_vecB);
      if (len < 1e-5) return;
      _dir.subVectors(_vecB, _vecA).normalize();
      _mid.addVectors(_vecA, _vecB).multiplyScalar(0.5);
      _quat.setFromUnitVectors(_up, _dir);
      const cylGeo = new THREE.CylinderGeometry(radius, radius, len, 10);
      const cyl = new THREE.Mesh(cylGeo, cylMat);
      cyl.position.copy(_mid);
      cyl.quaternion.copy(_quat);
      measurementGroup.add(cyl);
    };

    // Anchors + generous invisible touch collider spheres for mobile fine-tuning
    points.forEach((pt) => {
      const sphere = new THREE.Mesh(anchorGeo, pt.snapped ? snappedMat : anchorMat);
      sphere.position.set(pt.position.x, pt.position.y, pt.position.z);
      sphere.userData.anchorId = pt.id;
      measurementGroup.add(sphere);

      const collider = new THREE.Mesh(touchColliderGeo, touchColliderMat);
      collider.position.copy(sphere.position);
      collider.userData.anchorId = pt.id;
      measurementGroup.add(collider);
      ctx.anchorHandles.push(collider);

      const halo = new THREE.Mesh(haloGeo, haloMat);
      if (liveCamActive && cameraPlaneMode === 'front') {
        halo.position.set(pt.position.x, pt.position.y, pt.position.z + 0.002);
      } else {
        halo.position.set(pt.position.x, pt.position.y + 0.002, pt.position.z);
        halo.rotation.x = -Math.PI / 2;
      }
      measurementGroup.add(halo);
    });

    // Lines by mode
    if (mode === 'height' && points.length >= 2) {
      const a = points[0].position;
      const b = points[1].position;
      const verticalTop: Vec3 = { x: a.x, y: b.y, z: a.z };
      addCylinderSegment(a, verticalTop, 0.0045);
      addCylinderSegment(verticalTop, b, 0.0022);
    } else {
      for (let i = 1; i < points.length; i += 1) {
        addCylinderSegment(points[i - 1].position, points[i].position);
      }
      if (mode === 'area' && points.length >= 3) {
        addCylinderSegment(points[points.length - 1].position, points[0].position);
        // Fan triangulation fill for 3D polygon area
        const verts: number[] = [];
        const p0 = points[0].position;
        for (let i = 1; i < points.length - 1; i += 1) {
          const p1 = points[i].position;
          const p2 = points[i + 1].position;
          verts.push(p0.x, p0.y + 0.002, p0.z, p1.x, p1.y + 0.002, p1.z, p2.x, p2.y + 0.002, p2.z);
        }
        const polyGeo = new THREE.BufferGeometry();
        polyGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        polyGeo.computeVertexNormals();
        const polyMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        measurementGroup.add(new THREE.Mesh(polyGeo, polyMat));
      }
    }

    requestRender();
  }, [
    points,
    mode,
    unit,
    trackingQuality,
    calibrationFactor,
    flashlightOn,
    lidarOverlayVisible,
    cameraPassthrough,
    cameraReady,
    cameraError,
    photoBackdropUrl,
    cameraPlaneMode,
    cameraPlaneDistance,
  ]);

  useImperativeHandle(ref, () => ({
    openCamera: () => {
      startCameraFromGesture();
    },
    closeCamera: () => {
      closeCameraInternal();
    },
    setFlashlight: (enabled: boolean) => {
      setFlashlightFromGesture(enabled);
    },
    freezeCameraFrame: () => {
      freezeLiveFrameInternal();
    },
    resumeLiveCamera: () => {
      startCameraFromGesture();
    },
    openPhotoPicker: () => {
      photoInputRef.current?.click();
    },
    startWebXrAr: () => {
      void startWebXrArInternal();
    },
    stopWebXrAr: () => {
      void stopWebXrArInternal();
    },
    placeAtReticle: () => {
      const ctx = sceneRefs.current;
      if (!ctx) return;
      const status = trackingQualityStatus(propsRef.current.trackingQuality);
      if (!status.canPlace) {
        propsRef.current.onBlockedTap(status.hint);
        triggerHaptic([20, 30, 20]);
        return;
      }
      if (xrActiveRef.current) {
        if (!xrLastHitVecRef.current) {
          propsRef.current.onBlockedTap('Point camera at a textured surface until WebXR reticle locks');
          triggerHaptic([20, 30, 20]);
          return;
        }
        propsRef.current.onAddPoint({
          id: `pt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          position: { ...xrLastHitVecRef.current },
          snapped: false,
        });
        triggerHaptic(12);
        return;
      }
      const liveCam =
        propsRef.current.cameraPassthrough &&
        !propsRef.current.cameraError &&
        (propsRef.current.cameraReady || Boolean(propsRef.current.photoBackdropUrl));
      const targets = liveCam ? [ctx.assets.liveCameraPlaneMesh] : ctx.assets.interactables;
      const raycaster = new THREE.Raycaster();
      const offsets = [
        [0, 0],
        [0.002, 0],
        [-0.002, 0],
        [0, 0.002],
        [0, -0.002],
      ];
      const samples: Vec3[] = [];
      for (const [ox, oy] of offsets) {
        raycaster.setFromCamera(new THREE.Vector2(ox, oy), ctx.camera);
        const hits = raycaster.intersectObjects(targets, false);
        if (hits.length > 0) {
          const p = hits[0].point;
          samples.push({ x: p.x, y: p.y, z: p.z });
        }
      }
      if (samples.length === 0) return;
      const smoothed = smoothFrameSamples(samples);
      const snapped =
        propsRef.current.snapEnabled && !liveCam
          ? snapToTargets(smoothed, ctx.assets.snapVertices, ctx.assets.snapEdges, 0.024)
          : { point: smoothed, snapped: false };

      propsRef.current.onAddPoint({
        id: `pt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        position: snapped.point,
        snapped: snapped.snapped,
        snapLabel: snapped.snapLabel,
      });
      triggerHaptic(12);
    },
    captureSnapshot: () => {
      const ctx = sceneRefs.current;
      if (!ctx) return null;
      ctx.renderer.render(ctx.scene, ctx.camera);
      try {
        const videoEl = videoRef.current;
        const imgEl = photoImgRef.current;
        const glCanvas = ctx.renderer.domElement;
        const hasVideo =
          propsRef.current.cameraPassthrough &&
          propsRef.current.cameraReady &&
          !propsRef.current.cameraError &&
          !propsRef.current.photoBackdropUrl &&
          videoEl &&
          videoEl.readyState >= 2;
        const hasPhoto =
          propsRef.current.cameraPassthrough &&
          Boolean(propsRef.current.photoBackdropUrl) &&
          imgEl &&
          imgEl.complete &&
          imgEl.naturalWidth > 0;

        if (hasVideo || hasPhoto) {
          const composite = document.createElement('canvas');
          composite.width = glCanvas.width;
          composite.height = glCanvas.height;
          const c2d = composite.getContext('2d');
          if (c2d) {
            const source = hasPhoto ? imgEl! : videoEl!;
            const sw = hasPhoto ? imgEl!.naturalWidth : videoEl!.videoWidth || composite.width;
            const sh = hasPhoto ? imgEl!.naturalHeight : videoEl!.videoHeight || composite.height;
            const scale = Math.max(composite.width / sw, composite.height / sh);
            const dw = sw * scale;
            const dh = sh * scale;
            c2d.drawImage(source, (composite.width - dw) / 2, (composite.height - dh) / 2, dw, dh);
            c2d.drawImage(glCanvas, 0, 0);
            return composite.toDataURL('image/png');
          }
        }
        return glCanvas.toDataURL('image/png');
      } catch {
        return null;
      }
    },
    focusPreset: (preset: CameraPreset) => {
      const ctx = sceneRefs.current;
      if (!ctx) return;
      const spec = PRESET_VIEWS[preset];
      ctx.cameraTransition.targetPos.set(...spec.pos);
      ctx.cameraTransition.targetLook.set(...spec.target);
      ctx.cameraTransition.active = true;
      ctx.requestRender();
    },
  }));

  const statusInfo = trackingQualityStatus(trackingQuality);
  const showingVideo = cameraPassthrough && cameraReady && !cameraError && !photoBackdropUrl;

  return (
    <div className="absolute inset-0 overflow-hidden bg-slate-950 select-none">
      {/* Hidden native camera / photo capture input for restricted-iframe fallback */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handlePhotoBackdropSelected}
        className="hidden"
      />

      {/* Hidden video sink for standalone hardware torch stream on Android Chrome */}
      <video
        ref={torchVideoRef}
        autoPlay
        playsInline
        muted
        className="w-px h-px opacity-0 pointer-events-none absolute -z-10"
      />

      {/* Live Camera Passthrough Video Backdrop (kept mounted with opacity toggle for WebKit play() support) */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 w-full h-full object-cover z-0 transition-opacity duration-150 ${
          showingVideo ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Photo / Native Camera Snapshot Backdrop when selected */}
      {cameraPassthrough && photoBackdropUrl && (
        <img
          ref={photoImgRef}
          src={photoBackdropUrl}
          alt="Captured camera backdrop"
          className="absolute inset-0 w-full h-full object-cover z-0"
        />
      )}

      {/* Dedicated WebGL Mount Container */}
      <div
        ref={mountRef}
        data-testid="ar-canvas-mount"
        className="absolute inset-0 z-[1] touch-none"
        aria-label="Interactive 3D AR measurement viewport"
      />

      {cameraPassthrough && cameraStarting && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-md bg-slate-950/95 border border-sky-500/40 text-sky-200 text-xs shadow-lg">
          Opening camera...
        </div>
      )}

      {webXrActive && (
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-md bg-slate-950/95 border border-emerald-500/40 text-emerald-300 text-xs shadow-lg">
          {xrSurfaceLocked
            ? 'WebXR Surface Locked — Tap to place 3D metric points'
            : 'Scanning surface — move phone slowly'}
        </div>
      )}

      {/* Floating 3D-to-2D Projected Measurement Labels */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {screenLabels.map(
          (lbl) =>
            lbl.visible && (
              <div
                key={lbl.id}
                style={{
                  transform: `translate3d(${Math.round(lbl.x)}px, ${Math.round(lbl.y)}px, 0) translate(-50%, -125%)`,
                }}
                className="absolute top-0 left-0 px-2.5 py-1 rounded-md bg-slate-950/90 border border-white/20 text-white shadow-lg whitespace-nowrap"
              >
                <div className="font-mono text-xs sm:text-sm font-semibold tabular-nums tracking-tight">
                  {lbl.primaryText}
                </div>
                {lbl.secondaryText && (
                  <div className="font-mono text-[10px] text-slate-300 tabular-nums">{lbl.secondaryText}</div>
                )}
              </div>
            )
        )}
      </div>

      {/* Center AR Reticle */}
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center z-10"
        aria-hidden="true"
      >
        <div className="relative flex items-center justify-center">
          <svg width="52" height="52" viewBox="0 0 52 52" fill="none">
            <circle
              cx="26"
              cy="26"
              r="18"
              stroke={statusInfo.reticleColor}
              strokeWidth="1.75"
              strokeDasharray={statusInfo.canPlace ? 'none' : '4 4'}
              opacity="0.9"
            />
            <circle cx="26" cy="26" r="2.5" fill={statusInfo.reticleColor} />
            <path d="M26 2V10 M26 42V50 M2 26H10 M42 26H50" stroke={statusInfo.reticleColor} strokeWidth="1.5" />
          </svg>
          {hoverSnapLabel && (
            <div className="absolute top-14 px-2 py-0.5 rounded bg-slate-950/90 border border-emerald-400/50 text-emerald-300 text-[11px] font-medium whitespace-nowrap">
              {hoverSnapLabel}
            </div>
          )}
        </div>
      </div>

      {/* Camera permission recovery panel */}
      {cameraPassthrough && cameraError && !photoBackdropUrl && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 w-[min(480px,92vw)] rounded-xl bg-slate-950/95 border border-amber-500/40 text-slate-100 p-4 shadow-2xl space-y-3">
          <div className="text-xs font-semibold text-amber-300">Camera Access Needed</div>
          <p className="text-xs text-slate-300 leading-relaxed">{cameraError}</p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={startCameraFromGesture}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors"
            >
              Retry Camera
            </button>
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-white text-xs font-medium transition-colors"
            >
              Capture / Load Photo
            </button>
            {typeof window !== 'undefined' && window.self !== window.top && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors"
              >
                Open Live Camera Tab
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                closeCameraInternal();
                onRequestCloseCamera?.();
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-slate-300 text-xs font-medium transition-colors"
            >
              Close Camera
            </button>
          </div>
        </div>
      )}

      {/* Hardware torch capability / permission notice */}
      {torchNotice && !cameraError && (
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-20 max-w-[90vw] text-center px-3 py-1.5 rounded-md bg-slate-950/95 border border-amber-500/40 text-amber-200 text-xs shadow-lg">
          {torchNotice}
        </div>
      )}

      {/* Dragging indicator */}
      {isDraggingAnchor && (
        <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-md bg-slate-950/90 border border-amber-400/50 text-amber-200 text-xs font-medium">
          Fine-tuning anchor point across 3D surface
        </div>
      )}
    </div>
  );
});
