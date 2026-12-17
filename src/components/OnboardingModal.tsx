import React from 'react';
import { Crosshair, Move, SlidersHorizontal, ArrowRight } from 'lucide-react';

interface OnboardingModalProps {
  isOpen: boolean;
  onDismiss: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ isOpen, onDismiss }) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden">
        <div className="px-6 pt-6 pb-4 border-b border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
            Quick Start Guide
          </p>
          <h2 id="onboarding-title" className="text-xl font-bold mt-1">
            Precision AR Measurement in Three Steps
          </h2>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              <Crosshair className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">1. Scan &amp; Verify Tracking</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                Wait for the center reticle to turn green (LiDAR mesh) or sky blue (plane tracking). Point placement is safely blocked if lighting or motion tracking degrades.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
              <Move className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">2. Place &amp; Drag Anchor Points</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                Tap directly on any surface—or press Add Point—to lock Point A and Point B with multi-frame smoothing and magnetic edge snapping. Drag any anchor sphere afterward to fine-tune.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-lg bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">3. Calibrate &amp; Export</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                Use the Calibration Wizard against a standard Credit Card (85.6 mm) or A4 Sheet (297 mm), switch units anytime, and save annotated snapshots offline.
              </p>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            All camera &amp; depth frames stay 100% on-device.
          </span>
          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
          >
            Start Measuring
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
