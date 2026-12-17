import React, { useState } from 'react';
import { X, Crosshair, RotateCcw, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  computeCalibrationResult,
  KNOWN_CALIBRATION_OBJECTS,
} from '../domain/measurementMath';
import type { CalibrationState } from '../domain/types';

interface CalibrationModalProps {
  isOpen: boolean;
  calibration: CalibrationState;
  currentMeasuredMeters: number | null;
  onClose: () => void;
  onFocusObject: (id: 'credit_card' | 'a4_sheet') => void;
  onApplyCalibration: (next: CalibrationState) => void;
}

export const CalibrationModal: React.FC<CalibrationModalProps> = ({
  isOpen,
  calibration,
  currentMeasuredMeters,
  onClose,
  onFocusObject,
  onApplyCalibration,
}) => {
  const [selectedId, setSelectedId] = useState<string>(calibration.referenceId || 'credit_card');
  const selectedObj =
    KNOWN_CALIBRATION_OBJECTS.find((o) => o.id === selectedId) ?? KNOWN_CALIBRATION_OBJECTS[0];

  const [measuredMmInput, setMeasuredMmInput] = useState<string>(() => {
    if (currentMeasuredMeters && currentMeasuredMeters > 0.005) {
      return (currentMeasuredMeters * 1000).toFixed(1);
    }
    return (selectedObj.knownMeters * 1000).toFixed(1);
  });

  if (!isOpen) return null;

  const measuredMeters = Math.max(0.001, (parseFloat(measuredMmInput) || 0) / 1000);
  const result = computeCalibrationResult(measuredMeters, selectedObj.knownMeters);

  const handleSelectReference = (id: string) => {
    setSelectedId(id);
    const found = KNOWN_CALIBRATION_OBJECTS.find((o) => o.id === id);
    if (found && (!currentMeasuredMeters || currentMeasuredMeters <= 0.005)) {
      setMeasuredMmInput((found.knownMeters * 1000).toFixed(1));
    }
  };

  const handleUseCurrentSpan = () => {
    if (currentMeasuredMeters && currentMeasuredMeters > 0.001) {
      setMeasuredMmInput((currentMeasuredMeters * 1000).toFixed(1));
    }
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    onApplyCalibration({
      factor: result.factor,
      referenceId: selectedObj.id,
      referenceName: selectedObj.name,
      lastErrorPercent: result.errorPercent,
      calibratedAt: new Date().toISOString(),
    });
    onClose();
  };

  const handleReset = () => {
    onApplyCalibration({
      factor: 1.0,
      referenceId: 'credit_card',
      referenceName: KNOWN_CALIBRATION_OBJECTS[0].name,
      lastErrorPercent: 0,
      calibratedAt: null,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="calibration-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 id="calibration-title" className="text-lg font-semibold">
              Scale Calibration &amp; Accuracy Check
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Measure a physical standard to compute linear scale correction
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calibration modal"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleApply} className="p-6 space-y-5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
              Reference Object
            </label>
            <div className="space-y-2">
              {KNOWN_CALIBRATION_OBJECTS.map((obj) => (
                <button
                  key={obj.id}
                  type="button"
                  onClick={() => handleSelectReference(obj.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-left text-sm transition-colors ${
                    selectedId === obj.id
                      ? 'border-amber-500 bg-amber-500/10 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="font-medium">{obj.name}</span>
                  <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {obj.label}
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onFocusObject(selectedId === 'credit_card' ? 'credit_card' : 'a4_sheet');
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Focus camera on reference object in 3D scene
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="cal-measured-mm"
                className="text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Measured Span (mm)
              </label>
              {currentMeasuredMeters && currentMeasuredMeters > 0.001 && (
                <button
                  type="button"
                  onClick={handleUseCurrentSpan}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Use active span ({(currentMeasuredMeters * 1000).toFixed(1)} mm)
                </button>
              )}
            </div>
            <input
              id="cal-measured-mm"
              type="number"
              step="0.1"
              min="1"
              max="5000"
              required
              value={measuredMmInput}
              onChange={(e) => setMeasuredMmInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="grid grid-cols-3 gap-3 p-3.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Error Rate</div>
              <div className="font-mono text-sm font-semibold tabular-nums">
                {result.errorPercent > 0 ? `+${result.errorPercent}%` : `${result.errorPercent}%`}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Offset</div>
              <div className="font-mono text-sm font-semibold tabular-nums">
                {result.signedErrorMm > 0 ? `+${result.signedErrorMm} mm` : `${result.signedErrorMm} mm`}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Scale Factor</div>
              <div className="font-mono text-sm font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                {result.factor.toFixed(4)}x
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs text-slate-700 dark:text-slate-300">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <p>
              <strong>Accuracy Disclaimer:</strong> ARKit/ARCore measurements depend on lighting, surface texture, and depth sensor hardware. Typical accuracy is ±0.5–1.5% with LiDAR and ±1.5–3.0% via plane estimation. Not certified for legal or structural engineering use.
            </p>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to 1.0000x
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                Apply Calibration
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
