import type { MeasurementMode, TrackingQuality, UnitType, Vec3 } from './measurementMath';

export interface AnchorPoint {
  id: string;
  position: Vec3;
  snapped: boolean;
  snapLabel?: string;
}

export interface SavedMeasurement {
  id: string;
  name: string;
  tag: string;
  mode: MeasurementMode;
  points: Vec3[];
  valueMeters: number; // distance, perimeter, height, or angle (degrees when mode === 'angle')
  areaSqMeters?: number;
  errorPlusMinusMeters: number;
  trackingQuality: TrackingQuality;
  calibrationFactor: number;
  screenshotDataUrl?: string;
  createdAt: string;
}

export interface CalibrationState {
  factor: number;
  referenceId: string;
  referenceName: string;
  lastErrorPercent: number;
  calibratedAt: string | null;
}

export type AppTab = 'measure' | 'history' | 'native';
export type HistorySort = 'newest' | 'oldest' | 'name' | 'value_desc';
