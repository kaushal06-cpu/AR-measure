import {
  formatArea,
  formatDistance,
  type MeasurementMode,
  type UnitType,
} from '../domain/measurementMath';
import type { CalibrationState, SavedMeasurement } from '../domain/types';

const STORAGE_MEASUREMENTS_KEY = 'ar_measure_studio_history_v1';
const STORAGE_CALIBRATION_KEY = 'ar_measure_studio_calibration_v1';
const STORAGE_ONBOARDING_KEY = 'ar_measure_studio_onboarded_v1';
const STORAGE_UNIT_KEY = 'ar_measure_studio_unit_v1';
const STORAGE_THEME_KEY = 'ar_measure_studio_theme_v1';

export const DEFAULT_CALIBRATION: CalibrationState = {
  factor: 1.0,
  referenceId: 'credit_card',
  referenceName: 'ISO/IEC 7810 ID-1 Credit Card',
  lastErrorPercent: 0,
  calibratedAt: null,
};

const SEED_MEASUREMENTS: SavedMeasurement[] = [
  {
    id: 'seed-workbench-width',
    name: 'Oak Workbench Span',
    tag: 'Furniture',
    mode: 'distance',
    points: [
      { x: -0.7, y: 0.75, z: -0.35 },
      { x: 0.7, y: 0.75, z: -0.35 },
    ],
    valueMeters: 1.4,
    errorPlusMinusMeters: 0.013,
    trackingQuality: 'lidar_normal',
    calibrationFactor: 1.0,
    createdAt: '2026-12-15T14:22:00.000Z',
  },
  {
    id: 'seed-a4-sheet',
    name: 'A4 Blueprint Area',
    tag: 'Calibration',
    mode: 'area',
    points: [
      { x: 0.1, y: 0.752, z: -0.1 },
      { x: 0.397, y: 0.752, z: -0.1 },
      { x: 0.397, y: 0.752, z: 0.11 },
      { x: 0.1, y: 0.752, z: 0.11 },
    ],
    valueMeters: 1.014,
    areaSqMeters: 0.06237,
    errorPlusMinusMeters: 0.004,
    trackingQuality: 'lidar_normal',
    calibrationFactor: 1.0,
    createdAt: '2026-12-14T09:45:00.000Z',
  },
  {
    id: 'seed-shelf-height',
    name: 'Wall Shelf Elevation',
    tag: 'Architecture',
    mode: 'height',
    points: [
      { x: 0, y: 0, z: -1.42 },
      { x: 0, y: 1.48, z: -1.42 },
    ],
    valueMeters: 1.48,
    errorPlusMinusMeters: 0.014,
    trackingQuality: 'plane_normal',
    calibrationFactor: 1.0,
    createdAt: '2026-12-12T17:10:00.000Z',
  },
];

export function loadSavedMeasurements(): SavedMeasurement[] {
  try {
    const raw = localStorage.getItem(STORAGE_MEASUREMENTS_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_MEASUREMENTS_KEY, JSON.stringify(SEED_MEASUREMENTS));
      return SEED_MEASUREMENTS;
    }
    const parsed = JSON.parse(raw) as SavedMeasurement[];
    return Array.isArray(parsed) ? parsed : SEED_MEASUREMENTS;
  } catch {
    return SEED_MEASUREMENTS;
  }
}

export function persistSavedMeasurements(items: SavedMeasurement[]): void {
  try {
    localStorage.setItem(STORAGE_MEASUREMENTS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota issues safely
  }
}

export function loadCalibration(): CalibrationState {
  try {
    const raw = localStorage.getItem(STORAGE_CALIBRATION_KEY);
    if (!raw) return DEFAULT_CALIBRATION;
    return { ...DEFAULT_CALIBRATION, ...(JSON.parse(raw) as Partial<CalibrationState>) };
  } catch {
    return DEFAULT_CALIBRATION;
  }
}

export function persistCalibration(cal: CalibrationState): void {
  try {
    localStorage.setItem(STORAGE_CALIBRATION_KEY, JSON.stringify(cal));
  } catch {
    // Ignore
  }
}

export function loadPreferredUnit(): UnitType {
  try {
    const raw = localStorage.getItem(STORAGE_UNIT_KEY);
    if (raw === 'mm' || raw === 'cm' || raw === 'm' || raw === 'in' || raw === 'ft_in') {
      return raw;
    }
  } catch {
    // Ignore
  }
  return 'cm';
}

export function persistPreferredUnit(unit: UnitType): void {
  try {
    localStorage.setItem(STORAGE_UNIT_KEY, unit);
  } catch {
    // Ignore
  }
}

export function loadThemeMode(): 'dark' | 'light' {
  try {
    const raw = localStorage.getItem(STORAGE_THEME_KEY);
    return raw === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function persistThemeMode(mode: 'dark' | 'light'): void {
  try {
    localStorage.setItem(STORAGE_THEME_KEY, mode);
  } catch {
    // Ignore
  }
}

export function hasCompletedOnboarding(): boolean {
  try {
    return localStorage.getItem(STORAGE_ONBOARDING_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markOnboardingCompleted(): void {
  try {
    localStorage.setItem(STORAGE_ONBOARDING_KEY, 'true');
  } catch {
    // Ignore
  }
}

export function formatMeasurementPrimaryValue(
  mode: MeasurementMode,
  valueMeters: number,
  unit: UnitType,
  areaSqMeters?: number
): string {
  if (mode === 'angle') {
    return `${valueMeters.toFixed(1)}°`;
  }
  if (mode === 'area' && typeof areaSqMeters === 'number') {
    return formatArea(areaSqMeters, unit);
  }
  return formatDistance(valueMeters, unit);
}

export function exportMeasurementsToCSV(items: SavedMeasurement[], unit: UnitType): void {
  const header = [
    'ID',
    'Name',
    'Tag',
    'Mode',
    'Primary Value',
    'Raw Meters / Degrees',
    'Area (m2)',
    'Estimated Error (+/- m)',
    'Tracking Quality',
    'Calibration Factor',
    'Created At',
  ];

  const rows = items.map((m) => [
    m.id,
    `"${m.name.replace(/"/g, '""')}"`,
    `"${m.tag.replace(/"/g, '""')}"`,
    m.mode,
    `"${formatMeasurementPrimaryValue(m.mode, m.valueMeters, unit, m.areaSqMeters)}"`,
    m.valueMeters.toFixed(4),
    typeof m.areaSqMeters === 'number' ? m.areaSqMeters.toFixed(5) : '',
    m.errorPlusMinusMeters.toFixed(4),
    m.trackingQuality,
    m.calibrationFactor.toFixed(4),
    m.createdAt,
  ]);

  const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), 'ar-measurements.csv');
}

export function exportMeasurementImage(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function speakMeasurement(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.02;
    utterance.pitch = 1.0;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on restricted browsers
  }
}

export function triggerHaptic(pattern: number | number[] = 12): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore
    }
  }
}
