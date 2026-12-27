import { useState, useMemo } from 'react';
import { useFitness } from '../../context/FitnessContext';
import { calculateCardioStats, formatDistance, formatPace, formatSpeed, isSubstantiveCardio } from '../../utils/engine';
import {
  computeWeeklyCardioVolume,
  filterByDateRange,
  ProgressTimeRange,
} from '../../utils/progressAnalytics';
import { TrendChart } from '../common/TrendChart';
import { ChartCard } from '../common/charts/ChartCard';
import { BarChart } from '../common/charts/BarChart';
import { ScatterChart } from '../common/charts/ScatterChart';
import { CardioPhysiologyPanel } from './CardioPhysiologyPanel';

interface CardioProgressSectionProps {
  range?: ProgressTimeRange;
}

export function CardioProgressSection({ range = '3M' }: CardioProgressSectionProps) {
  const { state } = useFitness();
  const { cardioSessions, profile } = state;
  const [selectedCardioModality, setSelectedCardioModality] = useState<string>('all');
  const [volumeMetric, setVolumeMetric] = useState<'distance' | 'minutes'>('distance');
  const [hideZeroImports, setHideZeroImports] = useState<boolean>(true);

  const isImperial = profile.unitSystem === 'imperial';

  const filteredCardioSessions = useMemo(() => {
    const unlinked = cardioSessions.filter((s) => !s.linkedSessionId);
    const clean = hideZeroImports ? unlinked.filter(isSubstantiveCardio) : unlinked;
    const byModality =
      selectedCardioModality === 'all'
        ? clean
        : clean.filter(
            (s) =>
              (s.activity || s.type) === selectedCardioModality ||
              (selectedCardioModality === 'cycling' && (s.activity || s.type) === 'stationary_bike')
          );
    return filterByDateRange(byModality, (s) => s.date, range);
  }, [cardioSessions, selectedCardioModality, range, hideZeroImports]);

  const cardioStats = useMemo(
    () => calculateCardioStats(filteredCardioSessions, profile.unitSystem),
    [filteredCardioSessions, profile.unitSystem]
  );

  const cardioDistanceTrend = useMemo(() => {
    const withDist = hideZeroImports
      ? filteredCardioSessions.filter((s) => (s.distanceKm || 0) > 0)
      : filteredCardioSessions;
    if (withDist.length < 2) return [];
    return [...withDist]
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .map((s) => ({
        xLabel: s.date.slice(5, 10),
        primaryValue: parseFloat((isImperial ? (s.distanceKm || 0) * 0.621371 : s.distanceKm || 0).toFixed(2)),
        unit: isImperial ? 'mi' : 'km',
      }));
  }, [filteredCardioSessions, isImperial, hideZeroImports]);

  const cardioSpeedTrend = useMemo(() => {
    if (filteredCardioSessions.length < 2) return [];
    return [...filteredCardioSessions]
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .filter((s) => (s.distanceKm || 0) > 0 && s.durationMinutes > 0)
      .map((s) => {
        const speedKmh = ((s.distanceKm || 0) / s.durationMinutes) * 60;
        const speed = isImperial ? speedKmh * 0.621371 : speedKmh;
        return {
          xLabel: s.date.slice(5, 10),
          primaryValue: parseFloat(speed.toFixed(1)),
          unit: isImperial ? 'mph' : 'km/h',
        };
      });
  }, [filteredCardioSessions, isImperial]);

  const weeklyVolume = useMemo(
    () => computeWeeklyCardioVolume(filteredCardioSessions, range, undefined, hideZeroImports),
    [filteredCardioSessions, range, hideZeroImports]
  );

  const efficiencyScatter = useMemo(() => {
    return filteredCardioSessions
      .filter((s) => (s.distanceKm || 0) > 0 && s.durationMinutes > 0 && (s.avgHeartRateBpm || 0) > 0)
      .map((s) => {
        const speedKmh = ((s.distanceKm || 0) / s.durationMinutes) * 60;
        return {
          x: Number((isImperial ? speedKmh * 0.621371 : speedKmh).toFixed(2)),
          y: s.avgHeartRateBpm!,
          date: s.date.slice(0, 10),
          label: `${s.activity || s.type || 'Cardio'} · ${s.date.slice(5, 10)}`,
        };
      });
  }, [filteredCardioSessions, isImperial]);

  const bestPace = cardioStats.bestPaceSecPerKm ?? 0;
  const bestSpeedDisplay =
    bestPace > 0
      ? selectedCardioModality === 'cycling'
        ? formatSpeed(bestPace, profile.unitSystem)
        : formatPace(bestPace, profile.unitSystem)
      : '--';

  return (
    <div className="space-y-4">
      {/* Modality filter rail + Low-pass 0-import filter */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar flex-1 min-w-0">
          {[
            { id: 'all', label: 'All Activities' },
            { id: 'running', label: 'Running' },
            { id: 'cycling', label: 'Cycling' },
            { id: 'walking', label: 'Walking' },
            { id: 'swimming', label: 'Swimming' },
            { id: 'rowing', label: 'Rowing' },
          ].map((mod) => (
            <button
              key={mod.id}
              type="button"
              onClick={() => setSelectedCardioModality(mod.id)}
              className={`min-h-[34px] px-3.5 py-1 rounded-xl text-xs font-semibold capitalize whitespace-nowrap transition-all border shrink-0 ${
                selectedCardioModality === mod.id
                  ? 'bg-[var(--color-accent)] border-[var(--color-accent)] text-[var(--color-on-accent)] shadow-xs'
                  : 'bg-[var(--color-surface-sunken)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              {mod.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setHideZeroImports((v) => !v)}
          aria-pressed={hideZeroImports}
          className={`min-h-[34px] px-3 py-1 rounded-xl text-[11px] font-semibold border transition-colors shrink-0 ${
            hideZeroImports
              ? 'bg-[var(--color-surface-raised)] border-[var(--color-accent)]/40 text-[var(--color-text)]'
              : 'bg-[var(--color-surface-sunken)] border-[var(--color-border)] text-[var(--color-text-subtle)]'
          }`}
        >
          {hideZeroImports ? 'Filter: >0 only' : 'Showing 0s'}
        </button>
      </div>

      {/* PR Summary Strip */}
      <section className="p-4 sm:p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
            {selectedCardioModality === 'all'
              ? 'Cardio Performance PRs'
              : `${selectedCardioModality} Personal Bests`}
          </span>
          <span className="text-xs font-bold text-[var(--color-accent)] tabular-nums">
            {cardioStats.totalSessions} sessions ({range})
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="bg-[var(--color-surface-sunken)] p-3 rounded-2xl border border-[var(--color-border)] text-center">
            <span className="text-[11px] text-[var(--color-text-subtle)] uppercase font-semibold block mb-1">
              Longest Dist
            </span>
            <span className="text-sm font-black text-[var(--color-text)] tabular-nums block">
              {cardioStats.longestDistanceKm > 0
                ? formatDistance(cardioStats.longestDistanceKm, profile.unitSystem)
                : '--'}
            </span>
          </div>

          <div className="bg-[var(--color-surface-sunken)] p-3 rounded-2xl border border-[var(--color-border)] text-center">
            <span className="text-[11px] text-[var(--color-text-subtle)] uppercase font-semibold block mb-1">
              {selectedCardioModality === 'cycling' ? 'Best Speed' : 'Best Pace'}
            </span>
            <span className="text-sm font-black text-[var(--color-text)] tabular-nums block">
              {bestSpeedDisplay}
            </span>
          </div>

          <div className="bg-[var(--color-surface-sunken)] p-3 rounded-2xl border border-[var(--color-border)] text-center">
            <span className="text-[11px] text-[var(--color-text-subtle)] uppercase font-semibold block mb-1">
              Total Dist
            </span>
            <span className="text-sm font-black text-[var(--color-text)] tabular-nums block">
              {cardioStats.totalDistanceKm > 0
                ? formatDistance(cardioStats.totalDistanceKm, profile.unitSystem)
                : '--'}
            </span>
          </div>
        </div>
      </section>

      {/* Physiology: Pace by Zone, LT1/LT2 estimates, Aerobic Decoupling & HR Recovery */}
      <CardioPhysiologyPanel
        sessions={filteredCardioSessions}
        modality={selectedCardioModality}
        isImperial={isImperial}
      />

      {/* Responsive 2-column scientific chart grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ChartCard
          title="Weekly Cardio Volume"
          subtitle="Aggregated by ISO week (Mon–Sun)"
          rightBadge={
            <div className="flex bg-[var(--color-surface-sunken)] rounded-lg p-0.5 border border-[var(--color-border)] text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setVolumeMetric('distance')}
                className={`px-2 py-0.5 rounded-md ${
                  volumeMetric === 'distance' ? 'bg-[var(--color-surface-raised)] text-[var(--color-accent)]' : 'text-[var(--color-text-subtle)]'
                }`}
              >
                {isImperial ? 'mi' : 'km'}
              </button>
              <button
                type="button"
                onClick={() => setVolumeMetric('minutes')}
                className={`px-2 py-0.5 rounded-md ${
                  volumeMetric === 'minutes' ? 'bg-[var(--color-surface-raised)] text-[var(--color-accent)]' : 'text-[var(--color-text-subtle)]'
                }`}
              >
                min
              </button>
            </div>
          }
        >
          {(expanded) => (
            <BarChart
              height={expanded ? 320 : 185}
              expanded={expanded}
              ariaLabel="Weekly cardio volume"
              unit={volumeMetric === 'distance' ? (isImperial ? 'mi' : 'km') : 'min'}
              data={weeklyVolume.map((w) => ({
                label: w.label,
                value:
                  volumeMetric === 'distance'
                    ? Number((isImperial ? w.distanceKm * 0.621371 : w.distanceKm).toFixed(1))
                    : w.minutes,
                subLabel: `${w.sessions} sess.`,
              }))}
              emptyMessage="Log cardio sessions to visualize weekly volume."
            />
          )}
        </ChartCard>

        <ChartCard
          title="Aerobic Efficiency"
          subtitle={`Speed (${isImperial ? 'mph' : 'km/h'}) vs Average HR (bpm)`}
          legend={[{ label: 'Trend (OLS)', color: 'var(--color-text-muted)', dashed: true, swatch: 'line' }]}
        >
          {(expanded) => (
            <ScatterChart
              height={expanded ? 320 : 185}
              expanded={expanded}
              data={efficiencyScatter}
              xLabel={isImperial ? 'mph' : 'km/h'}
              yLabel="bpm"
              xFormatter={(v) => v.toFixed(1)}
              yFormatter={(v) => `${Math.round(v)}`}
              ariaLabel="Cardio speed versus average heart rate"
              emptyMessage="Log at least 2 sessions with distance, duration, and Avg HR."
            />
          )}
        </ChartCard>

        <ChartCard
          title="Distance Per Session"
          subtitle={`Trend across ${filteredCardioSessions.length} sessions`}
        >
          {(expanded) => (
            <TrendChart
              title="Cardio Distance Curve"
              data={cardioDistanceTrend}
              primaryLabel="Distance"
              emptyMessage="Log at least 2 cardio sessions to see distance trends."
              height={expanded ? 320 : 165}
              expanded={expanded}
            />
          )}
        </ChartCard>

        <ChartCard
          title="Speed Progression"
          subtitle={`Average pace converted to ${isImperial ? 'mph' : 'km/h'}`}
        >
          {(expanded) => (
            <TrendChart
              title="Cardio Speed Curve"
              data={cardioSpeedTrend}
              primaryLabel="Speed"
              emptyMessage="Log at least 2 cardio sessions with distance and duration."
              height={expanded ? 320 : 165}
              expanded={expanded}
            />
          )}
        </ChartCard>
      </div>
    </div>
  );
}
