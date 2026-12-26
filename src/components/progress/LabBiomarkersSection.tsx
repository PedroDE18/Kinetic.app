import React, { useEffect, useMemo, useState } from 'react';
import { FlaskConical, Plus, Trash2, X } from 'lucide-react';
import { LabPanel } from '../../types';
import { useFitness } from '../../context/FitnessContext';
import {
  deleteLabPanel,
  getLabPanels,
  saveBodyMeasurementsBatch,
  saveLabPanelsBatch,
} from '../../services/appleHealth/healthStorage';
import { mergeLegacyImportIntoState } from '../../utils/legacyImport';
import {
  BIOMARKER_CATALOG,
  computeDerivedLabRatios,
  getBiomarkerLabel,
} from '../../utils/labMetrics';
import { getLocalDateString } from '../../utils/engine';
import { TrendChart } from '../common/TrendChart';
import { ChartCard } from '../common/charts/ChartCard';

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

export function LabBiomarkersSection() {
  const { state, replaceFitnessState } = useFitness();
  const [panels, setPanels] = useState<LabPanel[]>([]);
  const [selectedMarker, setSelectedMarker] = useState<string>('glucose');
  const [showAddForm, setShowAddForm] = useState(false);
  const [localBundleAvailable, setLocalBundleAvailable] = useState(false);
  const [localImportStatus, setLocalImportStatus] = useState<string | null>(null);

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
        `Loaded ${parsed.labPanels?.length || 0} lab panels, ${counts.weightsAdded} weights, ${counts.cardioAdded} cardio, ${counts.habitsMerged} habits.`
      );
      setTimeout(() => setLocalImportStatus(null), 5000);
    } catch {
      setLocalImportStatus('Could not load local legacy bundle.');
    }
  };

  const [formDate, setFormDate] = useState(() => getLocalDateString());
  const [formSource, setFormSource] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formValues, setFormValues] = useState<Record<string, string>>({});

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

  const availableMarkerKeys = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of panels) {
      for (const [k, v] of Object.entries(p.markers || {})) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          counts.set(k, (counts.get(k) || 0) + 1);
        }
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([k]) => k);
  }, [panels]);

  const activeMarkerKey =
    availableMarkerKeys.includes(selectedMarker)
      ? selectedMarker
      : availableMarkerKeys[0] || 'glucose';

  const markerMeta = getBiomarkerLabel(activeMarkerKey);

  const markerSeries = useMemo(
    () =>
      panels
        .filter((p) => typeof p.markers?.[activeMarkerKey] === 'number')
        .map((p) => ({
          xLabel: p.date.slice(0, 7),
          primaryValue: p.markers[activeMarkerKey],
          unit: markerMeta.unit,
        })),
    [panels, activeMarkerKey, markerMeta.unit]
  );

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
              Lab Biomarkers &amp; Clinical Ratios
            </div>
            <div className="text-[11px] text-[var(--color-text-subtle)] truncate">
              {panels.length > 0
                ? `${panels.length} panel${panels.length === 1 ? '' : 's'} stored locally in IndexedDB · Latest ${latestPanel?.date}`
                : 'Discrete local vault for periodic bloodwork (stored in IndexedDB, never sent to Firestore)'}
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
            {localImportStatus || 'Import legacy panels via Settings → Data or log a new blood panel below.'}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            {localBundleAvailable && (
              <button
                type="button"
                onClick={handleLoadLocalLegacy}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-accent)]/40 text-[var(--color-accent)] text-xs font-bold"
              >
                Carregar Meus Exames Locais (16)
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ChartCard
              title="Biomarker Longitudinal Trend"
              subtitle={`${markerMeta.label}${markerMeta.unit ? ` (${markerMeta.unit})` : ''}`}
              rightBadge={
                availableMarkerKeys.length > 0 ? (
                  <select
                    aria-label="Select lab biomarker"
                    value={activeMarkerKey}
                    onChange={(e) => setSelectedMarker(e.target.value)}
                    className="max-w-[165px] bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl px-2 py-1 text-[11px] font-semibold text-[var(--color-text)]"
                  >
                    {availableMarkerKeys.map((k) => {
                      const info = getBiomarkerLabel(k);
                      return (
                        <option key={k} value={k}>
                          {info.label}
                        </option>
                      );
                    })}
                  </select>
                ) : null
              }
            >
              {(expanded) => (
                <TrendChart
                  title={markerMeta.label}
                  data={markerSeries}
                  primaryLabel={markerMeta.label}
                  emptyMessage="Add at least 2 panels containing this marker to inspect longitudinal trends."
                  height={expanded ? 320 : 170}
                  expanded={expanded}
                />
              )}
            </ChartCard>

            {/* Auto-computed clinical ratios from latest panel */}
            <div className="p-4 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-[var(--color-text)]">
                  Derived Ratios ({latestPanel?.date})
                </h4>
                <span className="text-[11px] text-[var(--color-text-subtle)]">
                  {derivedRatios.length} computed
                </span>
              </div>
              {derivedRatios.length === 0 ? (
                <p className="text-xs text-[var(--color-text-subtle)]">
                  Add lipids, glucose/insulin, creatinine, or CBC counts to compute clinical indices (HOMA-IR, eGFR, NLR, Castelli, TG/HDL).
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2 max-h-[210px] overflow-y-auto pr-1">
                  {derivedRatios.map((r) => (
                    <div
                      key={r.key}
                      className="p-2.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)]/70"
                    >
                      <div className="text-[11px] text-[var(--color-text-subtle)] truncate" title={r.label}>
                        {r.label}
                      </div>
                      <div className="text-sm font-black text-[var(--color-text)] tabular-nums mt-0.5">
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
              )}
            </div>
          </div>
        )}

        {/* Recent panels history list */}
        {panels.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              Stored Panels ({panels.length})
            </div>
            <div className="space-y-1.5 max-h-[180px] overflow-y-auto">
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
                    <span className="text-[11px] text-[var(--color-text-subtle)] ml-2">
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
        )}
      </div>
    </details>
  );
}
