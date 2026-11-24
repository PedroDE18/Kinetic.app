import { useState, useMemo, useEffect } from 'react';
import { Activity, Flame, Heart, Moon, Upload, Watch } from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { TrendChart } from '../common/TrendChart';
import { getDailyMetricsHistory } from '../../services/appleHealth/healthStorage';
import { DailyAggregatedMetrics } from '../../services/appleHealth/types';

interface BiometricsProgressSectionProps {
  onOpenHealthSync?: () => void;
}

export function BiometricsProgressSection({ onOpenHealthSync }: BiometricsProgressSectionProps) {
  const { state } = useFitness();
  const { weights, completedWorkouts, cardioSessions, sleepRecords } = state;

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
    return dailyMetrics
      .filter((m) => typeof m.restingHeartRateBpm === 'number' && m.restingHeartRateBpm > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [dailyMetrics]);

  const hrvMetrics = useMemo(() => {
    return dailyMetrics
      .filter((m) => typeof m.hrvSdnnMs === 'number' && m.hrvSdnnMs > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [dailyMetrics]);

  const stepMetrics = useMemo(() => {
    return dailyMetrics
      .filter((m) => typeof m.steps === 'number' && m.steps > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [dailyMetrics]);

  const sleepSeries = useMemo(() => {
    if (sleepRecords && sleepRecords.length > 0) {
      return [...sleepRecords].sort((a, b) => a.date.localeCompare(b.date));
    }
    return dailyMetrics
      .filter((m) => typeof m.sleepDurationMinutes === 'number' && m.sleepDurationMinutes > 0)
      .map((m) => ({
        id: `m-sleep-${m.date}`,
        date: m.date,
        durationMinutes: m.sleepDurationMinutes!,
        asleepMinutes: m.sleepDurationMinutes!,
        source: 'Apple Health',
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [sleepRecords, dailyMetrics]);

  const latestRhr = rhrMetrics[rhrMetrics.length - 1]?.restingHeartRateBpm;
  const recentRhrAvg = useMemo(() => {
    const recent = rhrMetrics.slice(-7);
    if (recent.length === 0) return null;
    const sum = recent.reduce((acc, m) => acc + (m.restingHeartRateBpm || 0), 0);
    return Math.round(sum / recent.length);
  }, [rhrMetrics]);

  const latestHrv = hrvMetrics[hrvMetrics.length - 1]?.hrvSdnnMs;
  const recentHrvAvg = useMemo(() => {
    const recent = hrvMetrics.slice(-7);
    if (recent.length === 0) return null;
    const sum = recent.reduce((acc, m) => acc + (m.hrvSdnnMs || 0), 0);
    return Math.round(sum / recent.length);
  }, [hrvMetrics]);

  const recentStepsAvg = useMemo(() => {
    const recent = stepMetrics.slice(-7);
    if (recent.length === 0) return null;
    const sum = recent.reduce((acc, m) => acc + (m.steps || 0), 0);
    return Math.round(sum / recent.length);
  }, [stepMetrics]);

  const recentSleepAvgMinutes = useMemo(() => {
    const recent = sleepSeries.slice(-7);
    if (recent.length === 0) return null;
    const sum = recent.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
    return Math.round(sum / recent.length);
  }, [sleepSeries]);

  return (
    <div className="space-y-4">
      {/* Wearable Hero Card */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-5 shadow-xs">
        <div className="flex justify-between items-start mb-3">
          <div>
            <div className="flex items-center gap-1.5 text-[var(--color-accent)] text-[10px] font-bold uppercase tracking-wider">
              <Heart className="w-3.5 h-3.5 text-[var(--color-danger)]" />
              <span>Cardiovascular & Autonomic State</span>
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl font-black text-[var(--color-text)]">
                {recentRhrAvg ? `${recentRhrAvg}` : '--'}
              </span>
              <span className="text-xs font-semibold text-[var(--color-text-muted)]">
                bpm (7d Resting HR)
              </span>
            </div>
          </div>

          {onOpenHealthSync && (
            <button
              onClick={onOpenHealthSync}
              className="px-3 py-1.5 rounded-xl bg-[var(--color-surface-raised)] hover:bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-accent)] transition-all flex items-center gap-1.5 active:scale-95 shadow-xs"
            >
              <Watch className="w-3.5 h-3.5" />
              <span>Sync Data</span>
            </button>
          )}
        </div>

        {/* 4-Stat Metric Summary */}
        <div className="grid grid-cols-2 gap-2 text-xs bg-[var(--color-surface-sunken)] p-3 rounded-2xl border border-[var(--color-border)] mb-3">
          <div>
            <span className="text-[var(--color-text-subtle)] block text-[10px] uppercase font-semibold">
              Resting Heart Rate
            </span>
            <span className="font-bold text-[var(--color-text)]">
              {latestRhr ? `${Math.round(latestRhr)} bpm (latest)` : recentRhrAvg ? `${recentRhrAvg} bpm (avg)` : '--'}
            </span>
          </div>
          <div>
            <span className="text-[var(--color-text-subtle)] block text-[10px] uppercase font-semibold">
              Heart Rate Variability
            </span>
            <span className="font-bold text-[var(--color-text)]">
              {recentHrvAvg ? `${recentHrvAvg} ms (SDNN)` : latestHrv ? `${Math.round(latestHrv)} ms` : '--'}
            </span>
          </div>
          <div>
            <span className="text-[var(--color-text-subtle)] block text-[10px] uppercase font-semibold">
              Daily Step Volume
            </span>
            <span className="font-bold text-[var(--color-text)]">
              {recentStepsAvg ? `${recentStepsAvg.toLocaleString()} steps/day` : '--'}
            </span>
          </div>
          <div>
            <span className="text-[var(--color-text-subtle)] block text-[10px] uppercase font-semibold">
              Sleep Duration
            </span>
            <span className="font-bold text-[var(--color-text)]">
              {recentSleepAvgMinutes ? `${Math.floor(recentSleepAvgMinutes / 60)}h ${recentSleepAvgMinutes % 60}m` : '--'}
            </span>
          </div>
        </div>

        <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
          Autonomic recovery and cardiovascular adaptation derived from Apple Health & wearable sensors.
          Lower resting HR reflects stroke volume efficiency; HRV indicates parasympathetic readiness.
        </p>
      </section>

      {/* 1. Resting Heart Rate Trend Chart */}
      <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Heart className="w-4 h-4 text-[var(--color-accent)]" />
            <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
              Resting Heart Rate (RHR)
            </span>
          </div>
          {recentRhrAvg && (
            <span className="text-xs font-bold text-[var(--color-accent)]">
              {recentRhrAvg} bpm avg
            </span>
          )}
        </div>

        <TrendChart
          title="Resting Heart Rate Progression"
          data={rhrMetrics.slice(-60).map((m) => ({
            xLabel: m.date.slice(5),
            primaryValue: Math.round(m.restingHeartRateBpm!),
            unit: 'bpm',
          }))}
          primaryLabel="Resting HR"
          emptyMessage="Import Apple Health data to view Resting Heart Rate trends..."
          height={150}
        />
      </section>

      {/* 2. Heart Rate Variability (HRV) Trend Chart */}
      <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--color-accent)]" />
            <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
              Heart Rate Variability (HRV)
            </span>
          </div>
          {recentHrvAvg && (
            <span className="text-xs font-bold text-[var(--color-accent)]">
              {recentHrvAvg} ms baseline
            </span>
          )}
        </div>

        <TrendChart
          title="HRV Autonomic Recovery"
          data={hrvMetrics.slice(-60).map((m) => ({
            xLabel: m.date.slice(5),
            primaryValue: Math.round(m.hrvSdnnMs!),
            unit: 'ms',
          }))}
          primaryLabel="HRV (SDNN)"
          emptyMessage="Import Apple Health data to view HRV recovery trends..."
          height={150}
        />
      </section>

      {/* 3. Daily Steps Trend */}
      <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-[var(--color-accent)]" />
            <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
              Daily Step Volume & NEAT
            </span>
          </div>
          {recentStepsAvg && (
            <span className="text-xs font-bold text-[var(--color-accent)]">
              {recentStepsAvg.toLocaleString()} / day
            </span>
          )}
        </div>

        <TrendChart
          title="Daily Step Volume"
          data={stepMetrics.slice(-30).map((m) => ({
            xLabel: m.date.slice(5),
            primaryValue: m.steps!,
            unit: 'steps',
          }))}
          primaryLabel="Steps"
          emptyMessage="Import Apple Health data to view daily step trends..."
          height={150}
        />
      </section>

      {/* 4. Sleep Duration Trend */}
      <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Moon className="w-4 h-4 text-[var(--color-accent)]" />
            <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
              Sleep Duration & Restorative Recovery
            </span>
          </div>
          {recentSleepAvgMinutes && (
            <span className="text-xs font-bold text-[var(--color-accent)]">
              {(recentSleepAvgMinutes / 60).toFixed(1)} hrs / night
            </span>
          )}
        </div>

        <TrendChart
          title="Sleep Duration (Hours)"
          data={sleepSeries.slice(-30).map((s) => ({
            xLabel: s.date.slice(5),
            primaryValue: parseFloat((s.durationMinutes / 60).toFixed(1)),
            unit: 'hrs',
          }))}
          primaryLabel="Sleep"
          emptyMessage="Log sleep or import Apple Health data to view sleep trends..."
          height={150}
        />
      </section>

      {/* Empty / Zero Data Prompt */}
      {rhrMetrics.length === 0 && hrvMetrics.length === 0 && stepMetrics.length === 0 && (
        <div className="p-6 text-center border-2 border-dashed border-[var(--color-border)] rounded-3xl bg-[var(--color-surface)] space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--color-accent-soft)] text-[var(--color-accent)] flex items-center justify-center">
            <Watch className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-[var(--color-text)]">
            Connect Apple Health or Garmin
          </h4>
          <p className="text-xs text-[var(--color-text-muted)] max-w-[280px] mx-auto leading-relaxed">
            Import your historical export.zip or export.xml to populate Resting Heart Rate, HRV, Sleep stages, and Step trends.
          </p>
          {onOpenHealthSync && (
            <button
              onClick={onOpenHealthSync}
              className="py-2.5 px-5 rounded-2xl bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-semibold hover:bg-[var(--color-accent-hover)] transition-all inline-flex items-center gap-1.5 shadow-xs"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Health Data</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
