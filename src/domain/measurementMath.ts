/**
 * Pure, framework-agnostic 3D spatial measurement math.
 * Isolated from Three.js / ARKit / ARCore so it can be unit-tested deterministically.
 * All coordinates are right-handed world-space meters (1.0 unit = 1.0 meter).
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type UnitType = 'mm' | 'cm' | 'm' | 'in' | 'ft_in';

export type MeasurementMode = 'distance' | 'path' | 'area' | 'angle' | 'height';

export type TrackingQuality =
  | 'lidar_normal'
  | 'plane_normal'
  | 'limited_motion'
  | 'low_light'
  | 'no_texture';

export interface SnapEdge {
  id: string;
  a: Vec3;
  b: Vec3;
  label?: string;
}

export interface SnapVertex {
  id: string;
  pos: Vec3;
  label?: string;
}

export interface SnapResult {
  point: Vec3;
  snapped: boolean;
  snapKind?: 'vertex' | 'edge';
  snapLabel?: string;
}

export interface ErrorEstimate {
  plusMinusMeters: number;
  errorPercent: number;
  confidenceLabel: string;
}

export interface CalibrationResult {
  factor: number;
  errorPercent: number;
  signedErrorMm: number;
}

export interface TrackingStatusInfo {
  canPlace: boolean;
  label: string;
  hint: string;
  reticleColor: string;
  badgeTone: 'emerald' | 'sky' | 'amber' | 'rose';
}

export const KNOWN_CALIBRATION_OBJECTS = [
  { id: 'credit_card', name: 'ISO/IEC 7810 ID-1 Credit Card', knownMeters: 0.0856, label: '85.6 mm' },
  { id: 'a4_long', name: 'ISO 216 A4 Paper (Long Edge)', knownMeters: 0.297, label: '297.0 mm' },
  { id: 'a4_short', name: 'ISO 216 A4 Paper (Short Edge)', knownMeters: 0.21, label: '210.0 mm' },
] as const;

/**
 * Euclidean distance between two 3D world-space points in meters.
 * d = sqrt((bx - ax)^2 + (by - ay)^2 + (bz - az)^2)
 */
export function euclideanDistance(a: Vec3, b: Vec3): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Applies a calibrated linear scale correction factor (default 1.0).
 */
export function applyCalibrationScale(meters: number, calibrationFactor: number): number {
  if (!Number.isFinite(calibrationFactor) || calibrationFactor <= 0) {
    return meters;
  }
  return meters * calibrationFactor;
}

/**
 * Total length of an open multi-point polyline in meters.
 */
export function polylineLength(points: Vec3[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += euclideanDistance(points[i - 1], points[i]);
  }
  return total;
}

/**
 * Perimeter of a polygon (includes closing edge from last point back to first when closed=true).
 */
export function polygonPerimeter(points: Vec3[], closed = true): number {
  if (points.length < 2) return 0;
  let total = polylineLength(points);
  if (closed && points.length >= 3) {
    total += euclideanDistance(points[points.length - 1], points[0]);
  }
  return total;
}

/**
 * Computes exact surface area in m^2 of an arbitrary 3D polygon (floors, walls, sloped planes)
 * using Newell's method to determine the best-fit plane normal, then summing projected
 * 3D cross-product areas along that unit normal: Area = 0.5 * |n_hat · sum(p_i × p_{i+1})|.
 */
export function polygonArea3D(points: Vec3[]): number {
  if (points.length < 3) return 0;

  let nx = 0;
  let ny = 0;
  let nz = 0;

  for (let i = 0; i < points.length; i += 1) {
    const curr = points[i];
    const next = points[(i + 1) % points.length];
    nx += (curr.y - next.y) * (curr.z + next.z);
    ny += (curr.z - next.z) * (curr.x + next.x);
    nz += (curr.x - next.x) * (curr.y + next.y);
  }

  // Magnitude of Newell vector equals twice the projected polygon area on its dominant plane.
  return 0.5 * Math.sqrt(nx * nx + ny * ny + nz * nz);
}

/**
 * Interior angle at vertex B formed by rays BA and BC, in degrees [0, 180].
 */
export function angleDegrees(a: Vec3, vertex: Vec3, c: Vec3): number {
  const bax = a.x - vertex.x;
  const bay = a.y - vertex.y;
  const baz = a.z - vertex.z;

  const bcx = c.x - vertex.x;
  const bcy = c.y - vertex.y;
  const bcz = c.z - vertex.z;

  const magBA = Math.sqrt(bax * bax + bay * bay + baz * baz);
  const magBC = Math.sqrt(bcx * bcx + bcy * bcy + bcz * bcz);

  if (magBA < 1e-7 || magBC < 1e-7) return 0;

  const dot = bax * bcx + bay * bcy + baz * bcz;
  const cosTheta = Math.max(-1, Math.min(1, dot / (magBA * magBC)));
  return (Math.acos(cosTheta) * 180) / Math.PI;
}

/**
 * Vertical elevation difference (|y2 - y1|) in meters for Vertical Height Mode.
 */
export function verticalHeight(a: Vec3, b: Vec3): number {
  return Math.abs(b.y - a.y);
}

/**
 * Averages multiple consecutive AR hit-test samples with outlier rejection (trimmed mean)
 * to stabilize jitter before locking an anchor point.
 */
export function smoothFrameSamples(samples: Vec3[]): Vec3 {
  if (samples.length === 0) {
    return { x: 0, y: 0, z: 0 };
  }
  if (samples.length <= 2) {
    const sum = samples.reduce(
      (acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y, z: acc.z + p.z }),
      { x: 0, y: 0, z: 0 }
    );
    return {
      x: sum.x / samples.length,
      y: sum.y / samples.length,
      z: sum.z / samples.length,
    };
  }

  // Compute centroid first, then drop the single furthest outlier when >= 4 samples
  const centroid = samples.reduce(
    (acc, p) => ({ x: acc.x + p.x / samples.length, y: acc.y + p.y / samples.length, z: acc.z + p.z / samples.length }),
    { x: 0, y: 0, z: 0 }
  );

  let filtered = samples;
  if (samples.length >= 4) {
    let maxIdx = 0;
    let maxDist = -1;
    for (let i = 0; i < samples.length; i += 1) {
      const d = euclideanDistance(samples[i], centroid);
      if (d > maxDist) {
        maxDist = d;
        maxIdx = i;
      }
    }
    filtered = samples.filter((_, i) => i !== maxIdx);
  }

  const count = filtered.length;
  const sum = filtered.reduce(
    (acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y, z: acc.z + p.z }),
    { x: 0, y: 0, z: 0 }
  );

  return {
    x: sum.x / count,
    y: sum.y / count,
    z: sum.z / count,
  };
}

/**
 * Closest point on 3D line segment AB to point P.
 */
export function closestPointOnSegment(p: Vec3, a: Vec3, b: Vec3): Vec3 {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-9) return { ...a };

  const apx = p.x - a.x;
  const apy = p.y - a.y;
  const apz = p.z - a.z;
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / lenSq));

  return {
    x: a.x + t * abx,
    y: a.y + t * aby,
    z: a.z + t * abz,
  };
}

/**
 * Magnetic vertex and edge snapping for object corners and edges.
 * Prioritizes vertices within thresholdMeters, then falls back to nearest edge segment.
 */
export function snapToTargets(
  point: Vec3,
  vertices: SnapVertex[],
  edges: SnapEdge[],
  thresholdMeters = 0.025
): SnapResult {
  let bestVertex: SnapVertex | null = null;
  let bestVertexDist = thresholdMeters;

  for (const v of vertices) {
    const d = euclideanDistance(point, v.pos);
    if (d <= bestVertexDist) {
      bestVertexDist = d;
      bestVertex = v;
    }
  }

  if (bestVertex) {
    return {
      point: { ...bestVertex.pos },
      snapped: true,
      snapKind: 'vertex',
      snapLabel: bestVertex.label ?? 'Corner Vertex',
    };
  }

  let bestEdgePoint: Vec3 | null = null;
  let bestEdgeLabel: string | undefined;
  let bestEdgeDist = thresholdMeters;

  for (const edge of edges) {
    const candidate = closestPointOnSegment(point, edge.a, edge.b);
    const d = euclideanDistance(point, candidate);
    if (d <= bestEdgeDist) {
      bestEdgeDist = d;
      bestEdgePoint = candidate;
      bestEdgeLabel = edge.label;
    }
  }

  if (bestEdgePoint) {
    return {
      point: bestEdgePoint,
      snapped: true,
      snapKind: 'edge',
      snapLabel: bestEdgeLabel ?? 'Surface Edge',
    };
  }

  return {
    point: { ...point },
    snapped: false,
  };
}

/**
 * Estimates real-world measurement uncertainty based on raycast source (LiDAR vs plane),
 * tracking quality, and measured span.
 */
export function estimateErrorRange(
  distanceMeters: number,
  quality: TrackingQuality
): ErrorEstimate {
  const baseFloor = quality === 'lidar_normal' ? 0.002 : 0.005;
  const pct =
    quality === 'lidar_normal'
      ? 0.008
      : quality === 'plane_normal'
      ? 0.018
      : 0.045;

  const plusMinusMeters = baseFloor + distanceMeters * pct;
  const errorPercent =
    distanceMeters > 0.001
      ? Math.round((plusMinusMeters / distanceMeters) * 1000) / 10
      : pct * 100;

  const confidenceLabel =
    quality === 'lidar_normal'
      ? 'High (LiDAR Mesh)'
      : quality === 'plane_normal'
      ? 'Standard (Plane Raycast)'
      : 'Low (Stabilize Camera)';

  return {
    plusMinusMeters,
    errorPercent,
    confidenceLabel,
  };
}

/**
 * Computes calibration scale factor and error percentage from a known reference object.
 */
export function computeCalibrationResult(
  measuredMeters: number,
  knownMeters: number
): CalibrationResult {
  if (measuredMeters <= 1e-6 || knownMeters <= 1e-6) {
    return { factor: 1, errorPercent: 0, signedErrorMm: 0 };
  }
  const factor = knownMeters / measuredMeters;
  const errorPercent = ((measuredMeters - knownMeters) / knownMeters) * 100;
  const signedErrorMm = (measuredMeters - knownMeters) * 1000;
  return {
    factor,
    errorPercent: Math.round(errorPercent * 100) / 100,
    signedErrorMm: Math.round(signedErrorMm * 100) / 100,
  };
}

/**
 * Formats a length in meters to the selected display unit.
 */
export function formatDistance(meters: number, unit: UnitType): string {
  const safe = Math.max(0, meters);
  switch (unit) {
    case 'mm':
      return `${(safe * 1000).toFixed(1)} mm`;
    case 'cm':
      return `${(safe * 100).toFixed(1)} cm`;
    case 'm':
      return `${safe.toFixed(3)} m`;
    case 'in': {
      const inches = safe / 0.0254;
      return `${inches.toFixed(2)} in`;
    }
    case 'ft_in': {
      const totalInches = safe / 0.0254;
      let feet = Math.floor(totalInches / 12);
      let remInches = totalInches - feet * 12;
      if (remInches >= 11.95) {
        feet += 1;
        remInches = 0;
      }
      return `${feet}' ${remInches.toFixed(1)}"`;
    }
  }
}

/**
 * Formats a 3D polygon area in square meters to the corresponding unit squared.
 */
export function formatArea(sqMeters: number, unit: UnitType): string {
  const safe = Math.max(0, sqMeters);
  switch (unit) {
    case 'mm':
      return `${(safe * 1_000_000).toFixed(0)} mm²`;
    case 'cm':
      return `${(safe * 10_000).toFixed(1)} cm²`;
    case 'm':
      return `${safe.toFixed(3)} m²`;
    case 'in':
      return `${(safe / (0.0254 * 0.0254)).toFixed(1)} in²`;
    case 'ft_in':
      return `${(safe / (0.3048 * 0.3048)).toFixed(2)} ft²`;
  }
}

/**
 * Tracking quality status metadata, reticle color, and actionable user hint.
 */
export function trackingQualityStatus(quality: TrackingQuality): TrackingStatusInfo {
  switch (quality) {
    case 'lidar_normal':
      return {
        canPlace: true,
        label: 'LiDAR Mesh Ready',
        hint: 'Tap any surface to anchor a point',
        reticleColor: '#10b981',
        badgeTone: 'emerald',
      };
    case 'plane_normal':
      return {
        canPlace: true,
        label: 'Plane Tracking Ready',
        hint: 'Tap detected plane to place point',
        reticleColor: '#38bdf8',
        badgeTone: 'sky',
      };
    case 'limited_motion':
      return {
        canPlace: false,
        label: 'Limited Tracking',
        hint: 'Move slowly',
        reticleColor: '#f59e0b',
        badgeTone: 'amber',
      };
    case 'low_light':
      return {
        canPlace: false,
        label: 'Insufficient Light',
        hint: 'Add more light',
        reticleColor: '#ef4444',
        badgeTone: 'rose',
      };
    case 'no_texture':
      return {
        canPlace: false,
        label: 'Featureless Surface',
        hint: 'Point at a textured surface',
        reticleColor: '#f59e0b',
        badgeTone: 'amber',
      };
  }
}
