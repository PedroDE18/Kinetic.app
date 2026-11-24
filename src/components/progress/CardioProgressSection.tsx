import { useState, useMemo } from 'react';
import { useFitness } from '../../context/FitnessContext';
import { calculateCardioStats, formatDistance, formatPace, formatSpeed } from '../../utils/engine';
import { TrendChart } from '../common/TrendChart';

export function CardioProgressSection() {
  const { state } = useFitness();
  const { cardioSessions, profile } = state;
  const [selectedCardioModality, setSelectedCardioModality] = useState<string>('all');

  const filteredCardioSessions = useMemo(() => {
    if (selectedCardioModality === 'all') return cardioSessions;
    return cardioSessions.filter(
      (s) =>
        (s.activity || s.type) === selectedCardioModality ||
        (selectedCardioModality === 'cycling' && (s.activity || s.type) === 'stationary_bike')
    );
  }, [cardioSessions, selectedCardioModality]);

  const cardioStats = useMemo(
    () => calculateCardioStats(filteredCardioSessions, profile.unitSystem),
    [filteredCardioSessions, profile.unitSystem]
  );

  const cardioDistanceTrend = useMemo(() => {
    if (filteredCardioSessions.length < 2) return [];
    return [...filteredCardioSessions]
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .map((s) => ({
        xLabel: s.date.slice(5),
        primaryValue: parseFloat((s.distanceKm || 0).toFixed(2)),
        unit: profile.unitSystem === 'imperial' ? 'mi' : 'km',
      }));
  }, [filteredCardioSessions, profile.unitSystem]);

  const cardioSpeedTrend = useMemo(() => {
    if (filteredCardioSessions.length < 2) return [];
    return [...filteredCardioSessions]
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .filter((s) => (s.distanceKm || 0) > 0 && s.durationMinutes > 0)
      .map((s) => {
        const speedKmh = ((s.distanceKm || 0) / s.durationMinutes) * 60;
        return {
          xLabel: s.date.slice(5),
          primaryValue: parseFloat(speedKmh.toFixed(1)),
          unit: profile.unitSystem === 'imperial' ? 'mph' : 'km/h',
        };
      });
  }, [filteredCardioSessions, profile.unitSystem]);

  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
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
            onClick={() => setSelectedCardioModality(mod.id)}
            className={`min-h-[32px] px-3.5 py-1 rounded-xl text-xs font-bold capitalize whitespace-nowrap transition-all border shrink-0 ${
              selectedCardioModality === mod.id
                ? 'bg-[var(--color-accent)] border-[var(--color-accent)] text-[var(--color-on-accent)] shadow-xs'
                : 'bg-[var(--color-surface-sunken)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            {mod.label}
          </button>
        ))}
      </div>

      <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
            {selectedCardioModality === 'all'
              ? 'Cardio Performance PRs'
              : `${selectedCardioModality} Personal Bests`}
          </span>
          <span className="text-xs font-bold text-[var(--color-accent)]">
            {cardioStats.totalSessions} sessions
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="bg-[var(--color-surface-sunken)] p-3 rounded-2xl border border-[var(--color-border)] text-center">
            <span className="text-[10px] text-[var(--color-text-subtle)] uppercase font-bold block mb-1">
              Longest Dist
            </span>
            <span className="text-sm font-black text-[var(--color-text)] block">
              {cardioStats.longestDistanceKm > 0
                ? formatDistance(cardioStats.longestDistanceKm, profile.unitSystem)
                : '--'}
            </span>
          </div>

          <div className="bg-[var(--color-surface-sunken)] p-3 rounded-2xl border border-[var(--color-border)] text-center">
            <span className="text-[10px] text-[var(--color-text-subtle)] uppercase font-bold block mb-1">
              {selectedCardioModality === 'cycling' ? 'Best Speed' : 'Best Pace'}
            </span>
            <span className="text-sm font-black text-[var(--color-text)] block">
              {selectedCardioModality === 'cycling'
                ? cardioStats.bestSpeedKmh && cardioStats.bestSpeedKmh > 0
                  ? formatSpeed(cardioStats.bestSpeedKmh, profile.unitSystem)
                  : '--'
                : cardioStats.bestPaceMinPerKm !== '--:--'
                  ? `${cardioStats.bestPaceMinPerKm} ${profile.unitSystem === 'imperial' ? '/mi' : '/km'}`
                  : '--'}
            </span>
          </div>

          <div className="bg-[var(--color-surface-sunken)] p-3 rounded-2xl border border-[var(--color-border)] text-center">
            <span className="text-[10px] text-[var(--color-text-subtle)] uppercase font-bold block mb-1">
              Longest Time
            </span>
            <span className="text-sm font-black text-[var(--color-text)] block">
              {cardioStats.longestDurationMinutes > 0
                ? `${cardioStats.longestDurationMinutes}m`
                : '--'}
            </span>
          </div>
        </div>
      </section>

      <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
            {selectedCardioModality === 'all' ? 'Cardio Distance Progression' : `${selectedCardioModality} Distance Evolution`}
          </span>
          <span className="text-xs font-bold text-[var(--color-accent)]">
            {formatDistance(cardioStats.totalDistanceKm, profile.unitSystem)} total
          </span>
        </div>

        <TrendChart
          title="Distance Trajectory"
          data={cardioDistanceTrend}
          primaryLabel="Distance"
          emptyMessage="Log 2 or more cardio sessions to graph distance evolution curves..."
          height={150}
        />

        {cardioSpeedTrend.length >= 2 && (
          <div className="pt-3 border-t border-[var(--color-border)]">
            <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)] block mb-2">
              Speed / Pace Trajectory
            </span>
            <TrendChart
              title="Speed Evolution"
              data={cardioSpeedTrend}
              primaryLabel="Avg Speed"
              height={140}
            />
          </div>
        )}
      </section>

      <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
        <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
          {selectedCardioModality === 'all' ? 'Cardio History' : `${selectedCardioModality} History`}
        </span>

        {filteredCardioSessions.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--color-text-muted)] border border-dashed border-[var(--color-border)] rounded-2xl">
            {selectedCardioModality === 'all'
              ? 'No cardio sessions logged yet. Log runs, walks, or cycling in the Body tab.'
              : `No ${selectedCardioModality} sessions logged yet.`}
          </div>
        ) : (
          <div className="divide-y divide-[var(--color-border)]">
            {[...filteredCardioSessions]
              .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
              .map((session) => (
                <div key={session.id} className="py-3 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[var(--color-text)] capitalize">
                        {(session.activity || session.type).replace('_', ' ')}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--color-surface-raised)] text-[var(--color-text)] font-semibold border border-[var(--color-border)]">
                        {(session.activity || session.type) === 'cycling' || session.type === 'stationary_bike'
                          ? formatSpeed(
                              ((session.distanceKm || 0) / Math.max(session.durationMinutes, 1)) * 60,
                              profile.unitSystem
                            )
                          : session.avgPaceMinPerKm
                            ? `${session.avgPaceMinPerKm} ${profile.unitSystem === 'imperial' ? '/mi' : '/km'}`
                            : session.avgPaceSecPerKm
                              ? formatPace(session.avgPaceSecPerKm, profile.unitSystem)
                              : session.distanceKm && session.durationMinutes
                                ? `${formatPace(session.durationMinutes, session.distanceKm, profile.unitSystem)} ${profile.unitSystem === 'imperial' ? '/mi' : '/km'}`
                                : '--:--'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                      {session.date} • {formatDistance(session.distanceKm || 0, profile.unitSystem)} in{' '}
                      {session.durationMinutes} mins
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-xs font-bold text-[var(--color-text)]">
                      {session.caloriesBurned} kcal
                    </div>
                    {session.avgHeartRateBpm && (
                      <span className="text-[10px] text-[var(--color-danger)] font-medium">
                        {session.avgHeartRateBpm} bpm
                      </span>
                    )}
                  </div>
                </div>
              ))}
          </div>
        )}
      </section>
    </div>
  );
}
