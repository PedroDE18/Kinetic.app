import { useState, useMemo, useEffect } from 'react';
import { Activity, Flame, Heart, Moon, Sparkles, Upload, Watch } from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { TrendChart } from '../common/TrendChart';
import { ChartCard } from '../common/charts/ChartCard';
import { BarChart } from '../common/charts/BarChart';
import { ScatterChart } from '../common/charts/ScatterChart';
import { HeatmapGrid } from '../common/charts/HeatmapGrid';
import { LabBiomarkersSection } from './LabBiomarkersSection';
import {
  buildHabitHeatmap,
  computeMoodSeries,
  filterByDateRange,
  ProgressTimeRange,
} from '../../utils/progressAnalytics';
import { MOOD_QUADRANTS } from '../../utils/moodTaxonomy';
import { getDailyMetricsHistory } from '../../services/appleHealth/healthStorage';
import { DailyAggregatedMetrics } from '../../services/appleHealth/types';
import { VerifiedCorrelationInsight } from '../../types';

const LAYER_LABELS: Record<VerifiedCorrelationInsight['layer'], string> = {
  univariate: 'Spearman (FDR)',
  missingness: 'Missingness Signal',
  multivariate_ridge: 'Multivariate Ridge',
  decision_tree: 'Decision Tree (CV)',
};

interface BiometricsProgressSectionProps {
  onOpenHealthSync?: () => void;
  range?: ProgressTimeRange;
}

export function BiometricsProgressSection({
  onOpenHealthSync,
  range = '3M',
}: BiometricsProgressSectionProps) {
  const { state } = useFitness();
  const {
    weights,
    completedWorkouts,
    cardioSessions,
    sleepRecords,
    habits,
    reflections,
    correlationInsights,
  } = state;

  const [dailyMetrics, setDailyMetrics] = useState<DailyAggregatedMetrics[]>([]);

  useEffect(() => {
    let mounted = true;
    const refresh = () => {
      getDailyMetricsHistory(365)
        .then((data) => {
          if (mounted) {
            setDailyMetrics(data);
          }
        })
        .catch(() => {});
    };
    refresh();
    window.addEventListener('eunoia:health-metrics-updated', refresh);
    return () => {
      mounted = false;
      window.removeEventListener('eunoia:health-metrics-updated', refresh);
    };
  }, [completedWorkouts.length, cardioSessions.length, sleepRecords.length, weights.length]);

  const rhrMetrics = useMemo(() => {
    const valid = dailyMetrics
      .filter((m) => typeof m.restingHeartRateBpm === 'number' && m.restingHeartRateBpm > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    return filterByDateRange(valid, (m) => m.date, range);
  }, [dailyMetrics, range]);

  const hrvMetrics = useMemo(() => {
    const valid = dailyMetrics
      .filter((m) => typeof m.hrvSdnnMs === 'number' && m.hrvSdnnMs > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    return filterByDateRange(valid, (m) => m.date, range);
  }, [dailyMetrics, range]);

  const stepMetrics = useMemo(() => {
    const valid = dailyMetrics
      .filter((m) => typeof m.steps === 'number' && m.steps > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    return filterByDateRange(valid, (m) => m.date, range);
  }, [dailyMetrics, range]);

  const sleepSeries = useMemo(() => {
    const base: Array<{ id: string; date: string; durationMinutes: number }> =
      sleepRecords && sleepRecords.length > 0
        ? [...sleepRecords].sort((a, b) => a.date.localeCompare(b.date))
        : dailyMetrics
            .filter((m) => typeof m.sleepDurationMinutes === 'number' && m.sleepDurationMinutes > 0)
            .map((m) => ({
              id: `m-sleep-${m.date}`,
              date: m.date,
              durationMinutes: m.sleepDurationMinutes!,
            }))
            .sort((a, b) => a.date.localeCompare(b.date));
    return filterByDateRange(base, (s) => s.date, range);
  }, [sleepRecords, dailyMetrics, range]);

  const sleepVsHrvScatter = useMemo(() => {
    const hrvByDate = new Map(hrvMetrics.map((m) => [m.date.slice(0, 10), m.hrvSdnnMs!]));
    return sleepSeries
      .map((s) => {
        const key = s.date.slice(0, 10);
        const hrv = hrvByDate.get(key);
        if (!hrv || !s.durationMinutes) return null;
        return {
          x: Number((s.durationMinutes / 60).toFixed(2)),
          y: hrv,
          date: key,
          label: key,
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);
  }, [sleepSeries, hrvMetrics]);

  const habitHeatmap = useMemo(() => buildHabitHeatmap(habits), [habits]);
  const moodSeries = useMemo(() => computeMoodSeries(reflections, range), [reflections, range]);

  const latestRhr = rhrMetrics[rhrMetrics.length - 1]?.restingHeartRateBpm;
  const recentRhrAvg = useMemo(() => {
    const recent = rhrMetrics.slice(-7);
    if (recent.length === 0) return null;
    return Math.round(recent.reduce((acc, m) => acc + (m.restingHeartRateBpm || 0), 0) / recent.length);
  }, [rhrMetrics]);

  const latestHrv = hrvMetrics[hrvMetrics.length - 1]?.hrvSdnnMs;
  const recentHrvAvg = useMemo(() => {
    const recent = hrvMetrics.slice(-7);
    if (recent.length === 0) return null;
    return Math.round(recent.reduce((acc, m) => acc + (m.hrvSdnnMs || 0), 0) / recent.length);
  }, [hrvMetrics]);

  const recentStepsAvg = useMemo(() => {
    const recent = stepMetrics.slice(-7);
    if (recent.length === 0) return null;
    return Math.round(recent.reduce((acc, m) => acc + (m.steps || 0), 0) / recent.length);
  }, [stepMetrics]);

  const recentSleepAvgMinutes = useMemo(() => {
    const recent = sleepSeries.slice(-7);
    if (recent.length === 0) return null;
    return Math.round(recent.reduce((acc, s) => acc + (s.durationMinutes || 0), 0) / recent.length);
  }, [sleepSeries]);

  const hasAnyBiometrics =
    rhrMetrics.length > 0 || hrvMetrics.length > 0 || stepMetrics.length > 0 || sleepSeries.length > 0;
  const heatmapWeeks = range === '1Y' || range === 'All' ? 20 : range === '6M' ? 16 : 12;

  return (
    <div className="space-y-4">
      {/* Compact sync strip if no wearable metrics */}
      {!hasAnyBiometrics && (
        <section className="p-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex items-center justify-center text-[var(--color-accent)] shrink-0">
              <Watch className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--color-text)]">No wearable metrics in range</div>
              <div className="text-[11px] text-[var(--color-text-subtle)] truncate">
                Sync Apple Health or Garmin for RHR, HRV, Steps &amp; Sleep.
              </div>
            </div>
          </div>
          {onOpenHealthSync && (
            <button
              type="button"
              onClick={onOpenHealthSync}
              className="px-3 py-2 bg-[var(--color-accent)] text-[var(--color-on-accent)] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Sync</span>
            </button>
          )}
        </section>
      )}

      {/* Biometric KPI Strip */}
      {hasAnyBiometrics && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3.5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)]">
            <div className="flex items-center justify-between text-[11px] text-[var(--color-text-subtle)] font-semibold uppercase">
              <span>RHR</span>
              <Heart className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
            </div>
            <div className="text-lg font-black text-[var(--color-text)] tabular-nums mt-1">
              {latestRhr ?? '--'} <span className="text-[11px] font-medium text-[var(--color-text-subtle)]">bpm</span>
            </div>
            {recentRhrAvg && (
              <div className="text-[11px] text-[var(--color-text-subtle)] tabular-nums">7d avg {recentRhrAvg}</div>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)]">
            <div className="flex items-center justify-between text-[11px] text-[var(--color-text-subtle)] font-semibold uppercase">
              <span>HRV</span>
              <Activity className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
            </div>
            <div className="text-lg font-black text-[var(--color-text)] tabular-nums mt-1">
              {latestHrv ?? '--'} <span className="text-[11px] font-medium text-[var(--color-text-subtle)]">ms</span>
            </div>
            {recentHrvAvg && (
              <div className="text-[11px] text-[var(--color-text-subtle)] tabular-nums">7d avg {recentHrvAvg}</div>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)]">
            <div className="flex items-center justify-between text-[11px] text-[var(--color-text-subtle)] font-semibold uppercase">
              <span>Steps</span>
              <Flame className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
            </div>
            <div className="text-lg font-black text-[var(--color-text)] tabular-nums mt-1">
              {recentStepsAvg ? recentStepsAvg.toLocaleString() : '--'}
            </div>
            <div className="text-[11px] text-[var(--color-text-subtle)]">7d avg/day</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)]">
            <div className="flex items-center justify-between text-[11px] text-[var(--color-text-subtle)] font-semibold uppercase">
              <span>Sleep</span>
              <Moon className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
            </div>
            <div className="text-lg font-black text-[var(--color-text)] tabular-nums mt-1">
              {recentSleepAvgMinutes
                ? `${Math.floor(recentSleepAvgMinutes / 60)}h ${recentSleepAvgMinutes % 60}m`
                : '--'}
            </div>
            <div className="text-[11px] text-[var(--color-text-subtle)]">7d avg</div>
          </div>
        </div>
      )}

      {/* TIER 1: Recovery Core */}
      <div className="space-y-3">
        <h3 className="px-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
          Recovery Core
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ChartCard
            title="Sleep Duration vs 8h Goal"
            subtitle="Nightly hours logged or synced"
            legend={[{ label: '8h Target', color: 'var(--color-text-muted)', dashed: true, swatch: 'line' }]}
          >
            {(expanded) => (
              <BarChart
                height={expanded ? 320 : 185}
                expanded={expanded}
                unit="h"
                referenceValue={8}
                referenceLabel="8h goal"
                ariaLabel="Sleep duration versus 8 hour target"
                data={sleepSeries.slice(-28).map((s) => ({
                  label: s.date.slice(5, 10),
                  value: Number((s.durationMinutes / 60).toFixed(2)),
                }))}
                emptyMessage="Log or sync sleep records to inspect consistency."
              />
            )}
          </ChartCard>

          <ChartCard
            title="Sleep × HRV Correlation"
            subtitle="Recovery response by nightly sleep duration"
            legend={[{ label: 'Trend (OLS)', color: 'var(--color-text-muted)', dashed: true, swatch: 'line' }]}
          >
            {(expanded) => (
              <ScatterChart
                height={expanded ? 320 : 185}
                expanded={expanded}
                data={sleepVsHrvScatter}
                xLabel="Sleep (h)"
                yLabel="HRV (ms)"
                xFormatter={(v) => v.toFixed(1)}
                yFormatter={(v) => `${Math.round(v)}`}
                ariaLabel="Sleep duration versus HRV correlation"
                emptyMessage="Need at least 2 days with both Sleep and HRV synced."
              />
            )}
          </ChartCard>

          {rhrMetrics.length >= 2 && (
            <ChartCard title="Resting Heart Rate" subtitle="Lower trend typically indicates improved aerobic recovery">
              {(expanded) => (
                <TrendChart
                  title="RHR Trend"
                  data={rhrMetrics.map((m) => ({
                    xLabel: m.date.slice(5, 10),
                    primaryValue: m.restingHeartRateBpm!,
                    unit: 'bpm',
                  }))}
                  primaryLabel="RHR"
                  height={expanded ? 320 : 165}
                  expanded={expanded}
                />
              )}
            </ChartCard>
          )}

          {hrvMetrics.length >= 2 && (
            <ChartCard title="Heart Rate Variability (SDNN)" subtitle="Autonomic recovery trend">
              {(expanded) => (
                <TrendChart
                  title="HRV Trend"
                  data={hrvMetrics.map((m) => ({
                    xLabel: m.date.slice(5, 10),
                    primaryValue: m.hrvSdnnMs!,
                    unit: 'ms',
                  }))}
                  primaryLabel="HRV"
                  height={expanded ? 320 : 165}
                  expanded={expanded}
                />
              )}
            </ChartCard>
          )}

          {stepMetrics.length >= 2 && (
            <ChartCard title="Daily Steps" subtitle="Active NEAT movement volume">
              {(expanded) => (
                <BarChart
                  height={expanded ? 320 : 175}
                  expanded={expanded}
                  unit="steps"
                  referenceValue={8000}
                  referenceLabel="8k"
                  ariaLabel="Daily steps"
                  data={stepMetrics.slice(-28).map((m) => ({
                    label: m.date.slice(5, 10),
                    value: m.steps!,
                  }))}
                />
              )}
            </ChartCard>
          )}
        </div>
      </div>

      {/* TIER 2: Mind & Habits */}
      <div className="space-y-3">
        <h3 className="px-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
          Mind &amp; Habits
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ChartCard
            title="Habit Consistency"
            subtitle="Daily completed disciplines across active habits"
          >
            {(expanded) => (
              <HeatmapGrid
                values={habitHeatmap}
                weeks={heatmapWeeks}
                expanded={expanded}
                unitLabel="habits"
                ariaLabel="Habit consistency heatmap"
              />
            )}
          </ChartCard>

          <ChartCard
            title="Mood & Equanimity Over Time"
            subtitle="Pleasantness (solid) & Energy (secondary) · 1–5 HowWeFeel scale"
          >
            {(expanded) => (
              <TrendChart
                title="Mood Valence Trend"
                data={moodSeries.map((m) => ({
                  xLabel: m.xLabel,
                  primaryValue: m.score,
                  secondaryValue: m.energy,
                  unit: '/5',
                }))}
                primaryLabel="Pleasantness"
                secondaryLabel="Energy"
                emptyMessage="Complete at least 2 mood check-ins to see trends."
                height={expanded ? 320 : 165}
                expanded={expanded}
              />
            )}
          </ChartCard>

          {moodSeries.length >= 2 && (
            <ChartCard
              title="2D Mood Map (Pleasantness × Energy)"
              subtitle="Color-coded by HowWeFeel quadrant"
            >
              {(expanded) => (
                <ScatterChart
                  height={expanded ? 320 : 185}
                  expanded={expanded}
                  showTrendline={false}
                  data={moodSeries.map((m) => {
                    const q = MOOD_QUADRANTS.find((item) => item.id === m.quadrant);
                    return {
                      x: m.score,
                      y: m.energy,
                      date: m.date,
                      label: `${m.label} (${m.date.slice(5)})`,
                      color: q?.accentHex || 'var(--color-accent)',
                    };
                  })}
                  xLabel="Pleasantness (1–5)"
                  yLabel="Energy (1–5)"
                  xFormatter={(v) => v.toFixed(1)}
                  yFormatter={(v) => v.toFixed(1)}
                  ariaLabel="2D mood meter scatter plot"
                />
              )}
            </ChartCard>
          )}
        </div>
      </div>

      {/* TIER 3: Collapsed Deep-Dives (Discrete Labs & Verified ML Insights) */}
      <div className="space-y-3">
        <h3 className="px-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
          Deep-Dives (Optional)
        </h3>

        <LabBiomarkersSection />

        <details className="group bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl shadow-xs overflow-hidden">
          <summary className="px-4 sm:px-5 py-3.5 cursor-pointer select-none flex items-center justify-between gap-2 list-none">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--color-text)]">
                  Verified Patterns &amp; Missingness Signals
                </div>
                <div className="text-[11px] text-[var(--color-text-subtle)] truncate">
                  {correlationInsights && correlationInsights.length > 0
                    ? `${correlationInsights.length} FDR / CV-validated findings from local ML analysis`
                    : 'Run local 3-layer ML analysis (BH-FDR, Ridge, CART) and import JSON in Settings'}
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

          <div className="px-4 sm:px-5 pb-4 pt-2 border-t border-[var(--color-border)]/70 space-y-2.5">
            {!correlationInsights || correlationInsights.length === 0 ? (
              <div className="p-3.5 rounded-2xl bg-[var(--color-surface-sunken)] border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-subtle)] space-y-1">
                <p className="font-semibold text-[var(--color-text)]">No verified patterns imported yet.</p>
                <p>
                  Run <code className="px-1 py-0.5 rounded bg-[var(--color-surface)]">npx tsx scripts/analyze-correlations.ts</code> on your local export and import the resulting JSON via Settings → Data. Only signals surviving Benjamini-Hochberg FDR (q &lt; 0.10) or time-series CV are shown.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {correlationInsights.map((insight) => (
                  <div
                    key={insight.id}
                    className={`p-3.5 rounded-2xl border space-y-1.5 ${
                      insight.possibleArtifact
                        ? 'bg-[var(--color-warning)]/10 border-[var(--color-warning)]/40'
                        : 'bg-[var(--color-surface-sunken)] border-[var(--color-border)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-accent)]">
                          {LAYER_LABELS[insight.layer]}
                        </span>
                        {insight.transform && (
                          <span className="px-1.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
                            {insight.transform}
                          </span>
                        )}
                        {insight.timeAdjusted && (
                          <span className="px-1.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-subtle)]">
                            time-adj
                          </span>
                        )}
                        {insight.possibleArtifact && (
                          <span className="px-1.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--color-warning)]/20 text-[var(--color-warning)]">
                            Audit flag
                          </span>
                        )}
                        <span className="text-xs font-bold text-[var(--color-text)]">
                          {insight.feature} → {insight.target}
                        </span>
                      </div>
                      <span
                        className={`text-xs font-black tabular-nums ${
                          insight.direction === 'positive'
                            ? 'text-[var(--color-success)]'
                            : 'text-[var(--color-danger)]'
                        }`}
                      >
                        {insight.effectLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
                      {insight.summary}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--color-text-subtle)] tabular-nums">
                      <span>n = {insight.sampleSize}</span>
                      {typeof insight.qValue === 'number' && <span>FDR q = {insight.qValue.toFixed(3)}</span>}
                      {insight.activeWindowStart && insight.activeWindowEnd && (
                        <span>
                          {insight.activeWindowStart}..{insight.activeWindowEnd}
                        </span>
                      )}
                      {insight.collinearityCluster && insight.collinearityCluster.length > 1 && (
                        <span>{insight.collinearityCluster.length} collinear flags grouped</span>
                      )}
                      {typeof insight.cvBalancedAccuracy === 'number' && (
                        <span>
                          CV Acc = {(insight.cvBalancedAccuracy * 100).toFixed(1)}%
                          {typeof insight.baselineAccuracy === 'number'
                            ? ` (base ${(insight.baselineAccuracy * 100).toFixed(1)}%)`
                            : ''}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </details>
      </div>
    </div>
  );
}
