import React, { useEffect, useMemo, useState } from 'react';
import { FlaskConical, Plus, Search, Trash2, X } from 'lucide-react';
import { LabPanel } from '../../types';
import { useFitness } from '../../context/FitnessContext';
import {
  deleteLabPanel,
  getLabPanels,
  saveBodyMeasurementsBatch,
  saveLabPanelsBatch,
} from '../../services/appleHealth/healthStorage';
import {
  BIOMARKER_CATALOG,
  BIOMARKER_CATEGORIES,
  BiomarkerCategory,
  computeDerivedLabRatios,
  getBiomarkerMeta,
} from '../../utils/labMetrics';
import { mergeLegacyImportIntoState } from '../../utils/legacyImport';
import { getLocalDateString } from '../../utils/engine';
import { TrendChart } from '../common/TrendChart';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';

const QUICK_ENTRY_MARKERS = [
  'glucose',
  'hba1c',
  'insulin',
  'totalCholesterol',
  'hdl',
  'ldl',
  'triglycerides',
  'creatinine',
  'urea',
  'ast',
  'alt',
  'tsh',
  'freeT4',
  'vitaminD',
  'vitaminB12',
  'ferritin',
  'hemoglobin',
  'neutrophils',
  'lymphocytes',
  'platelets',
];

function MiniSparkline({ values }: { values: number[] }) {
  if (values.length < 2) {
    return (
      <div className="h-7 flex items-center text-[11px] text-[var(--color-text-subtle)] opacity-60">
        Single reading
      </div>
    );
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1e-6, max - min);
  const w = 120;
  const h = 28;
  const pad = 3;
  const pts = values.map((v, i) => {
    const x = pad + (i / Math.max(1, values.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const last = pts[pts.length - 1].split(',');
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-7 overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke="var(--color-accent)"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts.join(' ')}
      />
      <circle
        cx={last[0]}
        cy={last[1]}
        r="2.4"
        fill="var(--color-accent)"
      />
    </svg>
  );
}

function getRefStatus(
  value: number,
  refLow?: number,
  refHigh?: number
): 'low' | 'high' | 'ok' | 'none' {
  if (typeof refLow === 'number' && value < refLow) return 'low';
  if (typeof refHigh === 'number' && value > refHigh) return 'high';
  if (typeof refLow === 'number' || typeof refHigh === 'number') return 'ok';
  return 'none';
}

function BiomarkerDetailModal({
  markerKey,
  panels,
  onClose,
}: {
  markerKey: string;
  panels: LabPanel[];
  onClose: () => void;
}) {
  useBodyScrollLock(true);
  const meta = getBiomarkerMeta(markerKey);
  const history = useMemo(
    () =>
      panels
        .filter((p) => typeof p.markers?.[markerKey] === 'number' && Number.isFinite(p.markers[markerKey]))
        .map((p) => ({
          date: p.date,
          value: p.markers[markerKey],
          source: p.source,
        })),
    [panels, markerKey]
  );

  const safeTitle = `${meta.label.replace(/[^a-zA-Z0-9\s]/g, ' ')} trend`;
  const refLabel =
    typeof meta.refLow === 'number' && typeof meta.refHigh === 'number'
      ? `${meta.refLow}–${meta.refHigh} ${meta.unit}`
      : typeof meta.refHigh === 'number'
      ? `≤ ${meta.refHigh} ${meta.unit}`
      : typeof meta.refLow === 'number'
      ? `≥ ${meta.refLow} ${meta.unit}`
      : 'No reference range';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`${meta.label} history`}
      onClick={onClose}
    >
      <div
        className="bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-3xl max-w-lg w-full max-h-[88vh] overflow-y-auto p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              {meta.category}
            </div>
            <h4 className="text-lg font-black text-[var(--color-text)]">
              {meta.label}{' '}
              {meta.unit && (
                <span className="text-xs font-semibold text-[var(--color-text-subtle)]">
                  ({meta.unit})
                </span>
              )}
            </h4>
            <p className="text-[11px] text-[var(--color-text-subtle)] mt-0.5">
              Ref: {refLabel} · {history.length} reading{history.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close biomarker detail"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)]">
          <TrendChart
            title={safeTitle}
            data={history.map((h) => ({
              xLabel: h.date.slice(0, 7),
              primaryValue: h.value,
              unit: meta.unit,
            }))}
            primaryLabel={meta.label}
            emptyMessage="Add at least 2 panels containing this marker to render a trend curve."
            height={190}
          />
        </div>

        <div className="divide-y divide-[var(--color-border)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
          {[...history].reverse().map((row) => {
            const st = getRefStatus(row.value, meta.refLow, meta.refHigh);
            return (
              <div
                key={row.date}
                className="px-3 py-2 bg-[var(--color-surface)] flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-semibold text-[var(--color-text)] tabular-nums">
                  {row.date}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[var(--color-text)] tabular-nums">
                    {row.value} {meta.unit}
                  </span>
                  {st !== 'none' && (
                    <span
                      className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${
                        st === 'ok'
                          ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                          : 'bg-[var(--color-warning)]/15 text-[var(--color-warning)]'
                      }`}
                    >
                      {st === 'ok' ? 'OK' : st === 'high' ? 'High' : 'Low'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function LabBiomarkersSection() {
  const { state, replaceFitnessState } = useFitness();
  const [panels, setPanels] = useState<LabPanel[]>([]);
  const [activeCategory, setActiveCategory] = useState<'All' | BiomarkerCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMarkerKey, setSelectedMarkerKey] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [localBundleAvailable, setLocalBundleAvailable] = useState(false);
  const [localImportStatus, setLocalImportStatus] = useState<string | null>(null);

  const [formDate, setFormDate] = useState(() => getLocalDateString());
  const [formSource, setFormSource] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formValues, setFormValues] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    fetch('/api/legacy-import', { method: 'GET' })
      .then((res) => {
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (active && res.ok && ct.includes('application/json')) {
          setLocalBundleAvailable(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const load = () => {
      getLabPanels()
        .then((list) => {
          if (mounted) setPanels(list);
        })
        .catch(() => {});
    };
    load();
    window.addEventListener('eunoia:lab-panels-updated', load);
    return () => {
      mounted = false;
      window.removeEventListener('eunoia:lab-panels-updated', load);
    };
  }, []);

  const handleLoadLocalLegacy = async () => {
    try {
      const res = await fetch('/api/legacy-import');
      if (!res.ok) return;
      const parsed = await res.json();
      if (Array.isArray(parsed.labPanels) && parsed.labPanels.length > 0) {
        await saveLabPanelsBatch(parsed.labPanels);
      }
      if (Array.isArray(parsed.bodyMeasurements) && parsed.bodyMeasurements.length > 0) {
        await saveBodyMeasurementsBatch(parsed.bodyMeasurements);
      }
      const { nextState, counts } = mergeLegacyImportIntoState(state, parsed);
      replaceFitnessState(nextState);
      setLocalImportStatus(
        `Loaded ${parsed.labPanels?.length || 0} lab panels (all markers preserved), ${counts.weightsAdded} weights, ${counts.cardioAdded} cardio, ${counts.habitsMerged} habits.`
      );
      setTimeout(() => setLocalImportStatus(null), 5000);
    } catch {
      setLocalImportStatus('Could not load local legacy bundle.');
    }
  };

  // Build full index of ALL recorded markers (never drops a single marker!)
  const markerSummaries = useMemo(() => {
    const byKey = new Map<
      string,
      Array<{ date: string; value: number }>
    >();

    for (const p of panels) {
      for (const [k, v] of Object.entries(p.markers || {})) {
        if (typeof v !== 'number' || !Number.isFinite(v)) continue;
        const list = byKey.get(k) || [];
        list.push({ date: p.date, value: v });
        byKey.set(k, list);
      }
    }

    return Array.from(byKey.entries()).map(([key, readings]) => {
      readings.sort((a, b) => a.date.localeCompare(b.date));
      const meta = getBiomarkerMeta(key);
      const latest = readings[readings.length - 1];
      const prev = readings.length >= 2 ? readings[readings.length - 2] : undefined;
      const delta = prev ? Number((latest.value - prev.value).toFixed(3)) : null;
      return {
        key,
        meta,
        readings,
        latest,
        delta,
        status: getRefStatus(latest.value, meta.refLow, meta.refHigh),
      };
    });
  }, [panels]);

  const categoriesWithData = useMemo(() => {
    const present = new Set(markerSummaries.map((m) => m.meta.category));
    return BIOMARKER_CATEGORIES.filter((c) => present.has(c));
  }, [markerSummaries]);

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return markerSummaries.filter((m) => {
      if (activeCategory !== 'All' && m.meta.category !== activeCategory) return false;
      if (!q) return true;
      return (
        m.meta.label.toLowerCase().includes(q) ||
        m.meta.category.toLowerCase().includes(q) ||
        m.key.toLowerCase().includes(q)
      );
    });
  }, [markerSummaries, activeCategory, searchQuery]);

  const groupedSummaries = useMemo(() => {
    const groups = new Map<BiomarkerCategory, typeof filteredSummaries>();
    for (const m of filteredSummaries) {
      const list = groups.get(m.meta.category) || [];
      list.push(m);
      groups.set(m.meta.category, list);
    }
    return BIOMARKER_CATEGORIES.filter((c) => groups.has(c)).map((cat) => ({
      category: cat,
      items: groups.get(cat)!,
    }));
  }, [filteredSummaries]);

  const latestPanel = panels[panels.length - 1];
  const derivedRatios = useMemo(() => {
    if (!latestPanel) return [];
    const age = state.profile.age || 30;
    const sex = state.profile.sex === 'female' ? 'female' : 'male';
    return computeDerivedLabRatios(latestPanel, age, sex);
  }, [latestPanel, state.profile.age, state.profile.sex]);

  const handleSavePanel = async (e: React.FormEvent) => {
    e.preventDefault();
    const markers: Record<string, number> = {};
    for (const [k, raw] of Object.entries(formValues)) {
      const normalized = raw.trim().replace(',', '.');
      if (!normalized) continue;
      const num = Number(normalized);
      if (Number.isFinite(num) && num >= 0) {
        markers[k] = num;
      }
    }
    if (Object.keys(markers).length === 0) return;

    const panel: LabPanel = {
      id: `lab-${formDate}-${Date.now()}`,
      date: formDate,
      source: formSource.trim() || 'Manual entry',
      markers,
      notes: formNotes.trim() || undefined,
    };

    await saveLabPanelsBatch([panel]);
    setFormValues({});
    setFormNotes('');
    setFormSource('');
    setShowAddForm(false);
  };

  const handleDelete = async (id: string) => {
    await deleteLabPanel(id);
  };

  return (
    <details className="group bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl shadow-xs overflow-hidden">
      <summary className="px-4 sm:px-5 py-3.5 cursor-pointer select-none flex items-center justify-between gap-2 list-none">
        <div className="flex items-center gap-2 min-w-0">
          <FlaskConical className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--color-text)]">
              Lab Biomarkers &amp; Full Clinical Panels
            </div>
            <div className="text-[11px] text-[var(--color-text-subtle)] truncate">
              {panels.length > 0
                ? `${panels.length} panel${panels.length === 1 ? '' : 's'} · ${markerSummaries.length} unique markers · Latest ${latestPanel?.date}`
                : 'Discrete local vault for periodic bloodwork & urinalysis (all markers preserved in IndexedDB)'}
            </div>
          </div>
        </div>
        <span className="text-[11px] font-semibold text-[var(--color-accent)] shrink-0 group-open:hidden">
          Expand
        </span>
        <span className="text-[11px] font-semibold text-[var(--color-text-subtle)] shrink-0 hidden group-open:inline">
          Collapse
        </span>
      </summary>

      <div className="px-4 sm:px-5 pb-4 pt-1 border-t border-[var(--color-border)]/70 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <p className="text-[11px] text-[var(--color-text-subtle)]">
            {localImportStatus ||
              'All panels stored locally in IndexedDB. Tap any biomarker card for full history & chart.'}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            {localBundleAvailable && (
              <button
                type="button"
                onClick={handleLoadLocalLegacy}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-accent)]/40 text-[var(--color-accent)] text-xs font-bold"
              >
                Carregar Meus Exames Locais
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-bold inline-flex items-center gap-1 shrink-0"
            >
              {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showAddForm ? 'Cancel' : 'Add Panel'}</span>
            </button>
          </div>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleSavePanel}
            className="p-3.5 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1 text-[11px]">
                <span className="font-semibold text-[var(--color-text-muted)]">Collection Date</span>
                <input
                  type="date"
                  required
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full min-h-[36px] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--color-text)]"
                />
              </label>
              <label className="space-y-1 text-[11px]">
                <span className="font-semibold text-[var(--color-text-muted)]">Lab / Source (optional)</span>
                <input
                  type="text"
                  value={formSource}
                  onChange={(e) => setFormSource(e.target.value)}
                  placeholder="e.g. Fleury, Sabin, Annual checkup"
                  className="w-full min-h-[36px] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--color-text)]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {QUICK_ENTRY_MARKERS.map((key) => {
                const def = BIOMARKER_CATALOG.find((b) => b.key === key);
                if (!def) return null;
                return (
                  <label key={key} className="space-y-0.5 text-[11px]">
                    <span className="text-[var(--color-text-subtle)] block truncate">
                      {def.label} ({def.unit})
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={formValues[key] || ''}
                      onChange={(e) =>
                        setFormValues((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      placeholder="--"
                      className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg px-2 py-1 text-xs text-[var(--color-text)] tabular-nums"
                    />
                  </label>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="submit"
                className="min-h-[36px] px-4 py-1.5 rounded-xl bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-bold"
              >
                Save Lab Panel
              </button>
            </div>
          </form>
        )}

        {panels.length > 0 && (
          <>
            {/* Search & Category Filter Bar */}
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--color-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search all ${markerSummaries.length} markers (e.g. ferritina, tsh, vcm, urina)...`}
                  className="w-full min-h-[36px] bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl pl-8 pr-3 py-1.5 text-xs text-[var(--color-text)]"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setActiveCategory('All')}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold shrink-0 border transition-colors ${
                    activeCategory === 'All'
                      ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] border-transparent'
                      : 'bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                  }`}
                >
                  All ({markerSummaries.length})
                </button>
                {categoriesWithData.map((cat) => {
                  const count = markerSummaries.filter((m) => m.meta.category === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold shrink-0 border transition-colors ${
                        activeCategory === cat
                          ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] border-transparent'
                          : 'bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                      }`}
                    >
                      {cat} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Full Categorized Multi-Panel Sparkline Grid */}
            <div className="space-y-4">
              {groupedSummaries.map((group) => (
                <div key={group.category} className="space-y-2">
                  <div className="flex items-center justify-between px-0.5">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                      {group.category}
                    </h4>
                    <span className="text-[11px] text-[var(--color-text-subtle)] tabular-nums">
                      {group.items.length} marker{group.items.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                    {group.items.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setSelectedMarkerKey(item.key)}
                        className="p-2.5 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] hover:border-[var(--color-accent)]/60 text-left space-y-1 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className="text-[11px] font-semibold text-[var(--color-text)] leading-tight line-clamp-1">
                            {item.meta.label}
                          </span>
                          {item.status !== 'none' && (
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 mt-1 ${
                                item.status === 'ok'
                                  ? 'bg-[var(--color-success)]'
                                  : 'bg-[var(--color-warning)]'
                              }`}
                              title={item.status === 'ok' ? 'In range' : item.status}
                            />
                          )}
                        </div>
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="text-sm font-black text-[var(--color-text)] tabular-nums">
                            {item.latest.value}
                            {item.meta.unit && (
                              <span className="text-[11px] font-normal text-[var(--color-text-subtle)] ml-0.5">
                                {item.meta.unit === 'ratio' || item.meta.unit === 'index' ? '' : item.meta.unit}
                              </span>
                            )}
                          </span>
                          {item.delta !== null && item.delta !== 0 && (
                            <span className="text-[11px] text-[var(--color-text-subtle)] tabular-nums">
                              {item.delta > 0 ? '+' : ''}
                              {item.delta}
                            </span>
                          )}
                        </div>
                        <MiniSparkline values={item.readings.map((r) => r.value)} />
                        <div className="flex items-center justify-between text-[11px] text-[var(--color-text-subtle)] tabular-nums">
                          <span>{item.latest.date.slice(0, 7)}</span>
                          <span>n={item.readings.length}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Derived Ratios Summary */}
            {derivedRatios.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[var(--color-text)]">
                    Auto-Computed Clinical Ratios ({latestPanel?.date})
                  </h4>
                  <span className="text-[11px] text-[var(--color-text-subtle)] tabular-nums">
                    {derivedRatios.length} computed
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                  {derivedRatios.map((r) => (
                    <div
                      key={r.key}
                      className="p-2 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)]/70"
                    >
                      <div className="text-[11px] text-[var(--color-text-subtle)] truncate" title={r.label}>
                        {r.label}
                      </div>
                      <div className="text-xs font-black text-[var(--color-text)] tabular-nums mt-0.5">
                        {r.value}{' '}
                        <span className="text-[11px] font-normal text-[var(--color-text-subtle)]">
                          {r.unit !== 'ratio' && r.unit !== 'index' ? r.unit : ''}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--color-text-subtle)] truncate">
                        Ref: {r.reference}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Stored Panels List */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                Stored Panels ({panels.length})
              </div>
              <div className="space-y-1.5 max-h-[160px] overflow-y-auto">
                {[...panels].reverse().map((p) => (
                  <div
                    key={p.id}
                    className="px-3 py-2 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-[var(--color-text)] tabular-nums">{p.date}</span>
                      {p.source && (
                        <span className="text-[11px] text-[var(--color-text-subtle)] ml-2">
                          {p.source}
                        </span>
                      )}
                      <span className="text-[11px] text-[var(--color-text-subtle)] ml-2 tabular-nums">
                        · {Object.keys(p.markers || {}).length} markers
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
                      aria-label={`Delete lab panel ${p.date}`}
                      className="p-1.5 text-[var(--color-text-subtle)] hover:text-[var(--color-danger)] rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {selectedMarkerKey && (
        <BiomarkerDetailModal
          markerKey={selectedMarkerKey}
          panels={panels}
          onClose={() => setSelectedMarkerKey(null)}
        />
      )}
    </details>
  );
}
