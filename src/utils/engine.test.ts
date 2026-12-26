import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateWeightTrend,
  calculateAdaptiveTDEE,
  generateWeeklyAdjustmentProposal,
  calculate1RM,
  calculateWorkoutVolume,
  convertKgToLb,
  convertLbToKg,
  calculateRoutineVolumeHistory,
  calculateGlobalVolumeHistory,
  formatPace,
  formatSpeed,
  calculateCardioStats,
  calculateConsecutiveStreak,
  calculateWeightTrendProjection,
  calculateEffectiveLoadKg,
  resolveCurrentBodyWeightKg,
  calculateWeeklyInferredIntake,
  sumNutritionTotals,
  buildWeightTimelineWithProjection,
  isSubstantiveWorkout,
  isSubstantiveCardio,
  calculateExpenditureHistory,
} from './engine';
import { WeightRecord, LoggedFood, CompletedWorkout, CardioSession } from '../types';

test('EWMA weight smoothing computes correct trend values', () => {
  const records: WeightRecord[] = [
    { date: '2026-10-01', weightKg: 85.0 },
    { date: '2026-10-02', weightKg: 84.0 },
    { date: '2026-10-03', weightKg: 86.0 },
  ];

  const trend = calculateWeightTrend(records, 0.2);
  assert.equal(trend.length, 3);
  assert.equal(trend[0].trendWeightKg, 85.0);

  // Day 2: 0.2 * 84 + 0.8 * 85 = 16.8 + 68 = 84.8
  assert.equal(trend[1].trendWeightKg, 84.8);

  // Day 3: 0.2 * 86 + 0.8 * 84.8 = 17.2 + 67.84 = 85.04
  assert.equal(trend[2].trendWeightKg, 85.04);
});

test('calculateAdaptiveTDEE estimates expenditure from intake and weight delta', () => {
  const weights: WeightRecord[] = [];
  const foods: LoggedFood[] = [];

  // Generate 14 days of data: 2200 kcal/day, losing ~0.1 kg/day (0.7 kg/week)
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const dateStr = d.toISOString().split('T')[0];
    weights.push({
      date: dateStr,
      weightKg: 85.0 - (13 - i) * 0.1,
    });
    foods.push({
      id: `f-${i}`,
      foodId: 'f1',
      mealType: 'lunch',
      name: 'Standard Meal',
      servingCount: 1,
      servingSize: 100,
      servingUnit: 'g',
      calories: 2200,
      protein: 160,
      carbs: 220,
      fat: 65,
      loggedAt: `${dateStr}T12:00:00.000Z`,
    });
  }

  const result = calculateAdaptiveTDEE(weights, foods, 14);
  assert.equal(result.avgDailyIntake, 2200);
  assert.ok(result.confidenceScore >= 0.7);
  // Weight loss means TDEE is higher than intake (2200 + daily deficit)
  assert.ok(result.estimatedTdee > 2200);
  assert.ok(result.estimatedTdee <= 4500);
});

test('generateWeeklyAdjustmentProposal enforces damping bounds [-200, +200]', () => {
  // Case 1: Extreme deficit recommended, should clamp to +200
  const proposalHigh = generateWeeklyAdjustmentProposal(3200, 2000, 0, 0.9);
  assert.ok(proposalHigh.adjustmentDelta <= 200);

  // Case 2: Extreme surplus recommended, should clamp to -200
  const proposalLow = generateWeeklyAdjustmentProposal(1800, 2600, -0.5, 0.9);
  assert.ok(proposalLow.adjustmentDelta >= -200);

  // Case 3: Low confidence, should keep target steady
  const proposalUncertain = generateWeeklyAdjustmentProposal(2800, 2000, -0.4, 0.3);
  assert.equal(proposalUncertain.adjustmentDelta, 0);
  assert.equal(proposalUncertain.proposedTarget, 2000);
});

test('calculate1RM correctly applies Epley formula', () => {
  // 1 rep of 100kg is 100kg
  assert.equal(calculate1RM(100, 1), 100);

  // 10 reps of 100kg: 100 * (1 + 10/30) = 133.3 kg
  assert.equal(calculate1RM(100, 10), 133.3);

  // 0 reps or 0 weight
  assert.equal(calculate1RM(0, 10), 0);
});

test('calculateWorkoutVolume sums only completed sets', () => {
  const exercises = [
    {
      sets: [
        { actualWeightKg: 80, actualReps: 10, isCompleted: true }, // 800
        { actualWeightKg: 80, actualReps: 8, isCompleted: true },  // 640
        { actualWeightKg: 80, actualReps: 8, isCompleted: false }, // not completed
      ],
    },
    {
      sets: [
        { actualWeightKg: 50, actualReps: 10, isCompleted: true }, // 500
      ],
    },
  ];

  const volume = calculateWorkoutVolume(exercises);
  assert.equal(volume, 800 + 640 + 500); // 1940
});

test('calculateWorkoutVolume excludes warmup sets from effective volume by default', () => {
  const exercises = [
    {
      sets: [
        { actualWeightKg: 20, actualReps: 15, isCompleted: true, setType: 'warmup' as const }, // 300 warmup
        { actualWeightKg: 60, actualReps: 10, isCompleted: true, setType: 'warmup' as const }, // 600 warmup
        { actualWeightKg: 100, actualReps: 5, isCompleted: true, setType: 'normal' as const }, // 500 working
        { actualWeightKg: 100, actualReps: 5, isCompleted: true, setType: 'failure' as const }, // 500 working
      ],
    },
  ];

  const effectiveVolume = calculateWorkoutVolume(exercises);
  assert.equal(effectiveVolume, 1000); // Only normal + failure

  const grossVolume = calculateWorkoutVolume(exercises, true);
  assert.equal(grossVolume, 1900); // All completed sets
});

test('routine volume history groups volume correctly by routine', () => {
  const workouts: CompletedWorkout[] = [
    {
      id: 'w1',
      name: 'Upper Hypertrophy A',
      startTime: '2026-10-20T10:00:00Z',
      endTime: '2026-10-20T11:00:00Z',
      durationSeconds: 3600,
      totalVolumeKg: 9000,
      exercises: [],
    },
    {
      id: 'w2',
      name: 'Lower Strength B',
      startTime: '2026-10-22T10:00:00Z',
      endTime: '2026-10-22T11:00:00Z',
      durationSeconds: 3600,
      totalVolumeKg: 8500,
      exercises: [],
    },
    {
      id: 'w3',
      name: 'Upper Hypertrophy A',
      startTime: '2026-10-24T10:00:00Z',
      endTime: '2026-10-24T11:00:00Z',
      durationSeconds: 3600,
      totalVolumeKg: 9500,
      exercises: [],
    },
  ];

  const history = calculateRoutineVolumeHistory(workouts);
  assert.equal(history['Upper Hypertrophy A'].length, 2);
  assert.equal(history['Upper Hypertrophy A'][1].volumeKg, 9500);
  assert.equal(history['Lower Strength B'].length, 1);

  const withZeroImport: CompletedWorkout[] = [
    ...workouts,
    {
      id: 'w-garmin-0',
      name: 'Garmin Import',
      startTime: '2026-10-25T10:00:00Z',
      endTime: '2026-10-25T11:00:00Z',
      durationSeconds: 3600,
      totalVolumeKg: 0,
      exercises: [],
    },
  ];
  assert.equal(calculateGlobalVolumeHistory(withZeroImport).length, 3);
  assert.equal(calculateRoutineVolumeHistory(withZeroImport)['Garmin Import'], undefined);
});

test('formatPace and calculateCardioStats compute records accurately', () => {
  assert.equal(formatPace(30, 5), '6:00');
  assert.equal(formatPace(25, 5), '5:00');
  assert.equal(formatPace(29.995, 5), '6:00');
  assert.equal(formatPace(359.7, 'metric'), '6:00 /km');
  assert.equal(formatPace(223.5, 'imperial'), '6:00 /mi');
  assert.equal(formatPace(26.5, 5), '5:18');
  assert.equal(formatPace(0, 5), '--:--');
  assert.equal(formatPace(NaN, 'metric'), '--:--');
  assert.equal(formatSpeed(30, 'metric'), '30.0 km/h');
  assert.equal(formatSpeed(30, 'imperial'), '18.6 mph');

  const sessions: CardioSession[] = [
    {
      id: 'c1',
      type: 'running',
      name: 'Morning 5K Run',
      date: '2026-10-25T07:00:00Z',
      durationMinutes: 28,
      distanceKm: 5.0,
      avgPaceMinPerKm: '5:36',
      caloriesBurned: 350,
    },
    {
      id: 'c2',
      type: 'running',
      name: 'Tempo Run',
      date: '2026-10-27T07:00:00Z',
      durationMinutes: 45,
      distanceKm: 8.5,
      avgPaceMinPerKm: '5:18',
      caloriesBurned: 580,
    },
    {
      id: 'c3',
      type: 'cycling',
      name: 'Outdoor Ride',
      date: '2026-10-28T07:00:00Z',
      durationMinutes: 60,
      distanceKm: 30,
      caloriesBurned: 600,
    },
  ];

  const stats = calculateCardioStats(sessions, 'running');
  assert.equal(stats.longestDistanceKm, 8.5);
  assert.equal(stats.longestDurationMinutes, 45);
  assert.equal(stats.sessionCount, 2);
  assert.equal(stats.totalDistanceKm, 13.5);

  const cycleStats = calculateCardioStats(sessions, 'cycling');
  assert.equal(cycleStats.sessionCount, 1);
  assert.equal(cycleStats.bestSpeedKmh, 30);
});

test('unit conversion helpers work accurately', () => {
  const lb = convertKgToLb(80);
  assert.equal(lb, 176.4);
  const kg = convertLbToKg(176.4);
  assert.equal(Math.round(kg), 80);
});

test('calculateConsecutiveStreak accurately computes and resets habit streaks', () => {
  const refDate = new Date(2026, 10, 10); // Nov 10, 2026

  // 1. Empty dates
  assert.equal(calculateConsecutiveStreak([], refDate), 0);

  // 2. Completed today (Nov 10), yesterday (Nov 09), day before (Nov 08) => 3
  assert.equal(
    calculateConsecutiveStreak(['2026-11-10', '2026-11-09', '2026-11-08'], refDate),
    3
  );

  // 3. Not completed today yet, but completed yesterday (Nov 09) and day before (Nov 08) => 2 (active grace)
  assert.equal(
    calculateConsecutiveStreak(['2026-11-09', '2026-11-08'], refDate),
    2
  );

  // 4. Lost yesterday! Completed Nov 08, Nov 07, Nov 06, but skipped Nov 09 and Nov 10 => 0 (streak reset)
  assert.equal(
    calculateConsecutiveStreak(['2026-11-08', '2026-11-07', '2026-11-06'], refDate),
    0
  );

  // 5. Gap in middle: Completed today (Nov 10), skipped Nov 09, completed Nov 08, 07 => 1 (fresh streak restarted today)
  assert.equal(
    calculateConsecutiveStreak(['2026-11-10', '2026-11-08', '2026-11-07'], refDate),
    1
  );

  // 6. Unsorted dates and duplicate entries handled idempotently
  assert.equal(
    calculateConsecutiveStreak(['2026-11-08', '2026-11-10', '2026-11-09', '2026-11-10'], refDate),
    3
  );
});

test('calculateWeightTrendProjection models 12-week forward trajectory and goal arrival date', () => {
  const refDate = new Date(2026, 9, 1); // Oct 1, 2026

  // 1. Fat Loss Projection (-0.5 kg/week from 80kg to 74kg)
  const cuttingProj = calculateWeightTrendProjection(80.0, 74.0, -0.5, -550, refDate, 12);
  assert.equal(cuttingProj.currentTrendWeightKg, 80.0);
  assert.equal(cuttingProj.targetWeightKg, 74.0);
  assert.equal(cuttingProj.weeklyRateKg, -0.5);
  assert.equal(cuttingProj.isGoalReached, false);
  assert.equal(cuttingProj.isMovingTowardGoal, true);
  assert.equal(cuttingProj.daysToGoal, 84);
  assert.equal(cuttingProj.weeksToGoal, 12.0);
  assert.equal(cuttingProj.estimatedArrivalDate, '2026-12-24');
  assert.equal(cuttingProj.projectionPoints.length, 12);

  // Check week 1 and week 12 points
  const w1 = cuttingProj.projectionPoints[0];
  const w12 = cuttingProj.projectionPoints[11];
  assert.equal(w1.weeksFromNow, 1);
  assert.ok(w1.medianKg < 80.0);
  assert.ok(w1.conservativeKg > w1.medianKg, 'Conservative bound should be higher weight for cutting');
  assert.ok(w1.aggressiveKg < w1.medianKg, 'Aggressive bound should be lower weight for cutting');

  assert.equal(w12.weeksFromNow, 12);
  assert.ok(Math.abs(w12.medianKg - 74.1) < 0.3, `Week 12 median should be near 74.1kg, got ${w12.medianKg}`);

  // 2. Muscle Gain Projection (+0.25 kg/week from 70kg to 75kg)
  const bulkingProj = calculateWeightTrendProjection(70.0, 75.0, 0.25, 275, refDate, 12);
  assert.equal(bulkingProj.isMovingTowardGoal, true);
  assert.equal(bulkingProj.daysToGoal, 140); // 5kg / (0.25/7) = 140 days
  assert.equal(bulkingProj.weeksToGoal, 20.0);
  const bw1 = bulkingProj.projectionPoints[0];
  assert.ok(bw1.conservativeKg < bw1.medianKg, 'Conservative bound should be lower weight for bulking');
  assert.ok(bw1.aggressiveKg > bw1.medianKg, 'Aggressive bound should be higher weight for bulking');

  // 3. Goal already reached
  const reachedProj = calculateWeightTrendProjection(72.05, 72.0, -0.3, -330, refDate);
  assert.equal(reachedProj.isGoalReached, true);
  assert.equal(reachedProj.daysToGoal, 0);

  // 4. Opposing goal direction (eating in surplus while target is below current weight)
  const opposingProj = calculateWeightTrendProjection(80.0, 70.0, 0.4, 440, refDate);
  assert.equal(opposingProj.isMovingTowardGoal, false);
  assert.equal(opposingProj.daysToGoal, undefined);

  // 5. Maintenance (0 rate, 0 deficit)
  const maintProj = calculateWeightTrendProjection(75.0, undefined, 0, 0, refDate);
  assert.equal(maintProj.weeklyRateKg, 0);
  assert.equal(maintProj.projectionPoints[11].medianKg, 75.0);

  // 6. Resilient handling of corrupt/absurd inputs
  const safeProj = calculateWeightTrendProjection(NaN, -500, -999, 1000000);
  assert.ok(safeProj.currentTrendWeightKg > 0);
  assert.ok(Math.abs(safeProj.weeklyRateKg) <= 1.5, 'Weekly rate must clamp to biological bounds');
});

test('calculateEffectiveLoadKg computes BW minus assistance with boundary clamping', () => {
  assert.equal(calculateEffectiveLoadKg(80, 20), 60);
  assert.equal(calculateEffectiveLoadKg(75.5, 12.25), 63.25);
  assert.equal(calculateEffectiveLoadKg(75, 95), 0);
  assert.equal(calculateEffectiveLoadKg(80, -15), 80);
  assert.equal(calculateEffectiveLoadKg(undefined, 20), 0);
  assert.equal(calculateEffectiveLoadKg(0, 20), 0);
  assert.equal(calculateEffectiveLoadKg(NaN, 20), 0);
});

test('resolveCurrentBodyWeightKg prefers latest weigh-in over frozen profile snapshot', () => {
  const weights: WeightRecord[] = [
    { date: '2026-10-01', weightKg: 82.0 },
    { date: '2026-10-15', weightKg: 78.4 },
    { date: '2026-10-08', weightKg: 80.1 },
  ];
  // Even when profile still holds old 85 kg snapshot, latest weigh-in (78.4) wins
  assert.equal(resolveCurrentBodyWeightKg(weights, 85), 78.4);
  // Falls back to profile when no valid weigh-in exists
  assert.equal(resolveCurrentBodyWeightKg([], 85), 85);
  assert.equal(resolveCurrentBodyWeightKg([{ date: '2026-10-01', weightKg: 0 }], 85), 85);
  assert.equal(resolveCurrentBodyWeightKg([], undefined), 0);
});

test('isSubstantiveWorkout and isSubstantiveCardio filter out 0-value wearable imports', () => {
  assert.equal(
    isSubstantiveWorkout({
      id: 'w-zero',
      name: 'Apple Watch Strength',
      startTime: '2026-12-20T10:00:00Z',
      endTime: '2026-12-20T10:45:00Z',
      durationSeconds: 2700,
      exercises: [],
      totalVolumeKg: 0,
    }),
    false
  );
  assert.equal(
    isSubstantiveWorkout({
      id: 'w-real',
      name: 'Push',
      startTime: '2026-12-20T10:00:00Z',
      endTime: '2026-12-20T10:45:00Z',
      durationSeconds: 2700,
      totalVolumeKg: 500,
      exercises: [
        {
          exerciseId: 'ex-1',
          exerciseName: 'Bench Press',
          sets: [{ id: 's1', setNumber: 1, targetWeightKg: 50, targetReps: 10, actualWeightKg: 50, actualReps: 10, isCompleted: true }],
        },
      ],
    }),
    true
  );
  assert.equal(
    isSubstantiveCardio({ id: 'c0', type: 'running', date: '2026-12-20', durationMinutes: 0, distanceKm: 0, caloriesBurned: 0 }),
    false
  );
  assert.equal(
    isSubstantiveCardio({ id: 'c1', type: 'running', date: '2026-12-20', durationMinutes: 30, distanceKm: 5, caloriesBurned: 300 }),
    true
  );
});

test('calculateAdaptiveTDEE reports honest holding state without fake 2150 and supports profile baseline + history', () => {
  const holding = calculateAdaptiveTDEE([{ date: '2026-12-25', weightKg: 75 }], [], 21, 2250);
  assert.equal(holding.status, 'holding');
  assert.equal(holding.estimatedTdee, 2250);
  assert.equal(holding.inferredActualIntake, undefined);
  assert.ok(holding.holdingReason && holding.holdingReason.includes('3 weigh-ins'));

  const weights: WeightRecord[] = Array.from({ length: 10 }, (_, i) => ({
    date: `2026-12-${String(10 + i).padStart(2, '0')}`,
    weightKg: 75 - i * 0.05,
  }));
  const foods: LoggedFood[] = Array.from({ length: 10 }, (_, i) => ({
    id: `f-${i}`,
    foodId: 'f1',
    mealType: 'lunch',
    name: 'Meal',
    servingCount: 1,
    servingSize: 100,
    servingUnit: 'g',
    calories: 2000,
    protein: 150,
    carbs: 200,
    fat: 60,
    loggedAt: `2026-12-${String(10 + i).padStart(2, '0')}T12:00:00Z`,
  }));
  const hist = calculateExpenditureHistory(weights, foods, 2250, 8);
  assert.ok(hist.length >= 2);
  assert.ok(hist.every((pt) => Number.isFinite(pt.estimatedTdee) && pt.estimatedTdee >= 1300));
});

test('calculateWorkoutVolume applies effective load for machine-assisted exercises', () => {
  const exercises = [
    {
      exerciseId: 'ex-mach-11',
      sets: [
        { actualWeightKg: 25, actualReps: 10, isCompleted: true, setType: 'normal' as const }, // (80 - 25) * 10 = 550
        { actualWeightKg: 40, actualReps: 8, isCompleted: true, setType: 'warmup' as const },  // excluded by default
      ],
    },
    {
      exerciseId: 'ex-bb-01',
      sets: [
        { actualWeightKg: 100, actualReps: 5, isCompleted: true, setType: 'normal' as const }, // 500
      ],
    },
  ];

  const volume = calculateWorkoutVolume(exercises, false, {
    userBodyWeightKg: 80,
    exercisesById: {
      'ex-mach-11': { isBodyweightAssisted: true, assistanceMode: 'bodyweight_minus_load' },
      'ex-bb-01': { isBodyweightAssisted: false },
    },
  });
  assert.equal(volume, 1050);

  const inlineAssisted = calculateWorkoutVolume(
    [{ isBodyweightAssisted: true, sets: [{ actualWeightKg: 90, actualReps: 8, isCompleted: true }] }],
    false,
    { userBodyWeightKg: 75 }
  );
  assert.equal(inlineAssisted, 0);
});

test('calculateWeeklyInferredIntake derives weekly intake, balance, and mismatch from 7d MA weight', () => {
  const weights: WeightRecord[] = [];
  const foods: LoggedFood[] = [];
  // Week 1: Oct 1..7 at 80.0 kg
  // Week 2: Oct 8..14 at 79.5 kg (-0.5 kg/wk => -550 kcal/day deficit => 2400 - 550 = 1850 kcal inferred)
  for (let d = 1; d <= 14; d++) {
    const date = `2026-10-${String(d).padStart(2, '0')}`;
    weights.push({ date, weightKg: d <= 7 ? 80.0 : 79.5 });
    foods.push({
      id: `wf-${d}`,
      foodId: 'f1',
      mealType: 'lunch',
      name: 'Meal',
      servingCount: 1,
      servingSize: 100,
      servingUnit: 'g',
      calories: d <= 7 ? 2400 : 1600,
      protein: 150,
      carbs: 180,
      fat: 55,
      loggedAt: `${date}T12:00:00.000Z`,
    });
  }

  const weeks = calculateWeeklyInferredIntake(weights, foods, 2400, 4);
  assert.equal(weeks.length, 1);
  assert.equal(weeks[0].weekStart, '2026-10-08');
  assert.equal(weeks[0].weekEnd, '2026-10-14');
  assert.equal(weeks[0].smaStartKg, 80.0);
  assert.equal(weeks[0].smaEndKg, 79.5);
  assert.equal(weeks[0].weeklyWeightDeltaKg, -0.5);
  assert.equal(weeks[0].dailyBalanceKcal, -550);
  assert.equal(weeks[0].inferredDailyIntakeKcal, 1850);
  assert.equal(weeks[0].loggedAvgKcal, 1600);
  assert.equal(weeks[0].mismatchKcal, 250);

  assert.deepEqual(calculateWeeklyInferredIntake([], [], 2400), []);
});

test('sumNutritionTotals rounds repeating IEEE-754 macro decimals cleanly', () => {
  const totals = sumNutritionTotals([
    { calories: 410.4, protein: 30.33333333333333, carbs: 100.55555555555556, fat: 12.11111111111111 },
    { calories: 250.3, protein: 20.33333333333333, carbs: 25, fat: 8.22222222222222 },
  ]);
  assert.equal(totals.calories, 661);
  assert.equal(totals.protein, 50.7);
  assert.equal(totals.carbs, 125.6);
  assert.equal(totals.fat, 20.3);
});

test('buildWeightTimelineWithProjection appends blank unlogged days and dashed inferred trend', () => {
  const trend = [
    { date: '2026-10-01', actualWeightKg: 80.0, trendWeightKg: 80.0 },
    { date: '2026-10-03', actualWeightKg: 79.6, trendWeightKg: 79.8 },
  ];
  const timeline = buildWeightTimelineWithProjection(trend, -770, '2026-10-05', 30);
  assert.equal(timeline.length, 5);
  assert.equal(timeline[0].actualWeightKg, 80.0);
  assert.equal(timeline[1].date, '2026-10-02');
  assert.equal(timeline[1].actualWeightKg, undefined);
  assert.equal(timeline[1].isProjected, false);
  assert.equal(timeline[2].actualWeightKg, 79.6);
  assert.equal(timeline[3].date, '2026-10-04');
  assert.equal(timeline[3].actualWeightKg, undefined);
  assert.equal(timeline[3].isProjected, true);
  assert.equal(timeline[3].trendWeightKg, 79.7);
  assert.equal(timeline[4].date, '2026-10-05');
  assert.equal(timeline[4].isProjected, true);
  assert.equal(timeline[4].trendWeightKg, 79.6);

  // Multi-year history (e.g. 2015 -> 2026) must not truncate the recent window or projected tail
  const multiYearTrend = [
    { date: '2015-04-23', actualWeightKg: 55.0, trendWeightKg: 55.0 },
    { date: '2026-11-03', actualWeightKg: 75.3, trendWeightKg: 75.2 },
    { date: '2026-11-16', actualWeightKg: 75.5, trendWeightKg: 75.4 },
  ];
  const recent30 = buildWeightTimelineWithProjection(multiYearTrend, -770, '2026-12-01', 30);
  assert.equal(recent30.length, 30);
  assert.equal(recent30[0].date, '2026-11-02');
  assert.equal(recent30[recent30.length - 1].date, '2026-12-01');
  assert.equal(recent30[recent30.length - 1].isProjected, true);
  assert.equal(recent30[recent30.length - 1].actualWeightKg, undefined);
  assert.equal(recent30[recent30.length - 1].trendWeightKg, 73.9);

  const allTimeline = buildWeightTimelineWithProjection(multiYearTrend, -770, '2026-12-01', undefined);
  assert.equal(allTimeline[0].date, '2015-04-23');
  assert.equal(allTimeline[allTimeline.length - 1].date, '2026-12-01');
  assert.equal(allTimeline[allTimeline.length - 1].isProjected, true);
});
