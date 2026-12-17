import test from 'node:test';
import assert from 'node:assert/strict';
import {
  angleDegrees,
  applyCalibrationScale,
  computeCalibrationResult,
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
} from './measurementMath';

test('euclideanDistance calculates exact 3D Pythagorean distance', () => {
  const a = { x: 0, y: 0, z: 0 };
  const b = { x: 0.3, y: 0.4, z: 0 };
  assert.ok(Math.abs(euclideanDistance(a, b) - 0.5) < 1e-9);

  const c = { x: 1, y: 2, z: 2 };
  assert.ok(Math.abs(euclideanDistance(a, c) - 3) < 1e-9);
});

test('polylineLength and polygonPerimeter sum segments accurately', () => {
  const pts = [
    { x: 0, y: 0, z: 0 },
    { x: 1, y: 0, z: 0 },
    { x: 1, y: 0, z: 1 },
  ];
  assert.ok(Math.abs(polylineLength(pts) - 2.0) < 1e-9);

  const rect = [
    { x: 0, y: 0, z: 0 },
    { x: 2, y: 0, z: 0 },
    { x: 2, y: 0, z: 1.5 },
    { x: 0, y: 0, z: 1.5 },
  ];
  assert.ok(Math.abs(polygonPerimeter(rect, true) - 7.0) < 1e-9);
});

test('polygonArea3D computes area for horizontal floors and vertical walls', () => {
  const floorRect = [
    { x: 0, y: 0, z: 0 },
    { x: 2.5, y: 0, z: 0 },
    { x: 2.5, y: 0, z: 4.0 },
    { x: 0, y: 0, z: 4.0 },
  ];
  assert.ok(Math.abs(polygonArea3D(floorRect) - 10.0) < 1e-9);

  const wallTriangle = [
    { x: 0, y: 0, z: 0 },
    { x: 3, y: 0, z: 0 },
    { x: 0, y: 2, z: 0 },
  ];
  assert.ok(Math.abs(polygonArea3D(wallTriangle) - 3.0) < 1e-9);
});

test('angleDegrees returns accurate angles between 3D points', () => {
  const a = { x: 1, y: 0, z: 0 };
  const v = { x: 0, y: 0, z: 0 };
  const c = { x: 0, y: 1, z: 0 };
  assert.ok(Math.abs(angleDegrees(a, v, c) - 90) < 1e-6);

  const straight = { x: -1, y: 0, z: 0 };
  assert.ok(Math.abs(angleDegrees(a, v, straight) - 180) < 1e-6);
});

test('verticalHeight computes absolute Y-axis delta', () => {
  assert.ok(Math.abs(verticalHeight({ x: 1, y: 0.2, z: 3 }, { x: 4, y: 2.2, z: -1 }) - 2.0) < 1e-9);
});

test('unit conversions format mm, cm, m, in, and ft_in cleanly', () => {
  assert.equal(formatDistance(0.0856, 'mm'), '85.6 mm');
  assert.equal(formatDistance(0.423, 'cm'), '42.3 cm');
  assert.equal(formatDistance(1.25, 'm'), '1.250 m');
  assert.equal(formatDistance(0.254, 'in'), '10.00 in');
  assert.equal(formatDistance(0.3048 * 5 + 0.0254 * 4.5, 'ft_in'), `5' 4.5"`);
  assert.equal(formatArea(2.5, 'm'), '2.500 m²');
});

test('smoothFrameSamples rejects single outlier frame', () => {
  const smoothed = smoothFrameSamples([
    { x: 1.0, y: 0, z: 0 },
    { x: 1.01, y: 0, z: 0 },
    { x: 0.99, y: 0, z: 0 },
    { x: 2.5, y: 0, z: 0 }, // jitter spike
  ]);
  assert.ok(Math.abs(smoothed.x - 1.0) < 1e-6);
});

test('snapToTargets prioritizes vertices over edges within threshold', () => {
  const vertices = [{ id: 'v1', pos: { x: 0.1, y: 0, z: 0 }, label: 'Card Corner' }];
  const edges = [{ id: 'e1', a: { x: 0, y: 0, z: 0 }, b: { x: 1, y: 0, z: 0 }, label: 'Top Edge' }];

  const nearVertex = snapToTargets({ x: 0.11, y: 0, z: 0.005 }, vertices, edges, 0.025);
  assert.equal(nearVertex.snapped, true);
  assert.equal(nearVertex.snapKind, 'vertex');
  assert.equal(nearVertex.point.x, 0.1);

  const nearEdge = snapToTargets({ x: 0.5, y: 0, z: 0.01 }, vertices, edges, 0.025);
  assert.equal(nearEdge.snapped, true);
  assert.equal(nearEdge.snapKind, 'edge');
  assert.ok(Math.abs(nearEdge.point.z) < 1e-9);
});

test('calibration and error estimation compute valid scale factors and blocked states', () => {
  const cal = computeCalibrationResult(0.0873, 0.0856);
  assert.ok(Math.abs(applyCalibrationScale(0.0873, cal.factor) - 0.0856) < 1e-6);
  assert.ok(cal.errorPercent > 1.9 && cal.errorPercent < 2.1);

  const lidarErr = estimateErrorRange(1.0, 'lidar_normal');
  const planeErr = estimateErrorRange(1.0, 'plane_normal');
  assert.ok(lidarErr.plusMinusMeters < planeErr.plusMinusMeters);

  assert.equal(trackingQualityStatus('low_light').canPlace, false);
  assert.equal(trackingQualityStatus('low_light').hint, 'Add more light');
  assert.equal(trackingQualityStatus('lidar_normal').canPlace, true);
});
