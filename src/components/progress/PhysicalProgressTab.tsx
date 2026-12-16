import { useState, useMemo } from 'react';
import { Activity, BedDouble, ChevronDown, Dumbbell, Repeat, Scale, Sparkles, Timer } from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import {
  calculateAdaptiveTDEE,
  calculateConsecutiveStreak,
  calculateGlobalVolumeHistory,
  calculateRoutineVolumeHistory,
  calculateWeeklyInferredIntake,
  calculateWeightTrend,
  buildWeightTimelineWithProjection,
  formatWeight,
  getLocalDateString,
} from '../../utils/engine';
import { TrendChart } from '../common/TrendChart';
import { WeightProjectionCard } from './WeightProjectionCard';
import { BiometricsProgressSection } from './BiometricsProgressSection';
import { CardioProgressSection } from './CardioProgressSection';

interface PhysicalProgressTabProps {
  tdeeData: ReturnType<typeof calculateAdaptiveTDEE>;
  onOpenWeighInModal: () => void;
  onOpenSleepModal?: () => void;
  onOpenHealthSync?: () => void;
}

export function PhysicalProgressTab({
  tdeeData,
  onOpenWeighInModal,
  onOpenSleepModal,
  onOpenHealthSync,
}: PhysicalProgressTabProps) {
  const { state } = useFitness();
  const { weights, loggedFoods, profile, completedWorkouts, templates, habits, sleepRecords } = state;

  const [physicalCategory, setPhysicalCategory] = useState<
    'metabolic' | 'strength' | 'cardio' | 'biometrics'
  >('metabolic');
  const [timeRange, setTimeRange] = useState<'1W' | '2W' | '1M' | '3M' | '6M' | 'All'>('1M');
  const [strengthTimeRange, setStrengthTimeRange] = useState<'1M' | '3M' | '6M' | 'All'>('3M');
  const [selectedRoutine, setSelectedRoutine] = useState<string>('all');

  const weightTrend = useMemo(() => calculateWeightTrend(weights), [weights]);
  const inferredDeltaKcal = tdeeData.inferredActualIntake
    ? tdeeData.inferredActualIntake - tdeeData.estimatedTdee
    : 0;
  const lookbackDays =
    timeRange === '1W'
      ? 7
      : timeRange === '2W'
      ? 14
      : timeRange === '1M'
      ? 30
      : timeRange === '3M'
      ? 90
      : timeRange === '6M'
      ? 180
      : undefined;

  const filteredPoints = useMemo(
    () => buildWeightTimelineWithProjection(weightTrend, inferredDeltaKcal, undefined, lookbackDays),
    [weightTrend, inferredDeltaKcal, lookbackDays]
  );
  const weeklyInferredIntake = useMemo(
    () => calculateWeeklyInferredIntake(weights, loggedFoods, tdeeData.estimatedTdee, 6),
    [weights, loggedFoods, tdeeData.estimatedTdee]
  );

  const habitConsistency = useMemo(() => {
    const active = habits.filter((h) => !h.archived);
    if (active.length === 0) return { activeCount: 0, rate7d: 0, topStreak: 0 };
    const last7: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      last7.push(getLocalDateString(d));
    }
    let hits = 0;
    let topStreak = 0;
    for (const h of active) {
      for (const d of last7) {
        if (h.completedDates.includes(d)) hits++;
      }
      const s = calculateConsecutiveStreak(h.completedDates);
      if (s > topStreak) topStreak = s;
    }
    return {
      activeCount: active.length,
      rate7d: Math.round((hits / (active.length * 7)) * 100),
      topStreak,
    };
  }, [habits]);

  const latestSleep = sleepRecords[0];

  const latestTrend = weightTrend[weightTrend.length - 1];
  const latestTimelinePoint = filteredPoints[filteredPoints.length - 1];
  const firstFiltered = filteredPoints[0];
  const deltaPeriodKg =
    latestTimelinePoint && firstFiltered
      ? Number((latestTimelinePoint.trendWeightKg - firstFiltered.trendWeightKg).toFixed(2))
      : 0;

  const globalVolumeData = useMemo(
    () => calculateGlobalVolumeHistory(completedWorkouts),
    [completedWorkouts]
  );
  const routineVolumeMap = useMemo(
    () => calculateRoutineVolumeHistory(completedWorkouts),
    [completedWorkouts]
  );

  const availableRoutineNames = useMemo(() => {
    const fromHistory = Object.keys(routineVolumeMap);
    const fromTemplates = templates.map((t) => t.name);
    return Array.from(new Set([...fromHistory, ...fromTemplates]));
  }, [routineVolumeMap, templates]);

  const activeRoutineData = useMemo(() => {
    if (selectedRoutine === 'all') return null;
    return routineVolumeMap[selectedRoutine] || [];
  }, [selectedRoutine, routineVolumeMap]);

  const totalGlobalVolumeKg = useMemo(
    () => completedWorkouts.reduce((acc, w) => acc + (w.totalVolumeKg || 0), 0),
    [completedWorkouts]
  );

  const nutritionIntakeTrend = useMemo(() => {
    const dayMap: Record<string, number> = {};
    loggedFoods.forEach((f) => {
      const dateStr = f.loggedAt ? f.loggedAt.slice(0, 10) : '';
      if (dateStr) {
        dayMap[dateStr] = (dayMap[dateStr] || 0) + (f.calories || 0);
      }
    });
    const dates = Object.keys(dayMap).sort();
    if (dates.length < 2) return [];
    return dates.slice(-30).map((d) => ({
      xLabel: d.slice(5),
      primaryValue: Math.round(dayMap[d]),
      secondaryValue: profile.targets?.calories || tdeeData.estimatedTdee,
      unit: 'kcal',
    }));
  }, [loggedFoods, profile.targets?.calories, tdeeData.estimatedTdee]);

  const rawVolumeSeries = selectedRoutine === 'all' ? globalVolumeData : activeRoutineData || [];
  const activeVolumeSeries = useMemo(() => {
    const nonZero = rawVolumeSeries.filter((d) => d.volumeKg > 0);
    if (strengthTimeRange === 'All') return nonZero;
    const days = strengthTimeRange === '1M' ? 30 : strengthTimeRange === '3M' ? 90 : 180;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    const cutoffStr = getLocalDateString(cutoff);
    return nonZero.filter((d) => d.date >= cutoffStr);
  }, [rawVolumeSeries, strengthTimeRange]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 bg-[var(--color-surface)] p-1 rounded-2xl border border-[var(--color-border)] shadow-xs">
        <button
          onClick={() => setPhysicalCategory('metabolic')}
          className={`min-h-[38px] py-2 px-1 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1 ${
            physicalCategory === 'metabolic'
              ? 'bg-[var(--color-surface-raised)] text-[var(--color-text)] shadow-xs font-bold'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
          }`}
        >
          <Scale className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Weight</span>
        </button>

        <button
          onClick={() => setPhysicalCategory('strength')}
          className={`min-h-[38px] py-2 px-1 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1 ${
            physicalCategory === 'strength'
              ? 'bg-[var(--color-surface-raised)] text-[var(--color-text)] shadow-xs font-bold'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
          }`}
        >
          <Dumbbell className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Strength</span>
        </button>

        <button
          onClick={() => setPhysicalCategory('cardio')}
          className={`min-h-[38px] py-2 px-1 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1 ${
            physicalCategory === 'cardio'
              ? 'bg-[var(--color-surface-raised)] text-[var(--color-text)] shadow-xs font-bold'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
          }`}
        >
          <Timer className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Cardio</span>
        </button>

        <button
          onClick={() => setPhysicalCategory('biometrics')}
          className={`min-h-[38px] py-2 px-1 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1 ${
            physicalCategory === 'biometrics'
              ? 'bg-[var(--color-surface-raised)] text-[var(--color-text)] shadow-xs font-bold'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
          }`}
        >
          <Activity className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Recovery</span>
        </button>
      </div>

      {physicalCategory === 'metabolic' && (
        <div className="space-y-4">
          <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-5 shadow-xs">
            <div className="flex justify-between items-start mb-3">
              <div>
                <div className="flex items-center gap-1.5 text-[var(--color-accent)] text-[10px] font-bold uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Adaptive Expenditure</span>
                </div>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-black text-[var(--color-text)]">
                    {tdeeData.estimatedTdee}
                  </span>
                  <span className="text-xs font-semibold text-[var(--color-text-muted)]">
                    kcal / day (TDEE)
                  </span>
                </div>
              </div>

              <div className="text-right">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-[var(--color-surface-raised)] text-[var(--color-text)] border border-[var(--color-border)]">
                  <Sparkles className="w-3 h-3 text-[var(--color-accent)]" />
                  {Math.round(tdeeData.confidenceScore * 100)}% confidence
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs bg-[var(--color-surface-sunken)] p-3 rounded-2xl border border-[var(--color-border)] mb-3">
              <div>
                <span className="text-[var(--color-text-subtle)] block text-[10px] uppercase font-semibold">
                  Target
                </span>
                <span className="font-bold text-[var(--color-text)]">
                  {profile.targets.calories} kcal
                </span>
                <span className="text-[9px] text-[var(--color-text-subtle)] block">Plan Budget</span>
              </div>
              <div>
                <span className="text-[var(--color-text-subtle)] block text-[10px] uppercase font-semibold">
                  Logged Avg
                </span>
                <span className="font-bold text-[var(--color-text)]">
                  {tdeeData.avgDailyIntake} kcal
                </span>
                <span className="text-[9px] text-[var(--color-text-subtle)] block">Diary entries</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-semibold text-[var(--color-accent)] block">
                  Inferred Eaten
                </span>
                <span className="font-bold text-[var(--color-accent)]">
                  {tdeeData.inferredActualIntake} kcal
                </span>
                <span className="text-[9px] text-[var(--color-text-subtle)] block">From weight delta</span>
              </div>
            </div>

            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
              Calculated via metabolic mass balance using real logged intake vs. smoothed scale
              trend. Current weekly rate is{' '}
              <span className="font-semibold text-[var(--color-text)]">
                {tdeeData.weeklyTrendDeltaKg > 0
                  ? `+${tdeeData.weeklyTrendDeltaKg}`
                  : tdeeData.weeklyTrendDeltaKg}{' '}
                kg/week
              </span>
              .
              {(tdeeData.excludedPartialDaysCount || 0) > 0 && (
                <span className="block text-[10px] text-[var(--color-text-subtle)] mt-1">
                  {tdeeData.excludedPartialDaysCount} partial low-calorie logging{' '}
                  {tdeeData.excludedPartialDaysCount === 1 ? 'day' : 'days'} excluded so forgotten logs do not pull expenditure down.
                </span>
              )}
            </p>
          </section>

          <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
            <div className="flex justify-between items-center mb-1">
              <div>
                <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
                  Body weight & trend
                </span>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-xl font-black text-[var(--color-text)] tabular-nums">
                    {latestTrend
                      ? formatWeight(latestTrend.trendWeightKg, profile.unitSystem)
                      : '--'}
                  </span>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    ({deltaPeriodKg > 0 ? `+${deltaPeriodKg}` : deltaPeriodKg} kg in period)
                  </span>
                </div>
              </div>

              <div className="flex bg-[var(--color-surface-sunken)] rounded-xl p-1 border border-[var(--color-border)] text-[10px] font-bold">
                {(['1W', '2W', '1M', '3M', '6M', 'All'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setTimeRange(r)}
                    className={`min-h-[28px] px-2 py-0.5 rounded-lg transition-all ${
                      timeRange === r
                        ? 'bg-[var(--color-surface-raised)] text-[var(--color-accent)] shadow-xs'
                        : 'text-[var(--color-text-subtle)]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <TrendChart
              title="Scale Weight vs Trend"
              data={filteredPoints.map((p) => ({
                xLabel: p.date.length >= 10 ? p.date.slice(5) : p.date,
                primaryValue: p.trendWeightKg,
                secondaryValue: p.actualWeightKg,
                isProjected: p.isProjected,
                unit: 'kg',
              }))}
              primaryLabel="Trend (EWMA)"
              secondaryLabel="Raw Scale"
              emptyMessage="Collecting more weigh-ins for chart..."
              height={150}
            />

            <div className="flex items-center justify-between pt-2 gap-2 flex-wrap">
              <div className="flex items-center gap-3 text-[11px] text-[var(--color-text-muted)] flex-wrap">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-accent)] inline-block" />
                  EWMA Trend
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-text-muted)] opacity-50 inline-block" />
                  Raw Scale
                </span>
                {filteredPoints.some((p) => p.isProjected) && (
                  <span className="flex items-center gap-1">
                    <span className="w-3 h-0 border-t-2 border-dashed border-[var(--color-accent)] inline-block" />
                    Expected
                  </span>
                )}
              </div>

              <button
                onClick={onOpenWeighInModal}
                className="text-xs text-[var(--color-accent)] font-semibold hover:underline"
              >
                + Record Weigh-in
              </button>
            </div>
          </section>

          <WeightProjectionCard
            estimatedTdee={tdeeData.estimatedTdee}
            avgDailyIntake={tdeeData.avgDailyIntake}
            loggedDaysCount={tdeeData.loggedDaysCount}
            inferredActualIntake={tdeeData.inferredActualIntake}
          />

          <details className="group bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl shadow-xs overflow-hidden">
            <summary className="px-5 py-4 cursor-pointer list-none flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] hover:text-[var(--color-text)] select-none">
              <span>Detailed Intake &amp; Weekly Balance</span>
              <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180 text-[var(--color-accent)]" />
            </summary>

            <div className="px-5 pb-5 space-y-4 border-t border-[var(--color-border)] pt-4">
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <div>
                    <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
                      Calorie Intake Trajectory
                    </span>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-xl font-black text-[var(--color-text)] tabular-nums">
                        {tdeeData.inferredActualIntake
                          ? `${tdeeData.inferredActualIntake} kcal`
                          : `${tdeeData.estimatedTdee} kcal`}
                      </span>
                      <span className="text-xs text-[var(--color-text-muted)]">
                        daily burn vs logged foods
                      </span>
                    </div>
                  </div>
                </div>

                <TrendChart
                  title="Calorie Intake vs Expenditure"
                  data={nutritionIntakeTrend}
                  primaryLabel="Logged Intake"
                  secondaryLabel="Target / TDEE"
                  emptyMessage="Log foods across multiple days to view calorie intake trajectory curves..."
                  height={150}
                />
              </div>

              <div className="space-y-3 pt-4 border-t border-[var(--color-border)]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
                      Weekly Inferred Intake &amp; Balance (7-Day Avg)
                    </span>
                    <p className="text-[11px] text-[var(--color-text-subtle)] mt-0.5">
                      Actual daily calories &amp; deficit/surplus inferred from 7-day moving average weight changes.
                    </p>
                  </div>
                  {weeklyInferredIntake[0] && (
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[var(--color-surface-raised)] border border-[var(--color-border)] text-[var(--color-accent)] shrink-0 tabular-nums">
                      {weeklyInferredIntake[0].dailyBalanceKcal <= 0
                        ? `${weeklyInferredIntake[0].dailyBalanceKcal} kcal/d deficit`
                        : `+${weeklyInferredIntake[0].dailyBalanceKcal} kcal/d surplus`}
                    </span>
                  )}
                </div>

                {weeklyInferredIntake.length === 0 ? (
                  <p className="text-xs text-[var(--color-text-muted)] py-2">
                    Log weigh-ins across at least 2 weeks to derive 7-day moving average weekly intake.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {weeklyInferredIntake.map((wk) => (
                      <div
                        key={wk.weekEnd}
                        className="p-3 bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums"
                      >
                        <div>
                          <div className="font-bold text-[var(--color-text)]">
                            {wk.weekStart.slice(5)} – {wk.weekEnd.slice(5)}
                          </div>
                          <div className="text-[10px] text-[var(--color-text-subtle)]">
                            7d Avg Δ: {wk.weeklyWeightDeltaKg > 0 ? `+${wk.weeklyWeightDeltaKg}` : wk.weeklyWeightDeltaKg} kg
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-[var(--color-accent)]">
                            {wk.inferredDailyIntakeKcal} kcal/d inferred
                          </div>
                          <div className="text-[10px] text-[var(--color-text-muted)]">
                            {wk.dailyBalanceKcal <= 0
                              ? `${wk.dailyBalanceKcal} kcal/d deficit`
                              : `+${wk.dailyBalanceKcal} kcal/d surplus`}
                            {wk.loggedAvgKcal !== null && wk.mismatchKcal !== null
                              ? ` • Logged: ${wk.loggedAvgKcal} (${wk.mismatchKcal > 0 ? `+${wk.mismatchKcal}` : wk.mismatchKcal})`
                              : ''}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </details>
        </div>
      )}

      {physicalCategory === 'strength' && (
        <div className="space-y-4">
          <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)] block">
                  Strength Volume Progression
                </span>
                <span className="text-xs font-bold text-[var(--color-accent)]">
                  {totalGlobalVolumeKg.toLocaleString()} kg lifted all-time
                </span>
              </div>

              <div className="flex bg-[var(--color-surface-sunken)] rounded-xl p-1 border border-[var(--color-border)] text-[10px] font-bold">
                {(['1M', '3M', '6M', 'All'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setStrengthTimeRange(r)}
                    className={`min-h-[28px] px-2.5 py-0.5 rounded-lg transition-all ${
                      strengthTimeRange === r
                        ? 'bg-[var(--color-surface-raised)] text-[var(--color-accent)] shadow-xs'
                        : 'text-[var(--color-text-subtle)]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {availableRoutineNames.length > 0 && (
              <div className="flex items-center gap-1 overflow-x-auto pb-1 no-scrollbar">
                <button
                  onClick={() => setSelectedRoutine('all')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold shrink-0 transition-all ${
                    selectedRoutine === 'all'
                      ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                      : 'bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border border-[var(--color-border)]'
                  }`}
                >
                  All Sessions ({globalVolumeData.length})
                </button>
                {availableRoutineNames.map((name) => (
                  <button
                    key={name}
                    onClick={() => setSelectedRoutine(name)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold shrink-0 transition-all ${
                      selectedRoutine === name
                        ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                        : 'bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border border-[var(--color-border)]'
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}

            <TrendChart
              title="Workout Volume Progression"
              data={activeVolumeSeries.map((d) => ({
                xLabel: d.date.length >= 10 ? d.date.slice(5) : d.date,
                primaryValue: d.volumeKg,
                unit: 'kg',
              }))}
              primaryLabel="Volume"
              emptyMessage="Log at least 2 sessions to see volume progression curves..."
              height={150}
            />
          </section>
        </div>
      )}

      {physicalCategory === 'cardio' && <CardioProgressSection />}

      {physicalCategory === 'biometrics' && (
        <div className="space-y-4">
          <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)] flex items-center gap-1.5">
                <Repeat className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                <span>Sleep &amp; Habit Consistency</span>
              </span>
              {onOpenSleepModal && (
                <button
                  type="button"
                  onClick={onOpenSleepModal}
                  className="text-xs font-semibold text-[var(--color-accent)] hover:underline flex items-center gap-1"
                >
                  <BedDouble className="w-3.5 h-3.5" />
                  <span>+ Log Sleep</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 bg-[var(--color-surface-sunken)] rounded-2xl border border-[var(--color-border)]">
                <span className="text-[10px] uppercase font-bold text-[var(--color-text-subtle)] block">
                  Latest Sleep
                </span>
                <span className="text-sm font-black text-[var(--color-text)] block mt-0.5 tabular-nums">
                  {latestSleep
                    ? `${Math.floor(latestSleep.durationMinutes / 60)}h ${latestSleep.durationMinutes % 60}m`
                    : '--'}
                </span>
              </div>
              <div className="p-3 bg-[var(--color-surface-sunken)] rounded-2xl border border-[var(--color-border)]">
                <span className="text-[10px] uppercase font-bold text-[var(--color-text-subtle)] block">
                  Habits 7d
                </span>
                <span className="text-sm font-black text-[var(--color-accent)] block mt-0.5 tabular-nums">
                  {habitConsistency.rate7d}%
                </span>
              </div>
              <div className="p-3 bg-[var(--color-surface-sunken)] rounded-2xl border border-[var(--color-border)]">
                <span className="text-[10px] uppercase font-bold text-[var(--color-text-subtle)] block">
                  Best Streak
                </span>
                <span className="text-sm font-black text-[var(--color-text)] block mt-0.5 tabular-nums">
                  {habitConsistency.topStreak}d
                </span>
              </div>
            </div>
          </section>

          <BiometricsProgressSection onOpenHealthSync={onOpenHealthSync} />
        </div>
      )}
    </div>
  );
}
