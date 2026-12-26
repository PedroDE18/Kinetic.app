import { useState, useMemo } from 'react';
import { Activity, BedDouble, ChevronDown, Dumbbell, Repeat, Scale, Sparkles, Timer } from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import {
  AdaptiveTDEEResult,
  calculateConsecutiveStreak,
  calculateExpenditureHistory,
  calculateWeeklyInferredIntake,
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
import { WeightTrajectoryCard } from './WeightTrajectoryCard';
import { StrengthProgressSection } from './StrengthProgressSection';
import { BiometricsProgressSection } from './BiometricsProgressSection';
import { CardioProgressSection } from './CardioProgressSection';

interface PhysicalProgressTabProps {
  tdeeData: AdaptiveTDEEResult;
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

  const expenditureHistory = useMemo(
    () => calculateExpenditureHistory(weights, loggedFoods, tdeeData.baselineTdee, 16),
    [weights, loggedFoods, tdeeData.baselineTdee]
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
          {/* Row 1: Unified Weight History + Goal Plan + Forward Projection (Full Width) */}
          <WeightTrajectoryCard
            tdeeData={tdeeData}
            globalRange={globalRange}
            onOpenWeighInModal={onOpenWeighInModal}
          />

          {/* Row 2: MacroFactor-Transparent Adaptive Expenditure + Rolling TDEE Curve */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-5 shadow-xs flex flex-col justify-between space-y-3">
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

                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 tabular-nums ${
                      tdeeData.status === 'updating'
                        ? 'bg-[var(--color-surface-raised)] text-[var(--color-text)] border-[var(--color-accent)]/40'
                        : 'bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                    }`}
                  >
                    {tdeeData.status === 'updating'
                      ? `Updating · ${Math.round(tdeeData.confidenceScore * 100)}%`
                      : 'Holding'}
                  </span>
                </div>

                {/* Flattened Hairline KPI Strip (Craft Floor: no nested cards) */}
                <div className="grid grid-cols-3 divide-x divide-[var(--color-border)] border-y border-[var(--color-border)] py-2.5 text-xs">
                  <div className="pr-2">
                    <span className="text-[var(--color-text-subtle)] block text-[11px] uppercase font-semibold">
                      Target
                    </span>
                    <span className="font-bold text-[var(--color-text)] tabular-nums">
                      {profile.targets.calories} kcal
                    </span>
                  </div>
                  <div className="px-3">
                    <span className="text-[var(--color-text-subtle)] block text-[11px] uppercase font-semibold">
                      Logged Avg
                    </span>
                    <span className="font-bold text-[var(--color-text)] tabular-nums">
                      {tdeeData.loggedDaysCount > 0 ? `${tdeeData.avgDailyIntake} kcal` : '—'}
                    </span>
                  </div>
                  <div className="pl-3">
                    <span className="text-[11px] uppercase font-semibold text-[var(--color-accent)] block">
                      Inferred
                    </span>
                    <span className="font-bold text-[var(--color-accent)] tabular-nums">
                      {tdeeData.status === 'updating' && tdeeData.inferredActualIntake
                        ? `${tdeeData.inferredActualIntake} kcal`
                        : '—'}
                    </span>
                  </div>
                </div>

                {tdeeData.holdingReason && (
                  <p className="text-xs text-[var(--color-text-muted)] mt-2.5">
                    <strong className="text-[var(--color-text)]">Holding at profile baseline ({tdeeData.baselineTdee} kcal):</strong>{' '}
                    {tdeeData.holdingReason}.
                  </p>
                )}
              </div>

              {/* Transparent Formula Breakdown */}
              <details className="group border-t border-[var(--color-border)] pt-2.5">
                <summary className="cursor-pointer list-none flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] hover:text-[var(--color-text)] select-none">
                  <span>Algorithm Breakdown &amp; Confidence Factors</span>
                  <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-2.5 space-y-2 text-[11px] text-[var(--color-text-muted)] tabular-nums">
                  <div className="font-mono text-[11px] bg-[var(--color-surface-sunken)] p-2.5 rounded-xl border border-[var(--color-border)] text-[var(--color-text)]">
                    {tdeeData.rawEnergyBalanceTdee !== null ? (
                      <>
                        {tdeeData.avgDailyIntake} intake − ({tdeeData.energyBalanceOffsetKcal >= 0 ? '+' : ''}
                        {tdeeData.energyBalanceOffsetKcal} Δtissue) = <strong>{tdeeData.rawEnergyBalanceTdee}</strong> raw
                        <br />
                        Blend ({Math.round(tdeeData.blendWeight * 100)}% data + {Math.round((1 - tdeeData.blendWeight) * 100)}% baseline {tdeeData.baselineTdee}) →{' '}
                        <strong>{tdeeData.estimatedTdee} kcal</strong>
                      </>
                    ) : (
                      <>
                        Baseline (Mifflin-St Jeor): <strong>{tdeeData.baselineTdee} kcal</strong> · Window: {tdeeData.deltaDays}d ({tdeeData.totalDeltaKg >= 0 ? '+' : ''}{tdeeData.totalDeltaKg} kg)
                      </>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-0.5">
                    <div>
                      <div className="flex justify-between"><span>Weigh-ins</span><span>{Math.round(tdeeData.factors.weighInDensity * 100)}%</span></div>
                      <div className="h-1.5 rounded-full bg-[var(--color-surface-sunken)] mt-1 overflow-hidden">
                        <div className="h-full bg-[var(--color-accent)]" style={{ width: `${Math.round(tdeeData.factors.weighInDensity * 100)}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between"><span>Food logs</span><span>{Math.round(tdeeData.factors.foodLoggingConsistency * 100)}%</span></div>
                      <div className="h-1.5 rounded-full bg-[var(--color-surface-sunken)] mt-1 overflow-hidden">
                        <div className="h-full bg-[var(--color-accent)]" style={{ width: `${Math.round(tdeeData.factors.foodLoggingConsistency * 100)}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between"><span>Span</span><span>{Math.round(tdeeData.factors.spanCoverage * 100)}%</span></div>
                      <div className="h-1.5 rounded-full bg-[var(--color-surface-sunken)] mt-1 overflow-hidden">
                        <div className="h-full bg-[var(--color-accent)]" style={{ width: `${Math.round(tdeeData.factors.spanCoverage * 100)}%` }} />
                      </div>
                    </div>
                  </div>
                  {(tdeeData.excludedPartialDaysCount || 0) > 0 && (
                    <p className="text-[11px] text-[var(--color-text-subtle)]">
                      {tdeeData.excludedPartialDaysCount} partial low-calorie day(s) excluded automatically.
                    </p>
                  )}
                </div>
              </details>
            </section>

            <ChartCard
              title="Expenditure Over Time"
              subtitle="Causal 21-day rolling adaptive TDEE trajectory"
              legend={[{ label: 'Est. TDEE', color: 'var(--color-accent)', swatch: 'line' }]}
            >
              {(expanded) => (
                <TrendChart
                  title="Adaptive Expenditure History"
                  data={expenditureHistory.map((pt) => ({
                    xLabel: pt.xLabel,
                    primaryValue: pt.estimatedTdee,
                    unit: 'kcal',
                  }))}
                  primaryLabel="TDEE"
                  emptyMessage="Log 4+ weigh-ins across multiple days to plot TDEE history."
                  height={expanded ? 320 : 175}
                  expanded={expanded}
                />
              )}
            </ChartCard>
          </div>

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
