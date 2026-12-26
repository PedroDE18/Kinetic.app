import { useMemo, useState } from 'react';
import { Calendar, Target } from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import {
  AdaptiveTDEEResult,
  calculateWeightTrend,
  calculateWeightTrendProjection,
  formatWeight,
  getLocalDateString,
} from '../../utils/engine';
import { filterByDateRange, ProgressTimeRange } from '../../utils/progressAnalytics';
import { ChartCard, ChartLegendItem } from '../common/charts/ChartCard';
import { NumericInput } from '../common/NumericInput';

interface WeightTrajectoryCardProps {
  tdeeData: AdaptiveTDEEResult;
  globalRange: ProgressTimeRange;
  onOpenWeighInModal: () => void;
}

const HORIZONS = [4, 8, 12, 24] as const;

export function WeightTrajectoryCard({
  tdeeData,
  globalRange,
  onOpenWeighInModal,
}: WeightTrajectoryCardProps) {
  const { state, updateProfile } = useFitness();
  const { weights, profile } = state;

  const [horizonWeeks, setHorizonWeeks] = useState<(typeof HORIZONS)[number]>(12);
  const [showOriginalPlan, setShowOriginalPlan] = useState(true);
  const [showInferred, setShowInferred] = useState(false);
  const [showLogged, setShowLogged] = useState(false);
  const [showCone, setShowCone] = useState(false);
  const [editingGoal, setEditingGoal] = useState(false);

  const todayStr = getLocalDateString();
  const todayMs = new Date(`${todayStr}T12:00:00`).getTime();
  const DAY_MS = 86_400_000;

  const fullTrend = useMemo(() => calculateWeightTrend(weights), [weights]);
  const historyPoints = useMemo(
    () => filterByDateRange(fullTrend, (p) => p.date, globalRange, todayStr),
    [fullTrend, globalRange, todayStr]
  );

  const latestTrend = fullTrend[fullTrend.length - 1];
  const currentTrendKg = latestTrend?.trendWeightKg ?? profile.weightKg ?? 0;
  const targetWeightKg = profile.targetWeightKg ?? (currentTrendKg > 0 ? Number((currentTrendKg - 4).toFixed(1)) : 70);

  // Resolve goalStartDate (profile override -> earliest weigh-in in history -> profile.startDate -> today)
  const resolvedGoalStartDate =
    profile.goalStartDate ||
    historyPoints[0]?.date ||
    fullTrend[0]?.date ||
    profile.startDate ||
    todayStr;

  const goalAnchorWeightKg = useMemo(() => {
    if (profile.goalStartWeightKg && profile.goalStartWeightKg > 25) return profile.goalStartWeightKg;
    if (fullTrend.length === 0) return currentTrendKg;
    const onOrAfter = fullTrend.find((p) => p.date >= resolvedGoalStartDate);
    return (onOrAfter || fullTrend[0]).trendWeightKg;
  }, [profile.goalStartWeightKg, fullTrend, resolvedGoalStartDate, currentTrendKg]);

  // Expected daily rate (kg/day) from profile goal
  const plannedDailyRateKg = useMemo(() => {
    if (Number.isFinite(profile.targetRateKgPerWeek) && profile.targetRateKgPerWeek !== 0) {
      return profile.targetRateKgPerWeek / 7;
    }
    const deltaKcal = (profile.targets?.calories || tdeeData.estimatedTdee) - tdeeData.estimatedTdee;
    return deltaKcal / 7700;
  }, [profile.targetRateKgPerWeek, profile.targets?.calories, tdeeData.estimatedTdee]);

  // Expected weight today along the original plan started on goalStartDate
  const goalStartMs = new Date(`${resolvedGoalStartDate}T12:00:00`).getTime();
  const daysSinceGoalStart = Math.max(0, Math.round((todayMs - goalStartMs) / DAY_MS));
  const expectedWeightTodayKg = useMemo(() => {
    if (!currentTrendKg) return 0;
    const raw = goalAnchorWeightKg + plannedDailyRateKg * daysSinceGoalStart;
    // Clamp so expected line stops once it reaches targetWeightKg
    if (plannedDailyRateKg < 0) return Math.max(targetWeightKg, Number(raw.toFixed(2)));
    if (plannedDailyRateKg > 0) return Math.min(targetWeightKg, Number(raw.toFixed(2)));
    return Number(goalAnchorWeightKg.toFixed(2));
  }, [goalAnchorWeightKg, plannedDailyRateKg, daysSinceGoalStart, targetWeightKg, currentTrendKg]);

  const planDeviationKg = Number((currentTrendKg - expectedWeightTodayKg).toFixed(2));

  // Forward "Restart From Today" target projection
  const restartTodayProj = useMemo(() => {
    if (!currentTrendKg) return null;
    const balanceKcal = (profile.targets?.calories || tdeeData.estimatedTdee) - tdeeData.estimatedTdee;
    return calculateWeightTrendProjection(
      currentTrendKg,
      targetWeightKg,
      profile.targetRateKgPerWeek,
      balanceKcal,
      todayStr,
      horizonWeeks
    );
  }, [currentTrendKg, targetWeightKg, profile.targetRateKgPerWeek, profile.targets?.calories, tdeeData.estimatedTdee, todayStr, horizonWeeks]);

  const canShowInferred =
    tdeeData.status === 'updating' && typeof tdeeData.inferredActualIntake === 'number';
  const inferredProj = useMemo(() => {
    if (!currentTrendKg || !canShowInferred || !tdeeData.inferredActualIntake) return null;
    const balanceKcal = tdeeData.inferredActualIntake - tdeeData.estimatedTdee;
    return calculateWeightTrendProjection(
      currentTrendKg,
      targetWeightKg,
      0,
      balanceKcal,
      todayStr,
      horizonWeeks
    );
  }, [currentTrendKg, canShowInferred, tdeeData.inferredActualIntake, tdeeData.estimatedTdee, targetWeightKg, todayStr, horizonWeeks]);

  const canShowLogged = tdeeData.loggedDaysCount >= 3 && tdeeData.avgDailyIntake > 0;
  const loggedProj = useMemo(() => {
    if (!currentTrendKg || !canShowLogged) return null;
    const balanceKcal = tdeeData.avgDailyIntake - tdeeData.estimatedTdee;
    return calculateWeightTrendProjection(
      currentTrendKg,
      targetWeightKg,
      0,
      balanceKcal,
      todayStr,
      horizonWeeks
    );
  }, [currentTrendKg, canShowLogged, tdeeData.avgDailyIntake, tdeeData.estimatedTdee, targetWeightKg, todayStr, horizonWeeks]);

  const legend: ChartLegendItem[] = [
    { label: 'EWMA Trend', color: 'var(--color-accent)', swatch: 'line' },
    { label: 'Restart From Today', color: 'var(--color-accent)', dashed: true, swatch: 'line' },
    ...(showOriginalPlan
      ? [{ label: `Plan (${resolvedGoalStartDate.slice(5)})`, color: 'var(--color-text-muted)', dashed: true, swatch: 'line' as const }]
      : []),
    ...(showInferred && canShowInferred
      ? [{ label: `Inferred (${tdeeData.inferredActualIntake} kcal)`, color: '#d97706', swatch: 'line' as const }]
      : []),
    ...(showLogged && canShowLogged
      ? [{ label: `Logged (${tdeeData.avgDailyIntake} kcal)`, color: '#0284c7', swatch: 'line' as const }]
      : []),
  ];

  const renderUnifiedSvg = (expanded: boolean) => {
    if (fullTrend.length === 0 || !restartTodayProj) {
      return (
        <div className="h-44 flex flex-col items-center justify-center gap-2 rounded-2xl bg-[var(--color-surface-sunken)] border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-subtle)] px-4 text-center">
          <span>Record your first weigh-in to unlock the unified weight &amp; goal trajectory.</span>
          <button
            type="button"
            onClick={onOpenWeighInModal}
            className="px-3 py-1.5 rounded-xl bg-[var(--color-accent)] text-[var(--color-on-accent)] font-bold text-xs"
          >
            + Record Weigh-in
          </button>
        </div>
      );
    }

    const width = expanded ? 820 : 560;
    const height = expanded ? 330 : 210;
    const padLeft = 46;
    const padRight = 18;
    const padTop = 18;
    const padBottom = 30;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    // X-axis spans from earliest visible history point (or goalStartDate if close) to today + horizonWeeks
    const histPts = historyPoints.length > 0 ? historyPoints : fullTrend.slice(-14);
    const minHistMs = new Date(`${histPts[0].date}T12:00:00`).getTime();
    const minX = showOriginalPlan ? Math.min(minHistMs, Math.max(goalStartMs, minHistMs - 14 * DAY_MS)) : minHistMs;
    const maxX = todayMs + horizonWeeks * 7 * DAY_MS;
    const xSpan = Math.max(DAY_MS, maxX - minX);
    const xOf = (ms: number) => padLeft + ((ms - minX) / xSpan) * innerW;

    // Collect Y values across active layers
    const yVals: number[] = [
      ...histPts.flatMap((p) => [p.trendWeightKg, p.actualWeightKg]),
      ...restartTodayProj.projectionPoints.map((p) => p.medianKg),
      targetWeightKg,
    ];
    if (showOriginalPlan) yVals.push(goalAnchorWeightKg, expectedWeightTodayKg);
    if (showCone) {
      for (const p of restartTodayProj.projectionPoints) {
        yVals.push(p.conservativeKg, p.aggressiveKg);
      }
    }
    if (showInferred && inferredProj) {
      yVals.push(...inferredProj.projectionPoints.map((p) => p.medianKg));
    }
    if (showLogged && loggedProj) {
      yVals.push(...loggedProj.projectionPoints.map((p) => p.medianKg));
    }

    const rawMinY = Math.min(...yVals);
    const rawMaxY = Math.max(...yVals);
    const padY = Math.max(0.6, (rawMaxY - rawMinY) * 0.12);
    const minY = rawMinY - padY;
    const maxY = rawMaxY + padY;
    const ySpan = maxY - minY || 1;
    const yOf = (kg: number) => padTop + innerH - ((kg - minY) / ySpan) * innerH;

    const todayX = xOf(todayMs);
    const goalStartX = xOf(Math.max(minX, Math.min(todayMs, goalStartMs)));

    const histPath = histPts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(new Date(`${p.date}T12:00:00`).getTime()).toFixed(1)} ${yOf(p.trendWeightKg).toFixed(1)}`)
      .join(' ');

    const toProjPath = (pts: typeof restartTodayProj.projectionPoints) =>
      pts
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(todayMs + p.weeksFromNow * 7 * DAY_MS).toFixed(1)} ${yOf(p.medianKg).toFixed(1)}`)
        .join(' ');

    const restartPath = toProjPath(restartTodayProj.projectionPoints);
    const inferredPath = showInferred && inferredProj ? toProjPath(inferredProj.projectionPoints) : '';
    const loggedPath = showLogged && loggedProj ? toProjPath(loggedProj.projectionPoints) : '';

    const conePolygon = showCone
      ? [
          ...restartTodayProj.projectionPoints.map(
            (p) => `${xOf(todayMs + p.weeksFromNow * 7 * DAY_MS).toFixed(1)},${yOf(Math.max(p.conservativeKg, p.aggressiveKg)).toFixed(1)}`
          ),
          ...[...restartTodayProj.projectionPoints]
            .reverse()
            .map((p) => `${xOf(todayMs + p.weeksFromNow * 7 * DAY_MS).toFixed(1)},${yOf(Math.min(p.conservativeKg, p.aggressiveKg)).toFixed(1)}`),
        ].join(' ')
      : '';

    const yTicks = [minY, (minY + maxY) / 2, maxY];

    return (
      <svg
        role="img"
        aria-label="Unified body weight history, goal plan, and forward projection"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-auto max-h-[60vh] block overflow-visible"
      >
        {/* Horizontal gridlines */}
        {yTicks.map((t, i) => (
          <g key={i}>
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={yOf(t)}
              y2={yOf(t)}
              stroke="var(--color-border)"
              strokeWidth="1"
              strokeDasharray="2 3"
              opacity={0.6}
            />
            <text
              x={padLeft - 6}
              y={yOf(t) + 4}
              textAnchor="end"
              fontSize="11"
              fill="var(--color-text-subtle)"
              className="tabular-nums"
            >
              {t.toFixed(1)}
            </text>
          </g>
        ))}

        {/* Target weight horizontal guideline */}
        <line
          x1={padLeft}
          x2={width - padRight}
          y1={yOf(targetWeightKg)}
          y2={yOf(targetWeightKg)}
          stroke="var(--color-accent)"
          strokeWidth="1"
          strokeDasharray="3 4"
          opacity={0.4}
        />
        <text
          x={width - padRight}
          y={Math.max(12, yOf(targetWeightKg) - 5)}
          textAnchor="end"
          fontSize="11"
          fontWeight="700"
          fill="var(--color-text-muted)"
          className="tabular-nums"
        >
          Goal {targetWeightKg} kg
        </text>

        {/* Vertical divider at Today */}
        <line
          x1={todayX}
          x2={todayX}
          y1={padTop}
          y2={height - padBottom}
          stroke="var(--color-text-muted)"
          strokeWidth="1"
          strokeDasharray="3 3"
          opacity={0.65}
        />
        <text
          x={todayX}
          y={height - 10}
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill="var(--color-text)"
        >
          Today
        </text>

        {/* Endpoint date labels */}
        <text x={padLeft} y={height - 10} textAnchor="start" fontSize="11" fill="var(--color-text-subtle)" className="tabular-nums">
          {histPts[0].date.slice(5)}
        </text>
        <text x={width - padRight} y={height - 10} textAnchor="end" fontSize="11" fill="var(--color-text-subtle)" className="tabular-nums">
          +{horizonWeeks}W
        </text>

        {/* Optional p10–p90 Uncertainty Cone */}
        {conePolygon && (
          <polygon points={conePolygon} fill="var(--color-accent)" opacity={0.11} />
        )}

        {/* Original Goal Plan line from goalStartDate -> Today */}
        {showOriginalPlan && daysSinceGoalStart > 0 && (
          <g>
            <line
              x1={goalStartX}
              y1={yOf(goalAnchorWeightKg)}
              x2={todayX}
              y2={yOf(expectedWeightTodayKg)}
              stroke="var(--color-text-muted)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              opacity={0.85}
            />
            <circle cx={goalStartX} cy={yOf(goalAnchorWeightKg)} r="3.5" fill="var(--color-text-muted)" />
          </g>
        )}

        {/* Raw scale dots */}
        {histPts.map((p) => (
          <circle
            key={p.date}
            cx={xOf(new Date(`${p.date}T12:00:00`).getTime())}
            cy={yOf(p.actualWeightKg)}
            r="2.4"
            fill="var(--color-text-subtle)"
            opacity={0.55}
          />
        ))}

        {/* Historical EWMA Trend line */}
        <path d={histPath} fill="none" stroke="var(--color-accent)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />

        {/* Restart From Today forward trajectory */}
        <path d={restartPath} fill="none" stroke="var(--color-accent)" strokeWidth="2" strokeDasharray="6 4" strokeLinecap="round" />

        {/* Optional Inferred & Logged trajectories */}
        {inferredPath && (
          <path d={inferredPath} fill="none" stroke="#d97706" strokeWidth="1.8" strokeLinecap="round" />
        )}
        {loggedPath && (
          <path d={loggedPath} fill="none" stroke="#0284c7" strokeWidth="1.8" strokeLinecap="round" />
        )}

        {/* Today live anchor dot */}
        <circle cx={todayX} cy={yOf(currentTrendKg)} r="4.5" fill="var(--color-accent)" stroke="var(--color-surface)" strokeWidth="2" />
      </svg>
    );
  };

  return (
    <ChartCard
      title="Weight Projection & Goal Trajectory"
      subtitle={
        latestTrend
          ? `${formatWeight(currentTrendKg, profile.unitSystem)} trend · ${
              planDeviationKg === 0
                ? 'On plan'
                : `${planDeviationKg > 0 ? `+${planDeviationKg}` : planDeviationKg} kg vs plan since ${resolvedGoalStartDate.slice(5)}`
            }`
          : 'Unified history, goal plan, and forward projection'
      }
      rightBadge={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setEditingGoal((v) => !v)}
            className="min-h-[30px] px-2.5 py-1 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[11px] font-semibold text-[var(--color-text)] inline-flex items-center gap-1"
          >
            <Target className="w-3 h-3 text-[var(--color-accent)]" />
            <span>Goal</span>
          </button>
          <button
            type="button"
            onClick={onOpenWeighInModal}
            className="min-h-[30px] px-2.5 py-1 rounded-xl bg-[var(--color-accent)] text-[var(--color-on-accent)] text-[11px] font-bold"
          >
            + Weigh-in
          </button>
        </div>
      }
      legend={legend}
      footer={
        restartTodayProj ? (
          <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
            <span>
              Restarting today at <strong className="text-[var(--color-text)]">{profile.targets.calories} kcal/d</strong> →{' '}
              <strong className="text-[var(--color-text)]">
                {formatWeight(restartTodayProj.projectionPoints[restartTodayProj.projectionPoints.length - 1]?.medianKg ?? currentTrendKg, profile.unitSystem)}
              </strong>{' '}
              in {horizonWeeks}w
            </span>
            {restartTodayProj.estimatedArrivalDate && (
              <span>
                Est. target date: <strong className="text-[var(--color-text)]">{restartTodayProj.estimatedArrivalDate}</strong>
              </span>
            )}
          </div>
        ) : undefined
      }
    >
      {(expanded) => (
        <div className="space-y-3">
          {/* Inline Goal Start Date & Target Weight Editor */}
          {editingGoal && (
            <div className="p-3 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-[var(--color-text-muted)] flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> Goal Start Date
                </span>
                <input
                  type="date"
                  value={resolvedGoalStartDate}
                  max={todayStr}
                  onChange={(e) => updateProfile({ goalStartDate: e.target.value })}
                  className="w-full min-h-[38px] px-2.5 py-1 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs text-[var(--color-text)]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-[var(--color-text-muted)] block">Target Weight (kg)</span>
                <NumericInput
                  min={35}
                  max={250}
                  fallback={70}
                  value={targetWeightKg}
                  onCommit={(v) => updateProfile({ targetWeightKg: v })}
                  className="w-full min-h-[38px] px-2.5 py-1 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-text)]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-[var(--color-text-muted)] block">Target Rate (kg/wk)</span>
                <NumericInput
                  min={-1.5}
                  max={1.0}
                  fallback={-0.35}
                  value={profile.targetRateKgPerWeek}
                  onCommit={(v) => updateProfile({ targetRateKgPerWeek: v })}
                  className="w-full min-h-[38px] px-2.5 py-1 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-text)]"
                />
              </label>
            </div>
          )}

          {/* Horizon Selector + Layer Toggle Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowOriginalPlan((v) => !v)}
                aria-pressed={showOriginalPlan}
                className={`min-h-[30px] px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors ${
                  showOriginalPlan
                    ? 'bg-[var(--color-surface-raised)] border-[var(--color-accent)]/50 text-[var(--color-text)]'
                    : 'bg-[var(--color-surface-sunken)] border-[var(--color-border)] text-[var(--color-text-subtle)]'
                }`}
              >
                Plan
              </button>
              <button
                type="button"
                disabled={!canShowInferred}
                onClick={() => setShowInferred((v) => !v)}
                aria-pressed={showInferred && canShowInferred}
                title={canShowInferred ? 'Show trajectory at inferred actual intake' : 'Holding: need 3+ weigh-ins & 3+ food days'}
                className={`min-h-[30px] px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors disabled:opacity-40 ${
                  showInferred && canShowInferred
                    ? 'bg-[var(--color-surface-raised)] border-amber-500/70 text-[var(--color-text)]'
                    : 'bg-[var(--color-surface-sunken)] border-[var(--color-border)] text-[var(--color-text-subtle)]'
                }`}
              >
                Inferred{canShowInferred ? ` (${tdeeData.inferredActualIntake})` : ' (Holding)'}
              </button>
              <button
                type="button"
                disabled={!canShowLogged}
                onClick={() => setShowLogged((v) => !v)}
                aria-pressed={showLogged && canShowLogged}
                className={`min-h-[30px] px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors disabled:opacity-40 ${
                  showLogged && canShowLogged
                    ? 'bg-[var(--color-surface-raised)] border-sky-500/70 text-[var(--color-text)]'
                    : 'bg-[var(--color-surface-sunken)] border-[var(--color-border)] text-[var(--color-text-subtle)]'
                }`}
              >
                Logged{canShowLogged ? ` (${tdeeData.avgDailyIntake})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setShowCone((v) => !v)}
                aria-pressed={showCone}
                className={`min-h-[30px] px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors ${
                  showCone
                    ? 'bg-[var(--color-surface-raised)] border-[var(--color-accent)]/50 text-[var(--color-text)]'
                    : 'bg-[var(--color-surface-sunken)] border-[var(--color-border)] text-[var(--color-text-subtle)]'
                }`}
              >
                p10–p90
              </button>
            </div>

            <div className="flex bg-[var(--color-surface-sunken)] rounded-xl p-0.5 border border-[var(--color-border)] text-[11px] font-bold">
              {HORIZONS.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setHorizonWeeks(w)}
                  className={`min-h-[28px] px-2 py-0.5 rounded-lg transition-all ${
                    horizonWeeks === w
                      ? 'bg-[var(--color-surface-raised)] text-[var(--color-accent)] shadow-xs'
                      : 'text-[var(--color-text-subtle)]'
                  }`}
                >
                  {w}W
                </button>
              ))}
            </div>
          </div>

          {renderUnifiedSvg(expanded)}
        </div>
      )}
    </ChartCard>
  );
}
