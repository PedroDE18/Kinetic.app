import {
  WeightRecord,
  LoggedFood,
  UnitSystem,
  CompletedWorkout,
  CardioSession,
  CardioActivityType,
  SetType,
  WeightProjectionPoint,
  WeightTrendProjection,
} from '../types';

export interface SmoothedWeightPoint {
  date: string;
  actualWeightKg: number;
  trendWeightKg: number;
  waistCm?: number;
}

/**
 * Exponentially Weighted Moving Average (EWMA) weight smoothing.
 * Filters short-term fluid/sodium fluctuations while tracking genuine mass shifts.
 * alpha = 0.15 gives a half-life of ~4.3 days, optimal for human body weight dynamics.
 */
export function calculateWeightTrend(
  records: WeightRecord[],
  alpha = 0.15
): SmoothedWeightPoint[] {
  if (!records || records.length === 0) return [];

  // Sort chronologically ascending
  const sorted = [...records].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  let currentTrend = sorted[0].weightKg;

  return sorted.map((rec) => {
    currentTrend = alpha * rec.weightKg + (1 - alpha) * currentTrend;
    return {
      date: rec.date,
      actualWeightKg: Number(rec.weightKg.toFixed(2)),
      trendWeightKg: Number(currentTrend.toFixed(2)),
      waistCm: rec.waistCm,
    };
  });
}

/**
 * Deterministic Adaptive TDEE (Total Daily Energy Expenditure) calculation.
 * Energy balance: 1 kg tissue ≈ 7700 kcal (3500 kcal/lb).
 * Expenditure = Intake - (Weight Trend Delta * 7700 / deltaDays)
 */
export interface AdaptiveTDEEResult {
  estimatedTdee: number;
  inferredActualIntake?: number;
  confidenceScore: number; // 0.0 - 1.0
  avgDailyIntake: number;
  avgProteinIntake: number;
  weeklyTrendDeltaKg: number;
  loggedDaysCount: number;
  excludedPartialDaysCount?: number;
  weighInCount: number;
  isConfident: boolean;
  // MacroFactor-style transparency fields (v3.2)
  status: 'updating' | 'holding';
  holdingReason?: string;
  baselineTdee: number;
  rawEnergyBalanceTdee: number | null;
  deltaDays: number;
  totalDeltaKg: number;
  energyBalanceOffsetKcal: number;
  blendWeight: number;
  factors: {
    weighInDensity: number;
    foodLoggingConsistency: number;
    spanCoverage: number;
  };
}

export function calculateAdaptiveTDEE(
  weights: WeightRecord[],
  loggedFoods: LoggedFood[],
  windowDays = 21,
  baselineTdeeOverride?: number
): AdaptiveTDEEResult {
  // ---- Input sanitation: garbage in must not produce pseudoscience out ----
  // Implausible or malformed records are excluded from the ESTIMATE only;
  // nothing is deleted from the user's data.
  const nowMs = Date.now();
  const DAY_MS = 24 * 60 * 60 * 1000;
  const DATE_TOLERANCE_MS = DAY_MS; // ignore clock-skew at the day boundary
  const MIN_PLAUSIBLE_WEIGHT_KG = 25; // below this the scale is not weighing a human adult
  const MAX_PLAUSIBLE_WEIGHT_KG = 350;
  const MAX_PLAUSIBLE_ENTRY_CALORIES = 8000; // a single logged entry above this is a typo

  const isFiniteNum = (v: unknown): v is number =>
    typeof v === 'number' && Number.isFinite(v);

  const baselineTdee =
    isFiniteNum(baselineTdeeOverride) && baselineTdeeOverride >= 1300 && baselineTdeeOverride <= 4500
      ? Math.round(baselineTdeeOverride)
      : 2400;

  const validWeights = (weights || []).filter((w) => {
    if (!w || typeof w !== 'object') return false;
    if (!isFiniteNum(w.weightKg) || w.weightKg < MIN_PLAUSIBLE_WEIGHT_KG || w.weightKg > MAX_PLAUSIBLE_WEIGHT_KG) {
      return false;
    }
    const t = new Date(w.date).getTime();
    return isFiniteNum(t) && t <= nowMs + DATE_TOLERANCE_MS;
  });

  const validFoods = (loggedFoods || []).filter((f) => {
    if (!f || typeof f !== 'object') return false;
    if (!isFiniteNum(f.calories) || f.calories < 0 || f.calories > MAX_PLAUSIBLE_ENTRY_CALORIES) {
      return false;
    }
    if (!isFiniteNum(f.protein) || f.protein < 0) return false;
    return isFiniteNum(new Date(f.loggedAt).getTime());
  });

  const trend = calculateWeightTrend(validWeights);
  if (trend.length < 3) {
    return {
      estimatedTdee: baselineTdee,
      inferredActualIntake: undefined,
      confidenceScore: 0.2,
      avgDailyIntake: 0,
      avgProteinIntake: 0,
      weeklyTrendDeltaKg: 0,
      loggedDaysCount: 0,
      weighInCount: trend.length,
      isConfident: false,
      status: 'holding',
      holdingReason: `Need at least 3 weigh-ins (${trend.length}/3 logged)`,
      baselineTdee,
      rawEnergyBalanceTdee: null,
      deltaDays: 0,
      totalDeltaKg: 0,
      energyBalanceOffsetKcal: 0,
      blendWeight: 0,
      factors: {
        weighInDensity: Number((trend.length / 7).toFixed(2)),
        foodLoggingConsistency: 0,
        spanCoverage: 0,
      },
    };
  }

  const cutoffTime = nowMs - windowDays * DAY_MS;

  const windowTrend = trend.filter((t) => new Date(t.date).getTime() >= cutoffTime);
  const effectiveTrend = windowTrend.length >= 3 ? windowTrend : trend.slice(-14);

  const windowFoods = validFoods.filter(
    (f) => new Date(f.loggedAt).getTime() >= cutoffTime
  );
  const effectiveFoods = windowFoods.length > 0 ? windowFoods : validFoods;

  // Aggregate daily intake
  const dailyIntakeMap: Record<string, { cals: number; protein: number }> = {};
  effectiveFoods.forEach((item) => {
    const day = item.loggedAt.split('T')[0];
    if (!dailyIntakeMap[day]) {
      dailyIntakeMap[day] = { cals: 0, protein: 0 };
    }
    dailyIntakeMap[day].cals += item.calories;
    dailyIntakeMap[day].protein += item.protein;
  });

  const loggedDays = Object.values(dailyIntakeMap);
  const MIN_COMPLETE_DAY_KCAL = 1000;
  const plausibleDays = loggedDays.filter((d) => d.cals >= MIN_COMPLETE_DAY_KCAL);
  let partialThreshold = MIN_COMPLETE_DAY_KCAL;
  if (plausibleDays.length >= 3) {
    const sortedCals = plausibleDays.map((d) => d.cals).sort((a, b) => a - b);
    const mid = Math.floor(sortedCals.length / 2);
    const medianCals =
      sortedCals.length % 2 === 1 ? sortedCals[mid] : (sortedCals[mid - 1] + sortedCals[mid]) / 2;
    partialThreshold = Math.max(MIN_COMPLETE_DAY_KCAL, medianCals * 0.5);
  }
  const completeDays = loggedDays.filter((d) => d.cals >= partialThreshold);
  const excludedPartialDaysCount = loggedDays.length - completeDays.length;
  const loggedDaysCount = completeDays.length;
  const weighInCount = effectiveTrend.length;

  // Confidence calculation based on consistency over the window
  const foodLoggingFactor = Math.min(loggedDaysCount / Math.max(windowDays * 0.6, 7), 1.0);
  const weighInFactor = Math.min(weighInCount / Math.max(windowDays * 0.5, 7), 1.0);
  const confidenceScore = Number(((foodLoggingFactor * 0.6 + weighInFactor * 0.4)).toFixed(2));

  const totalCalories = completeDays.reduce((sum, d) => sum + d.cals, 0);
  const totalProtein = completeDays.reduce((sum, d) => sum + d.protein, 0);
  const avgDailyIntake = loggedDaysCount > 0 ? Math.round(totalCalories / loggedDaysCount) : 0;
  const avgProteinIntake = loggedDaysCount > 0 ? Math.round(totalProtein / loggedDaysCount) : 0;

  // Weight Trend Rate of Change
  const firstPoint = effectiveTrend[0];
  const lastPoint = effectiveTrend[effectiveTrend.length - 1];
  const deltaDays = Math.max(
    1,
    (new Date(lastPoint.date).getTime() - new Date(firstPoint.date).getTime()) /
      (1000 * 60 * 60 * 24)
  );

  const totalDeltaKg = Number((lastPoint.trendWeightKg - firstPoint.trendWeightKg).toFixed(3));
  const dailyWeightChangeKg = totalDeltaKg / deltaDays;
  const weeklyTrendDeltaKg = Number((dailyWeightChangeKg * 7).toFixed(2));

  // Physiological TDEE equation (anchor at baseline when zero complete food days exist)
  // Tissue deficit/surplus: 1 kg ~= 7700 kcal
  const energyBalanceOffset = dailyWeightChangeKg * 7700;
  const rawEnergyBalanceTdee =
    loggedDaysCount > 0 ? Math.round(avgDailyIntake - energyBalanceOffset) : null;
  const calculatedTdee = rawEnergyBalanceTdee ?? baselineTdee;

  // Short observation windows cannot support confident energy estimates: a few
  // weigh-ins separated by a single day can swing the trend wildly. Dampen the
  // consistency-based confidence by the observed span (full strength from 7+ days).
  const spanFactor = Math.min(1, Math.max(0.35, deltaDays / 7));
  const effectiveConfidence = confidenceScore * spanFactor;

  const blendedTdee = calculatedTdee * effectiveConfidence + baselineTdee * (1 - effectiveConfidence);

  // Clamp within realistic human physiological bounds
  const clampedTdee = Math.round(Math.min(Math.max(blendedTdee, 1300), 4500));

  const isUpdating = loggedDaysCount >= 3 && weighInCount >= 3;
  const holdingReason =
    !isUpdating
      ? loggedDaysCount < 3
        ? `Need at least 3 complete food days (${loggedDaysCount}/3 logged)`
        : `Need at least 3 weigh-ins (${weighInCount}/3 logged)`
      : undefined;

  // Inferred actual caloric intake derived from weight rate of change (7700 kcal/kg)
  const inferredActualIntake = Math.round(
    Math.min(Math.max(clampedTdee + energyBalanceOffset, 1200), 5500)
  );

  return {
    estimatedTdee: clampedTdee,
    inferredActualIntake,
    confidenceScore: Number(effectiveConfidence.toFixed(2)),
    avgDailyIntake,
    avgProteinIntake,
    weeklyTrendDeltaKg,
    loggedDaysCount,
    excludedPartialDaysCount,
    weighInCount,
    isConfident: effectiveConfidence >= 0.65,
    status: isUpdating ? 'updating' : 'holding',
    holdingReason,
    baselineTdee,
    rawEnergyBalanceTdee,
    deltaDays: Math.round(deltaDays),
    totalDeltaKg: Number(totalDeltaKg.toFixed(2)),
    energyBalanceOffsetKcal: Math.round(energyBalanceOffset),
    blendWeight: Number(effectiveConfidence.toFixed(2)),
    factors: {
      weighInDensity: Number(weighInFactor.toFixed(2)),
      foodLoggingConsistency: Number(foodLoggingFactor.toFixed(2)),
      spanCoverage: Number(spanFactor.toFixed(2)),
    },
  };
}

export interface ExpenditureHistoryPoint {
  date: string;
  xLabel: string;
  estimatedTdee: number;
  inferredIntake: number;
  status: 'updating' | 'holding';
}

/**
 * Causal rolling expenditure trajectory (MacroFactor-style expenditure over time)
 * sampled weekly across available weigh-in history.
 */
export function calculateExpenditureHistory(
  weights: WeightRecord[],
  loggedFoods: LoggedFood[],
  baselineTdee = 2400,
  maxPoints = 16
): ExpenditureHistoryPoint[] {
  const trend = calculateWeightTrend(weights);
  if (trend.length < 4) return [];

  const sorted = [...trend].sort((a, b) => a.date.localeCompare(b.date));
  const step = Math.max(1, Math.floor(sorted.length / maxPoints));
  const out: ExpenditureHistoryPoint[] = [];

  for (let i = 3; i < sorted.length; i += step) {
    const endDate = sorted[i].date;
    const endMs = new Date(`${endDate}T23:59:59`).getTime();
    const startMs = endMs - 21 * 86_400_000;
    const subWeights = weights.filter((w) => {
      const t = new Date(w.date).getTime();
      return t >= startMs && t <= endMs;
    });
    const subFoods = loggedFoods.filter((f) => {
      const t = new Date(f.loggedAt).getTime();
      return t >= startMs && t <= endMs;
    });
    if (subWeights.length < 3) continue;
    const est = calculateAdaptiveTDEE(subWeights, subFoods, 21, baselineTdee);
    out.push({
      date: endDate,
      xLabel: endDate.slice(5, 10),
      estimatedTdee: est.estimatedTdee,
      inferredIntake: est.inferredActualIntake ?? est.estimatedTdee,
      status: est.status,
    });
  }
  return out;
}

export interface WeeklyInferredIntakeEntry {
  weekStart: string;
  weekEnd: string;
  smaStartKg: number;
  smaEndKg: number;
  weeklyWeightDeltaKg: number;
  dailyBalanceKcal: number;
  inferredDailyIntakeKcal: number;
  loggedAvgKcal: number | null;
  mismatchKcal: number | null;
}

function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return utc.toISOString().split('T')[0];
}

/**
 * Estimates weekly actual caloric intake and daily surplus/deficit from the
 * 7-day moving average (SMA) evolution of body weight (1 kg ≈ 7700 kcal).
 */
export function calculateWeeklyInferredIntake(
  weights: WeightRecord[],
  loggedFoods: LoggedFood[],
  estimatedTdee: number,
  maxWeeks = 6
): WeeklyInferredIntakeEntry[] {
  if (!Number.isFinite(estimatedTdee) || estimatedTdee <= 0) return [];

  const dailyWeightTotals = new Map<string, { sum: number; count: number }>();
  for (const w of weights || []) {
    if (!w || typeof w.weightKg !== 'number' || !Number.isFinite(w.weightKg)) continue;
    if (w.weightKg < 25 || w.weightKg > 350) continue;
    const day = typeof w.date === 'string' ? w.date.split('T')[0] : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const prev = dailyWeightTotals.get(day) || { sum: 0, count: 0 };
    dailyWeightTotals.set(day, { sum: prev.sum + w.weightKg, count: prev.count + 1 });
  }

  const weightDays = Array.from(dailyWeightTotals.keys()).sort();
  if (weightDays.length < 2) return [];

  const dayAvgWeights = new Map<string, number>();
  for (const [day, agg] of dailyWeightTotals.entries()) {
    dayAvgWeights.set(day, agg.sum / agg.count);
  }

  const dailyFoodTotals = new Map<string, number>();
  for (const f of loggedFoods || []) {
    if (!f || typeof f.calories !== 'number' || !Number.isFinite(f.calories)) continue;
    if (f.calories < 0 || f.calories > 8000) continue;
    const day = typeof f.loggedAt === 'string' ? f.loggedAt.split('T')[0] : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    dailyFoodTotals.set(day, (dailyFoodTotals.get(day) || 0) + f.calories);
  }

  const windowSma = (endDay: string): number | null => {
    const startDay = shiftIsoDate(endDay, -6);
    let sum = 0;
    let count = 0;
    for (const [day, kg] of dayAvgWeights.entries()) {
      if (day >= startDay && day <= endDay) {
        sum += kg;
        count++;
      }
    }
    return count > 0 ? sum / count : null;
  };

  const earliestDate = weightDays[0];
  const latestDate = weightDays[weightDays.length - 1];
  const results: WeeklyInferredIntakeEntry[] = [];

  for (let w = 0; w < maxWeeks; w++) {
    const weekEnd = shiftIsoDate(latestDate, -w * 7);
    const weekPrev = shiftIsoDate(weekEnd, -7);
    const weekStart = shiftIsoDate(weekEnd, -6);
    if (weekEnd < earliestDate) break;

    const smaEnd = windowSma(weekEnd);
    const smaStart = windowSma(weekPrev);
    if (smaEnd === null || smaStart === null) continue;

    const weeklyWeightDeltaKg = Number((smaEnd - smaStart).toFixed(2));
    const dailyBalanceKcal = Math.round((weeklyWeightDeltaKg * 7700) / 7);
    const inferredDailyIntakeKcal = Math.round(
      Math.min(Math.max(estimatedTdee + dailyBalanceKcal, 1200), 5500)
    );

    let foodSum = 0;
    let foodDaysCount = 0;
    for (const [day, kcal] of dailyFoodTotals.entries()) {
      if (day >= weekStart && day <= weekEnd && kcal >= 1000) {
        foodSum += kcal;
        foodDaysCount++;
      }
    }
    const loggedAvgKcal = foodDaysCount > 0 ? Math.round(foodSum / foodDaysCount) : null;
    const mismatchKcal = loggedAvgKcal !== null ? inferredDailyIntakeKcal - loggedAvgKcal : null;

    results.push({
      weekStart,
      weekEnd,
      smaStartKg: Number(smaStart.toFixed(2)),
      smaEndKg: Number(smaEnd.toFixed(2)),
      weeklyWeightDeltaKg,
      dailyBalanceKcal,
      inferredDailyIntakeKcal,
      loggedAvgKcal,
      mismatchKcal,
    });
  }

  return results;
}

/**
 * Bounded weekly target adjustment calculation.
 * Never adjusts by more than +/- 200 kcal/day in a single review.
 */
export function generateWeeklyAdjustmentProposal(
  currentTdee: number,
  currentTarget: number,
  targetRateKgPerWeek: number, // e.g. -0.4 kg/week
  confidenceScore: number
): {
  proposedTarget: number;
  adjustmentDelta: number;
  reason: string;
} {
  // Non-finite or corrupt inputs must never produce a target adjustment.
  const allFinite = [currentTdee, currentTarget, targetRateKgPerWeek].every(
    (n) => typeof n === 'number' && Number.isFinite(n)
  );
  if (!allFinite) {
    // When the current target itself is corrupt, fall back to the engine's
    // baseline instead of propagating non-finite numbers into the UI.
    const proposedTarget = Number.isFinite(currentTarget) && currentTarget > 0 ? currentTarget : 2400;
    return {
      proposedTarget,
      adjustmentDelta: 0,
      reason: 'Estimate data is not ready. Keep your current target for now.',
    };
  }
  const boundedConfidence = Math.min(1, Math.max(0, confidenceScore));

  if (boundedConfidence < 0.5) {
    return {
      proposedTarget: currentTarget,
      adjustmentDelta: 0,
      reason:
        'Insufficient logging consistency over the past 2 weeks. Maintain your current target until more data is logged.',
    };
  }

  // Energy deficit or surplus needed: e.g. -0.4 kg/week * 7700 kcal / 7 = -440 kcal/day
  const dailyEnergyOffset = (targetRateKgPerWeek * 7700) / 7;
  const theoreticalIdeal = Math.round(currentTdee + dailyEnergyOffset);

  // Compute delta and clamp with strict guardrails [-200, +200]
  let delta = theoreticalIdeal - currentTarget;
  if (delta > 200) delta = 200;
  if (delta < -200) delta = -200;

  // Round to nearest 25 kcal for clean nutrition numbers
  delta = Math.round(delta / 25) * 25;
  const proposedTarget = Math.round(currentTarget) + delta;

  let reason = `Based on your recent logged intake and trend weight change, your estimated expenditure is ${currentTdee} kcal. `;
  if (Math.abs(delta) < 25) {
    reason += `Your current intake of ${currentTarget} kcal is right on pace with your weekly goal. Target remains steady.`;
  } else if (delta > 0) {
    reason += `Your expenditure is higher than projected. Increasing your intake by +${delta} kcal/day will keep your rate of change sustainable.`;
  } else {
    reason += `Weight loss is tracking slightly slower than your target rate. Decreasing your target by ${delta} kcal/day will re-align your pace.`;
  }

  return {
    proposedTarget,
    adjustmentDelta: delta,
    reason,
  };
}

/**
 * 12-Week Forward Weight Projection Cone Engine.
 *
 * Models forward body mass trajectory based on thermodynamic energy balance:
 *   1 kg body mass ≈ 7700 kcal
 *   Weekly rate = (Daily Energy Balance * 7) / 7700 = Daily Energy Balance / 1100
 *
 * Generates median trajectory (p50) plus an expanding uncertainty envelope
 * (conservative p10 vs aggressive p90) accounting for adherence drift and metabolic adaptation.
 * Computes projected calendar date of arrival at target goal weight.
 */
export function calculateWeightTrendProjection(
  currentWeightKg: number,
  targetWeightKg?: number | null,
  weeklyRateKg?: number,
  dailyEnergyBalanceKcal?: number,
  referenceDate: Date | string = new Date(),
  weeksToProject = 12
): WeightTrendProjection {
  // Normalize referenceDate to a safe, valid Date object
  const refDateObj =
    typeof referenceDate === 'string'
      ? new Date(referenceDate.includes('T') ? referenceDate : `${referenceDate}T12:00:00`)
      : referenceDate instanceof Date && !isNaN(referenceDate.getTime())
      ? referenceDate
      : new Date();
  const baseTime = refDateObj.getTime();

  // Guard and clamp base parameters to biological reality
  const safeCurrentWeight =
    isFinite(currentWeightKg) && currentWeightKg > 20 && currentWeightKg < 350
      ? currentWeightKg
      : 75.0;

  // Rate resolution: prefer weeklyRateKg if valid non-zero, otherwise derive from energy balance
  let resolvedWeeklyRate = 0;
  if (typeof weeklyRateKg === 'number' && isFinite(weeklyRateKg) && Math.abs(weeklyRateKg) > 0.01) {
    resolvedWeeklyRate = weeklyRateKg;
  } else if (typeof dailyEnergyBalanceKcal === 'number' && isFinite(dailyEnergyBalanceKcal) && Math.abs(dailyEnergyBalanceKcal) > 10) {
    resolvedWeeklyRate = (dailyEnergyBalanceKcal * 7) / 7700;
  }
  // Clamp weekly rate to safe athletic bounds [-1.5, +1.5] kg/week
  resolvedWeeklyRate = Math.max(-1.5, Math.min(1.5, resolvedWeeklyRate));

  const resolvedEnergyBalance = typeof dailyEnergyBalanceKcal === 'number' && isFinite(dailyEnergyBalanceKcal)
    ? dailyEnergyBalanceKcal
    : Math.round((resolvedWeeklyRate * 7700) / 7);

  // Goal distance and direction
  const hasValidTarget =
    typeof targetWeightKg === 'number' &&
    isFinite(targetWeightKg) &&
    targetWeightKg > 20 &&
    targetWeightKg < 350;
  const deltaToGoal = hasValidTarget ? targetWeightKg - safeCurrentWeight : 0;
  const isGoalReached = hasValidTarget && Math.abs(deltaToGoal) <= 0.15;

  let isMovingTowardGoal = false;
  let estimatedArrivalDate: string | undefined = undefined;
  let daysToGoal: number | undefined = undefined;
  let weeksToGoal: number | undefined = undefined;

  if (hasValidTarget && !isGoalReached) {
    if ((deltaToGoal < 0 && resolvedWeeklyRate < -0.01) || (deltaToGoal > 0 && resolvedWeeklyRate > 0.01)) {
      isMovingTowardGoal = true;
      const dailyRate = Math.abs(resolvedWeeklyRate) / 7;
      const rawDays = Math.round(Math.abs(deltaToGoal) / dailyRate);
      daysToGoal = Math.max(1, Math.min(730, rawDays)); // Clamp to 2 years max
      weeksToGoal = Number((daysToGoal / 7).toFixed(1));

      const arrivalTimestamp = baseTime + daysToGoal * 86400000;
      estimatedArrivalDate = getLocalDateString(new Date(arrivalTimestamp));
    }
  } else if (isGoalReached) {
    daysToGoal = 0;
    weeksToGoal = 0;
    estimatedArrivalDate = getLocalDateString(refDateObj);
  }

  // Generate forward projection points
  const points: WeightProjectionPoint[] = [];
  const safeWeeks = Math.max(1, Math.min(24, weeksToProject));

  for (let w = 1; w <= safeWeeks; w++) {
    const daysFromNow = w * 7;
    const pointTimestamp = baseTime + daysFromNow * 86400000;
    const dateStr = getLocalDateString(new Date(pointTimestamp));

    // Dynamic adaptation attenuation: as deficit/surplus persists, rate attenuates slightly (~1.5% over 12 weeks)
    const attenuationFactor = 1 - 0.015 * (w / 12);
    const cumulativeDelta = resolvedWeeklyRate * w * attenuationFactor;
    const medianWeight = Number((safeCurrentWeight + cumulativeDelta).toFixed(2));

    // Brownian drift uncertainty cone: expands with sqrt(weeks) + adherence variance
    const sigma = Math.min(4.0, 0.25 * Math.sqrt(w) + 0.08 * Math.abs(resolvedWeeklyRate) * w);

    let conservativeKg: number;
    let aggressiveKg: number;

    if (resolvedWeeklyRate < 0) {
      // Cutting: conservative is slower loss (higher weight), aggressive is faster loss (lower weight)
      conservativeKg = Number(Math.max(25, medianWeight + sigma).toFixed(2));
      aggressiveKg = Number(Math.max(25, medianWeight - sigma).toFixed(2));
    } else if (resolvedWeeklyRate > 0) {
      // Bulking: conservative is slower gain (lower weight), aggressive is faster gain (higher weight)
      conservativeKg = Number(Math.max(25, medianWeight - sigma).toFixed(2));
      aggressiveKg = Number(Math.max(25, medianWeight + sigma).toFixed(2));
    } else {
      // Maintenance: symmetrical uncertainty
      conservativeKg = Number(Math.max(25, medianWeight + sigma).toFixed(2));
      aggressiveKg = Number(Math.max(25, medianWeight - sigma).toFixed(2));
    }

    points.push({
      date: dateStr,
      daysFromNow,
      weeksFromNow: w,
      medianKg: Math.max(25, medianWeight),
      conservativeKg,
      aggressiveKg,
    });
  }

  return {
    currentTrendWeightKg: Number(safeCurrentWeight.toFixed(2)),
    targetWeightKg: hasValidTarget ? Number(targetWeightKg!.toFixed(2)) : undefined,
    dailyEnergyBalanceKcal: resolvedEnergyBalance,
    weeklyRateKg: Number(resolvedWeeklyRate.toFixed(2)),
    estimatedArrivalDate,
    daysToGoal,
    weeksToGoal,
    isGoalReached,
    isMovingTowardGoal,
    projectionPoints: points,
  };
}

/**
 * Epley formula for estimating 1RM: Weight * (1 + Reps / 30)
 */
export function calculate1RM(weightKg: number, reps: number): number {
  if (reps <= 0 || weightKg <= 0) return 0;
  if (reps === 1) return weightKg;
  return Number((weightKg * (1 + reps / 30)).toFixed(1));
}

/**
 * Resolve the user's current bodyweight in kg, always preferring the most recent
 * logged weigh-in over the static profile snapshot so assisted exercises track weigh-ins.
 */
export function resolveCurrentBodyWeightKg(
  weights: WeightRecord[] | undefined,
  profileWeightKg: number | undefined
): number {
  if (Array.isArray(weights) && weights.length > 0) {
    const latest = [...weights]
      .filter((w) => typeof w.weightKg === 'number' && Number.isFinite(w.weightKg) && w.weightKg > 0)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
    if (latest) return latest.weightKg;
  }
  return typeof profileWeightKg === 'number' && Number.isFinite(profileWeightKg) && profileWeightKg > 0
    ? profileWeightKg
    : 0;
}

/**
 * Effective load moved on bodyweight-assisted machines (BW - Assistance),
 * clamped at 0 and resilient against missing/invalid numbers.
 */
export function calculateEffectiveLoadKg(
  userBodyWeightKg: number | undefined,
  assistanceWeightKg: number
): number {
  if (typeof userBodyWeightKg !== 'number' || !Number.isFinite(userBodyWeightKg) || userBodyWeightKg <= 0) {
    return 0;
  }
  const assist = Number.isFinite(assistanceWeightKg) && assistanceWeightKg > 0 ? assistanceWeightKg : 0;
  return Math.max(0, Number((userBodyWeightKg - assist).toFixed(2)));
}

/**
 * Calculate total training volume in kg for completed sets.
 * By default, excludes warmup sets ('warmup') to deliver true effective working volume.
 */
export function calculateWorkoutVolume(
  exercises: {
    exerciseId?: string;
    isBodyweightAssisted?: boolean;
    sets: { actualWeightKg: number; actualReps: number; isCompleted: boolean; setType?: SetType }[];
  }[],
  includeWarmups = false,
  options?: {
    userBodyWeightKg?: number;
    exercisesById?: Record<string, { isBodyweightAssisted?: boolean; assistanceMode?: string }>;
  }
): number {
  return exercises.reduce((acc, ex) => {
    const def = ex.exerciseId ? options?.exercisesById?.[ex.exerciseId] : undefined;
    const isAssisted = Boolean(
      ex.isBodyweightAssisted ||
        def?.isBodyweightAssisted ||
        def?.assistanceMode === 'bodyweight_minus_load'
    );
    const completedSets = ex.sets.filter((s) => s.isCompleted && (includeWarmups || s.setType !== 'warmup'));
    const exVolume = completedSets.reduce((setAcc, s) => {
      const effectiveWeight = isAssisted
        ? calculateEffectiveLoadKg(options?.userBodyWeightKg, s.actualWeightKg)
        : Number.isFinite(s.actualWeightKg) && s.actualWeightKg > 0
          ? s.actualWeightKg
          : 0;
      const reps = Number.isFinite(s.actualReps) && s.actualReps > 0 ? s.actualReps : 0;
      return setAcc + effectiveWeight * reps;
    }, 0);
    return acc + exVolume;
  }, 0);
}

/**
 * Routine-specific volume progression over time
 */
export function calculateRoutineVolumeHistory(
  workouts: CompletedWorkout[]
): Record<string, { date: string; volumeKg: number }[]> {
  const result: Record<string, { date: string; volumeKg: number }[]> = {};
  const sorted = [...workouts]
    .filter((w) => Number.isFinite(w.totalVolumeKg) && w.totalVolumeKg > 0)
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  sorted.forEach((w) => {
    const key = w.name;
    if (!result[key]) {
      result[key] = [];
    }
    result[key].push({
      date: w.startTime.split('T')[0],
      volumeKg: w.totalVolumeKg,
    });
  });

  return result;
}

/**
 * Global training volume evolution across all workouts
 */
export function calculateGlobalVolumeHistory(
  workouts: CompletedWorkout[]
): { date: string; volumeKg: number; workoutName: string }[] {
  return [...workouts]
    .filter((w) => Number.isFinite(w.totalVolumeKg) && w.totalVolumeKg > 0)
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime())
    .map((w) => ({
      date: w.startTime.split('T')[0],
      volumeKg: w.totalVolumeKg,
      workoutName: w.name,
    }));
}

function formatMinSec(totalSeconds: number): string {
  const rounded = Math.round(totalSeconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Format pace in min:sec per km or per mi
 */
export function formatPace(
  arg1: number | string,
  arg2?: number | UnitSystem,
  arg3?: UnitSystem
): string {
  if (typeof arg1 === 'string') {
    return arg1.includes('/') ? arg1 : `${arg1} /km`;
  }
  if (typeof arg2 === 'number') {
    // formatPace(totalMinutes, distanceKm, unitSystem)
    const totalMinutes = arg1;
    const distanceKm = arg2;
    const unit = arg3 || 'metric';
    if (!Number.isFinite(totalMinutes) || !Number.isFinite(distanceKm) || distanceKm <= 0 || totalMinutes <= 0) {
      return '--:--';
    }
    const effectiveDistance = unit === 'imperial' ? distanceKm * 0.621371 : distanceKm;
    return formatMinSec((totalMinutes / effectiveDistance) * 60);
  }
  // formatPace(paceSecPerKm, unitSystem)
  const paceSecPerKm = arg1;
  const unit = (typeof arg2 === 'string' ? arg2 : 'metric') as UnitSystem;
  if (!Number.isFinite(paceSecPerKm) || paceSecPerKm <= 0) return '--:--';
  const paceSec = unit === 'imperial' ? paceSecPerKm * 1.60934 : paceSecPerKm;
  return `${formatMinSec(paceSec)} ${unit === 'imperial' ? '/mi' : '/km'}`;
}

/**
 * Format speed in km/h or mph for cycling and endurance sports
 */
export function formatSpeed(speedKmh: number, unitSystem: UnitSystem = 'metric'): string {
  if (!speedKmh || speedKmh <= 0 || isNaN(speedKmh)) return '--';
  if (unitSystem === 'imperial') {
    const mph = speedKmh * 0.621371;
    return `${mph.toFixed(1)} mph`;
  }
  return `${speedKmh.toFixed(1)} km/h`;
}

export interface CardioProgressionStats {
  longestDistanceKm: number;
  longestDistanceActivity?: string;
  longestDurationMinutes: number;
  bestPaceMinPerKm: string;
  bestPaceSecPerKm?: number;
  bestPaceActivity?: string;
  bestSpeedKmh?: number;
  totalDistanceKm: number;
  totalDurationMinutes: number;
  totalCaloriesBurned: number;
  sessionCount: number;
  totalSessions: number;
}

/**
 * Calculate personal records & progression for cardio sessions
 */
/**
 * Low-pass substantive filter for resistance workouts: excludes zero-volume wearable
 * imports and empty sessions so charts are never compressed by false 0s.
 */
export function isSubstantiveWorkout(w: CompletedWorkout): boolean {
  if (!w || !Number.isFinite(w.totalVolumeKg) || w.totalVolumeKg <= 0) return false;
  if (!Array.isArray(w.exercises) || w.exercises.length === 0) return false;
  return w.exercises.some((ex) =>
    Array.isArray(ex.sets) &&
    ex.sets.some((s) => s.isCompleted && Number.isFinite(s.actualReps) && s.actualReps > 0)
  );
}

/**
 * Low-pass substantive filter for cardio sessions: requires positive distance or duration.
 */
export function isSubstantiveCardio(s: CardioSession): boolean {
  if (!s) return false;
  const dist = typeof s.distanceKm === 'number' && Number.isFinite(s.distanceKm) ? s.distanceKm : 0;
  const dur = typeof s.durationMinutes === 'number' && Number.isFinite(s.durationMinutes) ? s.durationMinutes : 0;
  return dist > 0 || dur > 0;
}

export function calculateCardioStats(
  sessions: CardioSession[],
  filterTypeOrUnit?: CardioActivityType | UnitSystem
): CardioProgressionStats {
  const isTypeFilter =
    filterTypeOrUnit &&
    filterTypeOrUnit !== 'metric' &&
    filterTypeOrUnit !== 'imperial';
  const substantive = (sessions || []).filter((s) => isSubstantiveCardio(s) && !s.linkedSessionId);
  const filtered = isTypeFilter
    ? substantive.filter((s) => s.type === filterTypeOrUnit)
    : substantive;

  if (!filtered || filtered.length === 0) {
    return {
      longestDistanceKm: 0,
      longestDurationMinutes: 0,
      bestPaceMinPerKm: '--:--',
      bestPaceSecPerKm: 0,
      bestSpeedKmh: 0,
      totalDistanceKm: 0,
      totalDurationMinutes: 0,
      totalCaloriesBurned: 0,
      sessionCount: 0,
      totalSessions: 0,
    };
  }

  let longestDist = 0;
  let longestDistAct = '';
  let longestDur = 0;
  let fastestPaceDec = Infinity;
  let fastestPaceSecPerKm = 0;
  let bestPaceStr = '--:--';
  let bestPaceAct = '';
  let fastestSpeedKmh = 0;
  let totalDist = 0;
  let totalDur = 0;
  let totalCals = 0;

  filtered.forEach((s) => {
    if (s.distanceKm && s.distanceKm > longestDist) {
      longestDist = s.distanceKm;
      longestDistAct = s.type;
    }
    if (s.durationMinutes > longestDur) {
      longestDur = s.durationMinutes;
    }
    if (s.distanceKm && s.distanceKm > 0 && s.durationMinutes > 0) {
      const pace = s.durationMinutes / s.distanceKm;
      if (pace < fastestPaceDec) {
        fastestPaceDec = pace;
        fastestPaceSecPerKm = Math.round((s.durationMinutes * 60) / s.distanceKm);
        bestPaceStr = formatPace(s.durationMinutes, s.distanceKm);
        bestPaceAct = s.type;
      }
      const speed = (s.distanceKm / s.durationMinutes) * 60;
      if (speed > fastestSpeedKmh) {
        fastestSpeedKmh = speed;
      }
    }
    totalDist += s.distanceKm || 0;
    totalDur += s.durationMinutes;
    totalCals += s.caloriesBurned;
  });

  return {
    longestDistanceKm: Number(longestDist.toFixed(2)),
    longestDistanceActivity: longestDistAct,
    longestDurationMinutes: longestDur,
    bestPaceMinPerKm: fastestPaceDec !== Infinity ? bestPaceStr : '--:--',
    bestPaceSecPerKm: fastestPaceSecPerKm,
    bestPaceActivity: bestPaceAct,
    bestSpeedKmh: Number(fastestSpeedKmh.toFixed(1)),
    totalDistanceKm: Number(totalDist.toFixed(1)),
    totalDurationMinutes: totalDur,
    totalCaloriesBurned: totalCals,
    sessionCount: filtered.length,
    totalSessions: filtered.length,
  };
}

/**
 * Unit conversions
 */
export function convertKgToLb(kg: number): number {
  return Number((kg * 2.20462).toFixed(1));
}

export function convertLbToKg(lb: number): number {
  return Number((lb / 2.20462).toFixed(2));
}

export function convertKmToMiles(km: number): number {
  return Number((km / 1.60934).toFixed(2));
}

export function convertMilesToKm(miles: number): number {
  return Number((miles * 1.60934).toFixed(2));
}

export function formatDistance(distKm: number, unit: UnitSystem = 'metric'): string {
  if (unit === 'imperial') {
    return `${convertKmToMiles(distKm)} mi`;
  }
  return `${distKm.toFixed(2)} km`;
}

export function formatWeight(valKg: number, unit: UnitSystem): string {
  if (unit === 'imperial') {
    return `${convertKgToLb(valKg)} lb`;
  }
  return `${valKg.toFixed(1)} kg`;
}

/**
 * Local date string formatter: returns YYYY-MM-DD in the user's local timezone.
 * Eliminates UTC boundary shifting bugs where evening logs get stamped as tomorrow.
 */
export function getLocalDateString(d: Date | string = new Date()): string {
  const dateObj = typeof d === 'string' ? new Date(d) : d;
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Format a YYYY-MM-DD date string into a clean human label (e.g., "Today", "Yesterday", "Thu, Oct 29")
 */
export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '';
  const today = getLocalDateString();
  const yesterday = getLocalDateString(new Date(Date.now() - 86400000));

  if (dateStr === today) return 'Today';
  if (dateStr === yesterday) return 'Yesterday';

  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

/**
 * Returns an array of local date strings for the past N days (for up to 30 days history)
 */
export function getRecentDateStrings(days = 30): string[] {
  const result: string[] = [];
  const now = new Date();
  for (let i = 0; i < days; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    result.push(getLocalDateString(d));
  }
  return result;
}


/**
 * Determine the user's preferred color scheme from the OS/media query.
 */
export function getPreferredTheme(): 'dark' | 'light' {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

/**
 * Returns local date strings for Monday..Sunday of the week containing the given date.
 */
export function getWeekDates(anchor: Date = new Date()): string[] {
  const day = anchor.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + mondayOffset);
  const result: string[] = [];
  for (let i = 0; i < 7; i++) {
    result.push(getLocalDateString(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)));
  }
  return result;
}

/**
 * Calculates current consecutive streak for a habit.
 * 
 * Invariant Rules:
 * 1. A streak is active if completed today OR yesterday.
 * 2. If neither today nor yesterday was completed, the streak has broken (returns 0).
 * 3. If active, steps backwards day by day and counts consecutive days without gaps.
 * 4. Deduplicates and handles unsorted completedDates.
 */
export function calculateConsecutiveStreak(
  completedDates: string[],
  referenceDate: Date | string = new Date()
): number {
  if (!completedDates || completedDates.length === 0) return 0;

  const refDate = typeof referenceDate === 'string'
    ? (referenceDate.includes('T') ? new Date(referenceDate) : new Date(referenceDate + 'T12:00:00'))
    : referenceDate;

  const dateSet = new Set(completedDates);
  const today = getLocalDateString(refDate);

  const yesterdayDate = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate() - 1);
  const yesterday = getLocalDateString(yesterdayDate);

  const completedToday = dateSet.has(today);
  const completedYesterday = dateSet.has(yesterday);

  // If neither today nor yesterday was completed, streak is broken
  if (!completedToday && !completedYesterday) {
    return 0;
  }

  let streak = 0;
  // If completed today, start counting back from today; otherwise start from yesterday
  const anchorDate = completedToday ? refDate : yesterdayDate;

  let check = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate());
  while (true) {
    const checkStr = getLocalDateString(check);
    if (dateSet.has(checkStr)) {
      streak++;
      // Step back 1 calendar day
      check = new Date(check.getFullYear(), check.getMonth(), check.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}

export interface NutritionMacroTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

/**
 * Sums food items and rounds totals to avoid IEEE-754 repeating decimals
 * (calories to integer, macros to at most 1 decimal place).
 */
export function sumNutritionTotals(
  items: ReadonlyArray<{ calories?: number; protein?: number; carbs?: number; fat?: number }>
): NutritionMacroTotals {
  let calories = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  for (const item of items) {
    if (Number.isFinite(item.calories)) calories += item.calories!;
    if (Number.isFinite(item.protein)) protein += item.protein!;
    if (Number.isFinite(item.carbs)) carbs += item.carbs!;
    if (Number.isFinite(item.fat)) fat += item.fat!;
  }
  return {
    calories: Math.round(calories),
    protein: Number(protein.toFixed(1)),
    carbs: Number(carbs.toFixed(1)),
    fat: Number(fat.toFixed(1)),
  };
}

export interface WeightTimelinePoint {
  date: string;
  trendWeightKg: number;
  actualWeightKg?: number;
  isProjected?: boolean;
}

/**
 * Expands EWMA weight trend points into a continuous daily calendar series up to `todayStr`,
 * leaving unlogged days blank on raw scale and extending the trend after the last weigh-in
 * using the inferred daily calorie delta (7700 kcal/kg).
 */
export function buildWeightTimelineWithProjection(
  trendPoints: ReadonlyArray<{ date: string; actualWeightKg: number; trendWeightKg: number }>,
  inferredDailyDeltaKcal = 0,
  todayStr: string = getLocalDateString(),
  lookbackDays?: number
): WeightTimelinePoint[] {
  if (!trendPoints || trendPoints.length === 0) return [];

  const byDate = new Map<string, { actualWeightKg: number; trendWeightKg: number }>();
  for (const pt of trendPoints) {
    const dateKey = typeof pt.date === 'string' ? pt.date.slice(0, 10) : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      byDate.set(dateKey, { actualWeightKg: pt.actualWeightKg, trendWeightKg: pt.trendWeightKg });
    }
  }
  const loggedDates = Array.from(byDate.keys()).sort();
  if (loggedDates.length === 0) return [];

  const firstDate = loggedDates[0];
  const lastLoggedDate = loggedDates[loggedDates.length - 1];
  const endDate = todayStr > lastLoggedDate ? todayStr : lastLoggedDate;
  const safeDailyDelta = Number.isFinite(inferredDailyDeltaKcal)
    ? Math.max(-1650, Math.min(1650, inferredDailyDeltaKcal))
    : 0;
  const lastTrend = byDate.get(lastLoggedDate)!.trendWeightKg;

  const projectAfterLast = (cursor: string): WeightTimelinePoint => {
    const daysSinceLast = Math.max(
      1,
      Math.round(
        (new Date(`${cursor}T12:00:00Z`).getTime() - new Date(`${lastLoggedDate}T12:00:00Z`).getTime()) /
          86400000
      )
    );
    const projectedKg = Math.max(
      25,
      Math.min(350, lastTrend + (safeDailyDelta / 7700) * daysSinceLast)
    );
    return {
      date: cursor,
      trendWeightKg: Number(projectedKg.toFixed(2)),
      isProjected: true,
    };
  };

  // For 'All' (no lookbackDays), keep all logged weigh-ins as-is without expanding multi-year gaps,
  // then append daily projected points from lastLoggedDate + 1 through endDate.
  if (lookbackDays === undefined) {
    const out: WeightTimelinePoint[] = loggedDates.map((d) => ({
      date: d,
      trendWeightKg: byDate.get(d)!.trendWeightKg,
      actualWeightKg: byDate.get(d)!.actualWeightKg,
      isProjected: false,
    }));
    let cursor = shiftIsoDate(lastLoggedDate, 1);
    let guard = 0;
    while (cursor <= endDate && guard < 365) {
      out.push(projectAfterLast(cursor));
      cursor = shiftIsoDate(cursor, 1);
      guard++;
    }
    return out;
  }

  const safeLookback = Math.max(2, Math.min(365, Math.round(lookbackDays)));
  const windowStart = shiftIsoDate(endDate, -(safeLookback - 1));
  const startDate = windowStart > firstDate ? windowStart : firstDate;

  const out: WeightTimelinePoint[] = [];
  let loggedIdx = 0;
  while (loggedIdx < loggedDates.length && loggedDates[loggedIdx] < startDate) {
    loggedIdx++;
  }

  let cursor = startDate;
  while (cursor <= endDate && out.length < safeLookback) {
    const exact = byDate.get(cursor);
    if (exact) {
      out.push({
        date: cursor,
        trendWeightKg: exact.trendWeightKg,
        actualWeightKg: exact.actualWeightKg,
        isProjected: false,
      });
      while (loggedIdx < loggedDates.length && loggedDates[loggedIdx] <= cursor) {
        loggedIdx++;
      }
    } else if (cursor < lastLoggedDate) {
      const prevDate = loggedDates[Math.max(0, loggedIdx - 1)];
      const nextDate = loggedDates[Math.min(loggedDates.length - 1, loggedIdx)];
      const prevTrend = byDate.get(prevDate)!.trendWeightKg;
      const nextTrend = byDate.get(nextDate)!.trendWeightKg;
      const spanMs = new Date(`${nextDate}T12:00:00Z`).getTime() - new Date(`${prevDate}T12:00:00Z`).getTime();
      const stepMs = new Date(`${cursor}T12:00:00Z`).getTime() - new Date(`${prevDate}T12:00:00Z`).getTime();
      const ratio = spanMs > 0 ? Math.max(0, Math.min(1, stepMs / spanMs)) : 0;
      out.push({
        date: cursor,
        trendWeightKg: Number((prevTrend + (nextTrend - prevTrend) * ratio).toFixed(2)),
        isProjected: false,
      });
    } else {
      out.push(projectAfterLast(cursor));
    }
    cursor = shiftIsoDate(cursor, 1);
  }

  return out;
}
