import { useState, useMemo } from 'react';
import { Activity, BedDouble, ChevronDown, Dumbbell, Repeat, Scale, Sparkles, Timer } from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import {
  calculateAdaptiveTDEE,
  calculateConsecutiveStreak,
  calculateWeeklyInferredIntake,
  calculateWeightTrend,
  buildWeightTimelineWithProjection,
  formatWeight,
  getLocalDateString,
} from '../../utils/engine';
import {
  computeDailyNutritionSeries,
  computeWeeklyWeighInCounts,
  computeWeeklyWeightRateSeries,
  ProgressTimeRange,
} from '../../utils/progressAnalytics';
import { TrendChart } from '../common/TrendChart';
import { ChartCard } from '../common/charts/ChartCard';
import { BarChart } from '../common/charts/BarChart';
import { WeightProjectionCard } from './WeightProjectionCard';
import { StrengthProgressSection } from './StrengthProgressSection';
import { BiometricsProgressSection } from './BiometricsProgressSection';
import { CardioProgressSection } from './CardioProgressSection';

interface PhysicalProgressTabProps {
  tdeeData: ReturnType<typeof calculateAdaptiveTDEE>;
  globalRange: ProgressTimeRange;
  onOpenWeighInModal: () => void;
  onOpenSleepModal?: () => void;
  onOpenHealthSync?: () => void;
}

export function PhysicalProgressTab({
  tdeeData,
  globalRange,
  onOpenWeighInModal,
  onOpenSleepModal,
  onOpenHealthSync,
}: PhysicalProgressTabProps) {
  const { state } = useFitness();
  const { weights, loggedFoods, profile, habits, sleepRecords } = state;

  const [physicalCategory, setPhysicalCategory] = useState<
    'metabolic' | 'strength' | 'cardio' | 'biometrics'
  >('metabolic');

  const weightTrend = useMemo(() => calculateWeightTrend(weights), [weights]);
  const inferredDeltaKcal = tdeeData.inferredActualIntake
    ? tdeeData.inferredActualIntake - tdeeData.estimatedTdee
    : 0;

  const lookbackDays =
    globalRange === '1W'
      ? 7
      : globalRange === '1M'
      ? 30
      : globalRange === '3M'
      ? 90
      : globalRange === '6M'
      ? 180
      : globalRange === '1Y'
      ? 365
      : undefined;

  const filteredPoints = useMemo(
    () => buildWeightTimelineWithProjection(weightTrend, inferredDeltaKcal, undefined, lookbackDays),
    [weightTrend, inferredDeltaKcal, lookbackDays]
  );

  const weeklyInferredIntake = useMemo(
    () => calculateWeeklyInferredIntake(weights, loggedFoods, tdeeData.estimatedTdee, 6),
    [weights, loggedFoods, tdeeData.estimatedTdee]
  );

  const dailyNutritionSeries = useMemo(
    () => computeDailyNutritionSeries(loggedFoods, globalRange),
    [loggedFoods, globalRange]
  );

  const weeklyWeightRates = useMemo(
    () => computeWeeklyWeightRateSeries(weights, globalRange),
    [weights, globalRange]
  );

  const weeklyWeighIns = useMemo(
    () => computeWeeklyWeighInCounts(weights, globalRange),
    [weights, globalRange]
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

  return (
    <div className="space-y-4">
      {/* 4 Flat Sub-Tabs */}
      <div className="grid grid-cols-4 bg-[var(--color-surface)] p-1 rounded-2xl border border-[var(--color-border)] shadow-xs">
        <button
          type="button"
          onClick={() => setPhysicalCategory('metabolic')}
          className={`min-h-[38px] py-2 px-1 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
            physicalCategory === 'metabolic'
              ? 'bg-[var(--color-surface-raised)] text-[var(--color-text)] shadow-xs font-bold'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
          }`}
        >
          <Scale className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Weight</span>
        </button>

        <button
          type="button"
          onClick={() => setPhysicalCategory('strength')}
          className={`min-h-[38px] py-2 px-1 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
            physicalCategory === 'strength'
              ? 'bg-[var(--color-surface-raised)] text-[var(--color-text)] shadow-xs font-bold'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
          }`}
        >
          <Dumbbell className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Strength</span>
        </button>

        <button
          type="button"
          onClick={() => setPhysicalCategory('cardio')}
          className={`min-h-[38px] py-2 px-1 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
            physicalCategory === 'cardio'
              ? 'bg-[var(--color-surface-raised)] text-[var(--color-text)] shadow-xs font-bold'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
          }`}
        >
          <Timer className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Cardio</span>
        </button>

        <button
          type="button"
          onClick={() => setPhysicalCategory('biometrics')}
          className={`min-h-[38px] py-2 px-1 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
            physicalCategory === 'biometrics'
              ? 'bg-[var(--color-surface-raised)] text-[var(--color-text)] shadow-xs font-bold'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
          }`}
        >
          <Activity className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Recovery</span>
        </button>
      </div>

      {/* WEIGHT & METABOLIC SUB-TAB */}
      {physicalCategory === 'metabolic' && (
        <div className="space-y-4">
          {/* Row 1: Adaptive TDEE Hero + Primary Body Weight Trend */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-start gap-2 mb-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-[var(--color-accent)] text-[11px] font-bold uppercase tracking-wider">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Adaptive Expenditure</span>
                    </div>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-3xl font-black text-[var(--color-text)] tabular-nums">
                        {tdeeData.estimatedTdee}
                      </span>
                      <span className="text-xs font-semibold text-[var(--color-text-muted)]">
                        kcal / day (TDEE)
                      </span>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--color-surface-raised)] text-[var(--color-text)] border border-[var(--color-border)] shrink-0 tabular-nums">
                    {Math.round(tdeeData.confidenceScore * 100)}% conf.
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs bg-[var(--color-surface-sunken)] p-3 rounded-2xl border border-[var(--color-border)] mb-3">
                  <div>
                    <span className="text-[var(--color-text-subtle)] block text-[11px] uppercase font-semibold">
                      Target
                    </span>
                    <span className="font-bold text-[var(--color-text)] tabular-nums">
                      {profile.targets.calories} kcal
                    </span>
                    <span className="text-[11px] text-[var(--color-text-subtle)] block">Budget</span>
                  </div>
                  <div>
                    <span className="text-[var(--color-text-subtle)] block text-[11px] uppercase font-semibold">
                      Logged
                    </span>
                    <span className="font-bold text-[var(--color-text)] tabular-nums">
                      {tdeeData.avgDailyIntake} kcal
                    </span>
                    <span className="text-[11px] text-[var(--color-text-subtle)] block">Diary avg</span>
                  </div>
                  <div>
                    <span className="text-[11px] uppercase font-semibold text-[var(--color-accent)] block">
                      Inferred
                    </span>
                    <span className="font-bold text-[var(--color-accent)] tabular-nums">
                      {tdeeData.inferredActualIntake} kcal
                    </span>
                    <span className="text-[11px] text-[var(--color-text-subtle)] block">From BW Δ</span>
                  </div>
                </div>
              </div>

              <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
                Mass balance estimate using real intake vs. smoothed trend. Current rate:{' '}
                <span className="font-semibold text-[var(--color-text)] tabular-nums">
                  {tdeeData.weeklyTrendDeltaKg > 0
                    ? `+${tdeeData.weeklyTrendDeltaKg}`
                    : tdeeData.weeklyTrendDeltaKg}{' '}
                  kg/week
                </span>
                .
                {(tdeeData.excludedPartialDaysCount || 0) > 0 && (
                  <span className="block text-[11px] text-[var(--color-text-subtle)] mt-1">
                    {tdeeData.excludedPartialDaysCount} partial low-calorie logging{' '}
                    {tdeeData.excludedPartialDaysCount === 1 ? 'day' : 'days'} excluded.
                  </span>
                )}
              </p>
            </section>

            <ChartCard
              title="Body Weight & Trend"
              subtitle={
                latestTrend
                  ? `${formatWeight(latestTrend.trendWeightKg, profile.unitSystem)} (${deltaPeriodKg > 0 ? `+${deltaPeriodKg}` : deltaPeriodKg} kg in ${globalRange})`
                  : 'Log weigh-ins to track trend'
              }
              rightBadge={
                <button
                  type="button"
                  onClick={onOpenWeighInModal}
                  className="text-[11px] text-[var(--color-accent)] font-bold hover:underline shrink-0"
                >
                  + Weigh-in
                </button>
              }
              legend={[
                { label: 'EWMA Trend', color: 'var(--color-accent)', swatch: 'line' },
                { label: 'Raw Scale', color: 'var(--color-text-muted)', swatch: 'dot' },
                ...(filteredPoints.some((p) => p.isProjected)
                  ? [{ label: 'Expected', color: 'var(--color-accent)', dashed: true, swatch: 'line' as const }]
                  : []),
              ]}
            >
              {(expanded) => (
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
                  height={expanded ? 340 : 175}
                  expanded={expanded}
                />
              )}
            </ChartCard>
          </div>

          {/* Row 2: Weight Projection Cone (Full Width for readability) */}
          <WeightProjectionCard
            estimatedTdee={tdeeData.estimatedTdee}
            avgDailyIntake={tdeeData.avgDailyIntake}
            loggedDaysCount={tdeeData.loggedDaysCount}
            inferredActualIntake={tdeeData.inferredActualIntake}
          />

          {/* Row 3: 4 New Scientific Editorial Analytics Charts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ChartCard
              title="Calories Logged vs TDEE"
              subtitle={`Daily diary calories vs ${tdeeData.estimatedTdee} kcal estimated TDEE`}
              legend={[
                { label: 'Logged kcal', color: 'var(--color-accent)', swatch: 'bar' },
                { label: 'Est. TDEE', color: 'var(--color-text-muted)', dashed: true, swatch: 'line' },
              ]}
            >
              {(expanded) => (
                <BarChart
                  height={expanded ? 320 : 185}
                  expanded={expanded}
                  unit="kcal"
                  referenceValue={tdeeData.estimatedTdee}
                  referenceLabel="TDEE"
                  ariaLabel="Daily calories logged versus estimated TDEE"
                  data={dailyNutritionSeries.slice(-28).map((d) => ({
                    label: d.label,
                    value: d.calories,
                  }))}
                  emptyMessage="Log meals across multiple days to compare against TDEE."
                />
              )}
            </ChartCard>

            <ChartCard
              title="Daily Macro Split (g)"
              subtitle="Stacked Protein, Carbs, and Fat intake"
              legend={[
                { label: 'Protein', color: 'var(--color-text)', swatch: 'bar' },
                { label: 'Carbs', color: 'var(--color-text-muted)', swatch: 'bar' },
                { label: 'Fat', color: 'var(--color-border-strong, #888)', swatch: 'bar' },
              ]}
            >
              {(expanded) => (
                <BarChart
                  height={expanded ? 320 : 185}
                  expanded={expanded}
                  unit="g"
                  ariaLabel="Daily stacked macronutrients"
                  data={dailyNutritionSeries.slice(-21).map((d) => ({
                    label: d.label,
                    value: d.protein + d.carbs + d.fat,
                    segments: [
                      { label: 'Protein', value: d.protein, color: 'var(--color-text)' },
                      { label: 'Carbs', value: d.carbs, color: 'var(--color-text-muted)' },
                      { label: 'Fat', value: d.fat, color: 'color-mix(in srgb, var(--color-text-subtle) 55%, transparent)' },
                    ],
                  }))}
                  emptyMessage="Log foods to visualize daily macro distribution."
                />
              )}
            </ChartCard>

            <ChartCard
              title="Weekly Rate of Change"
              subtitle="Smoothed trend delta (kg/week)"
              legend={[{ label: 'Δ kg / week', color: 'var(--color-accent)', swatch: 'bar' }]}
            >
              {(expanded) => (
                <BarChart
                  height={expanded ? 320 : 180}
                  expanded={expanded}
                  unit="kg/w"
                  allowNegative
                  referenceValue={0}
                  ariaLabel="Weekly weight change rate"
                  valueFormatter={(v) => `${v > 0 ? '+' : ''}${v.toFixed(2)} kg`}
                  data={weeklyWeightRates.map((w) => ({
                    label: w.label,
                    value: w.rateKgPerWeek,
                    color: w.rateKgPerWeek <= 0 ? 'var(--color-accent)' : 'var(--color-text-muted)',
                  }))}
                  emptyMessage="Need weigh-ins across at least 2 weeks."
                />
              )}
            </ChartCard>

            <ChartCard
              title="Weekly Weigh-in Consistency"
              subtitle={`Days weighed per week (0–7) · ${weights.length} total`}
              legend={[{ label: '3d/wk goal', color: 'var(--color-text-muted)', dashed: true, swatch: 'line' }]}
            >
              {(expanded) => (
                <BarChart
                  height={expanded ? 320 : 180}
                  expanded={expanded}
                  unit="days"
                  referenceValue={3}
                  referenceLabel="3d/wk"
                  valueFormatter={(v) => `${Math.round(v)}/7 d`}
                  ariaLabel="Weekly weigh-in consistency days per week"
                  data={weeklyWeighIns.map((w) => ({
                    label: w.label,
                    value: w.daysLogged,
                  }))}
                  emptyMessage="Log weigh-ins to track weekly consistency."
                />
              )}
            </ChartCard>
          </div>

          {/* Collapsible Weekly Balance Detail */}
          <details className="group bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl shadow-xs overflow-hidden">
            <summary className="px-5 py-4 cursor-pointer list-none flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] hover:text-[var(--color-text)] select-none">
              <span>Weekly Inferred Intake &amp; Balance (7-Day Avg)</span>
              <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180 text-[var(--color-accent)]" />
            </summary>

            <div className="px-5 pb-5 space-y-3 border-t border-[var(--color-border)] pt-4">
              {weeklyInferredIntake.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)] py-2">
                  Log weigh-ins across at least 2 weeks to derive 7-day moving average weekly intake.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {weeklyInferredIntake.map((wk) => (
                    <div
                      key={wk.weekEnd}
                      className="p-3 bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums"
                    >
                      <div>
                        <div className="font-bold text-[var(--color-text)]">
                          {wk.weekStart.slice(5)} – {wk.weekEnd.slice(5)}
                        </div>
                        <div className="text-[11px] text-[var(--color-text-subtle)]">
                          7d Avg Δ: {wk.weeklyWeightDeltaKg > 0 ? `+${wk.weeklyWeightDeltaKg}` : wk.weeklyWeightDeltaKg} kg
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-[var(--color-accent)]">
                          {wk.inferredDailyIntakeKcal} kcal/d inferred
                        </div>
                        <div className="text-[11px] text-[var(--color-text-muted)]">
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
          </details>
        </div>
      )}

      {/* STRENGTH SUB-TAB */}
      {physicalCategory === 'strength' && <StrengthProgressSection range={globalRange} />}

      {/* CARDIO SUB-TAB */}
      {physicalCategory === 'cardio' && <CardioProgressSection range={globalRange} />}

      {/* RECOVERY & HABITS SUB-TAB */}
      {physicalCategory === 'biometrics' && (
        <div className="space-y-4">
          <section className="p-4 sm:p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)] flex items-center gap-1.5">
                <Repeat className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                <span>Sleep &amp; Habit Summary</span>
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

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 bg-[var(--color-surface-sunken)] rounded-2xl border border-[var(--color-border)]">
                <span className="text-[11px] uppercase font-semibold text-[var(--color-text-subtle)] block">
                  Latest Sleep
                </span>
                <span className="text-sm font-black text-[var(--color-text)] block mt-0.5 tabular-nums">
                  {latestSleep
                    ? `${Math.floor(latestSleep.durationMinutes / 60)}h ${latestSleep.durationMinutes % 60}m`
                    : '--'}
                </span>
              </div>
              <div className="p-3 bg-[var(--color-surface-sunken)] rounded-2xl border border-[var(--color-border)]">
                <span className="text-[11px] uppercase font-semibold text-[var(--color-text-subtle)] block">
                  Habits 7d
                </span>
                <span className="text-sm font-black text-[var(--color-accent)] block mt-0.5 tabular-nums">
                  {habitConsistency.rate7d}%
                </span>
              </div>
              <div className="p-3 bg-[var(--color-surface-sunken)] rounded-2xl border border-[var(--color-border)]">
                <span className="text-[11px] uppercase font-semibold text-[var(--color-text-subtle)] block">
                  Best Streak
                </span>
                <span className="text-sm font-black text-[var(--color-text)] block mt-0.5 tabular-nums">
                  {habitConsistency.topStreak}d
                </span>
              </div>
            </div>
          </section>

          <BiometricsProgressSection onOpenHealthSync={onOpenHealthSync} range={globalRange} />
        </div>
      )}
    </div>
  );
}
