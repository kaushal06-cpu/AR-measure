import React, { useMemo, useState } from 'react';
import {
  Search,
  Trash2,
  Download,
  Printer,
  Volume2,
  Image as ImageIcon,
  ArrowUpDown,
  Ruler,
} from 'lucide-react';
import { formatDistance, type UnitType } from '../domain/measurementMath';
import type { HistorySort, SavedMeasurement } from '../domain/types';
import {
  exportMeasurementImage,
  exportMeasurementsToCSV,
  formatMeasurementPrimaryValue,
  speakMeasurement,
} from '../utils/storageAndExport';

interface HistoryViewProps {
  measurements: SavedMeasurement[];
  unit: UnitType;
  onDelete: (id: string) => void;
  onLoadIntoViewport: (m: SavedMeasurement) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  measurements,
  unit,
  onDelete,
  onLoadIntoViewport,
}) => {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<HistorySort>('newest');
  const [selectedTag, setSelectedTag] = useState<string>('All');

  const tags = useMemo(() => {
    const set = new Set<string>(['All']);
    measurements.forEach((m) => set.add(m.tag));
    return Array.from(set);
  }, [measurements]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = measurements.filter((m) => {
      const tagMatch = selectedTag === 'All' || m.tag === selectedTag;
      const textMatch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.tag.toLowerCase().includes(q) ||
        m.mode.toLowerCase().includes(q);
      return tagMatch && textMatch;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'newest') return b.createdAt.localeCompare(a.createdAt);
      if (sortBy === 'oldest') return a.createdAt.localeCompare(b.createdAt);
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return b.valueMeters - a.valueMeters;
    });
  }, [measurements, query, sortBy, selectedTag]);

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Saved Measurements</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Offline-first local archive with snapshot evidence, voice readout, and CSV or PDF export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => exportMeasurementsToCSV(filtered, unit)}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-40 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Export PDF Report
          </button>
        </div>
      </div>

      {/* Filter & Sort Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 no-print">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, tag, or mode..."
            aria-label="Search saved measurements"
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {tags.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSelectedTag(t)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedTag === t
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as HistorySort)}
              aria-label="Sort measurements"
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="name">Name (A-Z)</option>
              <option value="value_desc">Largest Value</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results List */}
      {filtered.length === 0 ? (
        <div className="py-16 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-800">
          <Ruler className="w-8 h-8 mx-auto text-slate-400 mb-3" />
          <p className="text-sm font-medium">No matching measurements found</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Place points in the AR viewport and save a measurement, or clear your search filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((item) => {
            const primary = formatMeasurementPrimaryValue(
              item.mode,
              item.valueMeters,
              unit,
              item.areaSqMeters
            );
            return (
              <article
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
              >
                <div className="aspect-video bg-slate-950 relative border-b border-slate-200 dark:border-slate-800 flex items-center justify-center">
                  {item.screenshotDataUrl ? (
                    <img
                      src={item.screenshotDataUrl}
                      alt={`${item.name} AR snapshot`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center px-4">
                      <div className="font-mono text-2xl font-semibold text-amber-400 tabular-nums">
                        {primary}
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        {item.points.length} spatial anchors · {item.mode}
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-semibold truncate">{item.name}</h3>
                      <span className="font-mono text-sm font-semibold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                        {primary}
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{item.tag}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{item.mode}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        ±{formatDistance(item.errorPlusMinusMeters, unit)}
                      </span>
                    </div>

                    <div className="mt-1 text-[11px] text-slate-400">
                      {new Date(item.createdAt).toLocaleString()}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 no-print">
                    <button
                      type="button"
                      onClick={() => onLoadIntoViewport(item)}
                      className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                    >
                      Inspect in 3D
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => speakMeasurement(`${item.name}: ${primary}`)}
                        aria-label={`Read aloud ${item.name}`}
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>

                      {item.screenshotDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            exportMeasurementImage(
                              item.screenshotDataUrl!,
                              `${item.name.toLowerCase().replace(/\s+/g, '-')}.png`
                            )
                          }
                          aria-label={`Download image for ${item.name}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ImageIcon className="w-4 h-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        aria-label={`Delete '${item.name}'`}
                        className="p-1.5 rounded-md text-slate-500 hover:text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
