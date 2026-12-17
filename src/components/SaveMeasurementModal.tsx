import React, { useState } from 'react';
import { X, Save } from 'lucide-react';
import type { MeasurementMode, UnitType } from '../domain/measurementMath';
import { formatMeasurementPrimaryValue } from '../utils/storageAndExport';

interface SaveMeasurementModalProps {
  isOpen: boolean;
  mode: MeasurementMode;
  valueMeters: number;
  areaSqMeters?: number;
  unit: UnitType;
  screenshotDataUrl?: string;
  onClose: () => void;
  onSave: (name: string, tag: string) => void;
}

const TAG_OPTIONS = ['Furniture', 'Room', 'Architecture', 'Calibration', 'Object'];

export const SaveMeasurementModal: React.FC<SaveMeasurementModalProps> = ({
  isOpen,
  mode,
  valueMeters,
  areaSqMeters,
  unit,
  screenshotDataUrl,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [tag, setTag] = useState('Object');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const formatted = formatMeasurementPrimaryValue(mode, valueMeters, unit, areaSqMeters);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a measurement name.');
      return;
    }
    onSave(trimmed, tag);
    setName('');
    setError(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 id="save-modal-title" className="text-lg font-semibold">
            Save Measurement
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close save measurement dialog"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {screenshotDataUrl && (
            <div className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 aspect-video bg-slate-950">
              <img
                src={screenshotDataUrl}
                alt="AR measurement snapshot"
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-2 right-2 px-2.5 py-1 rounded bg-slate-950/90 border border-white/15 font-mono text-xs font-semibold text-white tabular-nums">
                {formatted}
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="measurement-name-input"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Measurement Name
            </label>
            <input
              id="measurement-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g., Dining Table Width"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            {error && <p className="mt-1 text-xs text-rose-500">{error}</p>}
          </div>

          <div>
            <label
              htmlFor="measurement-tag-select"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Category Tag
            </label>
            <select
              id="measurement-tag-select"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              {TAG_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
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
              <Save className="w-4 h-4" />
              Save to History
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
