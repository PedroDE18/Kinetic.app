import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDailyNutritionSeries,
  computeExerciseE1rmSeries,
  computeMuscleGroupVolume,
  computeRecentPrs,
  computeWeeklyCardioVolume,
  computeWeeklyWeighInCounts,
  computeWeeklyWeightRateSeries,
  filterByDateRange,
  getRangeCutoffDate,
  computeMoodSeries,
} from './progressAnalytics';
import { CardioSession, CompletedWorkout, ExerciseDefinition, LoggedFood, ReflectionEntry, WeightRecord } from '../types';

test('filterByDateRange enforces inclusive cutoff and preserves All', () => {
  const items = [
    { date: '2026-12-01' },
    { date: '2026-12-20' },
    { date: '2026-12-26' },
  ];
  assert.equal(getRangeCutoffDate('1W', '2026-12-26'), '2026-12-20');
  assert.equal(filterByDateRange(items, (i) => i.date, '1W', '2026-12-26').length, 2);
  assert.equal(filterByDateRange(items, (i) => i.date, 'All', '2026-12-26').length, 3);
});

test('computeDailyNutritionSeries aggregates calories and macros per day', () => {
  const foods: LoggedFood[] = [
    {
      id: '1',
      foodId: 'f1',
      mealType: 'lunch',
      name: 'Rice',
      servingCount: 1,
      servingSize: 100,
      servingUnit: 'g',
      calories: 500,
      protein: 30.25,
      carbs: 60.5,
      fat: 12.1,
      loggedAt: '2026-12-25T12:00:00Z',
    },
    {
      id: '2',
      foodId: 'f2',
      mealType: 'dinner',
      name: 'Chicken',
      servingCount: 1,
      servingSize: 100,
      servingUnit: 'g',
      calories: 400,
      protein: 45,
      carbs: 0,
      fat: 8,
      loggedAt: '2026-12-25T19:00:00Z',
    },
  ];
  const series = computeDailyNutritionSeries(foods, '1M', '2026-12-26');
  assert.equal(series.length, 1);
  assert.equal(series[0].calories, 900);
  assert.equal(series[0].protein, 75.3);
  assert.equal(series[0].carbs, 60.5);
});

test('computeExerciseE1rmSeries, muscle volume, and PRs honor latest bodyweight for assisted exercises', () => {
  const exercises: ExerciseDefinition[] = [
    {
      id: 'ex-assist',
      name: 'Assisted Pull-up',
      muscleGroup: 'Back',
      primaryMuscles: ['Lats'],
      secondaryMuscles: ['Biceps'],
      equipment: 'Machine',
      defaultRestSeconds: 90,
      isBodyweightAssisted: true,
      assistanceMode: 'bodyweight_minus_load',
    },
  ];
  const weights: WeightRecord[] = [{ date: '2026-12-24', weightKg: 80 }];
  const workouts: CompletedWorkout[] = [
    {
      id: 'w1',
      name: 'Pull',
      startTime: '2026-12-20T10:00:00Z',
      endTime: '2026-12-20T10:50:00Z',
      durationSeconds: 3000,
      totalVolumeKg: 550,
      exercises: [
        {
          exerciseId: 'ex-assist',
          exerciseName: 'Assisted Pull-up',
          sets: [
            { id: 's1', setNumber: 1, targetWeightKg: 25, targetReps: 10, actualWeightKg: 25, actualReps: 10, isCompleted: true, setType: 'normal' },
            { id: 's2', setNumber: 2, targetWeightKg: 40, targetReps: 8, actualWeightKg: 40, actualReps: 8, isCompleted: true, setType: 'warmup' },
          ],
        },
      ],
    },
  ];

  const e1rm = computeExerciseE1rmSeries(workouts, 'ex-assist', exercises, weights, 95, '1M', '2026-12-26');
  assert.equal(e1rm.length, 1);
  // Uses latest weigh-in (80) - 25 = 55 kg effective, NOT frozen profile 95 kg
  assert.equal(e1rm[0].weightKg, 55);

  const muscle = computeMuscleGroupVolume(workouts, exercises, weights, 95, '1M', '2026-12-26');
  assert.equal(muscle[0].muscleGroup, 'Back');
  assert.equal(muscle[0].sets, 1);
  assert.equal(muscle[0].volumeKg, 550);

  const prs = computeRecentPrs(workouts, exercises, weights, 95, 5);
  assert.equal(prs.length, 1);
  assert.equal(prs[0].weightKg, 55);
});

test('computeWeeklyWeightRateSeries, cardio volume, and mood series produce clean series', () => {
  const weights: WeightRecord[] = [
    { date: '2026-12-01', weightKg: 80 },
    { date: '2026-12-08', weightKg: 79.5 },
    { date: '2026-12-15', weightKg: 79.0 },
  ];
  const rates = computeWeeklyWeightRateSeries(weights, '1M', '2026-12-26');
  assert.ok(rates.length >= 1);
  assert.ok(rates.every((r) => Number.isFinite(r.rateKgPerWeek)));

  const cardio: CardioSession[] = [
    { id: 'c1', type: 'running', date: '2026-12-20', activity: 'running', durationMinutes: 30, distanceKm: 5, caloriesBurned: 320 },
    { id: 'c2', type: 'running', date: '2026-12-22', activity: 'running', durationMinutes: 40, distanceKm: 7, caloriesBurned: 440 },
  ];
  const weekly = computeWeeklyCardioVolume(cardio, '1M', '2026-12-26');
  assert.equal(weekly.length, 2);

  const reflections: ReflectionEntry[] = [
    { id: 'r1', date: '2026-12-20', type: 'evening', promptAnswers: {}, affectiveWeather: 'clear', createdAt: '2026-12-20T22:00:00Z' },
    { id: 'r2', date: '2026-12-21', type: 'evening', promptAnswers: {}, affectiveWeather: 'turbulent', specificEmotion: 'anxious', createdAt: '2026-12-21T22:00:00Z' },
    { id: 'r3', date: '2026-12-22', type: 'evening', promptAnswers: {}, affectiveWeather: 'radiant', specificEmotion: 'joyful', createdAt: '2026-12-22T22:00:00Z' },
  ];
  const mood = computeMoodSeries(reflections, '1M', '2026-12-26');
  assert.equal(mood.length, 3);
  assert.ok(mood[0].score > 4 && mood[0].energy < 3);
  assert.ok(mood[1].score < 2 && mood[1].energy > 4);
  assert.ok(mood[2].score > 4.5 && mood[2].energy > 4);

  const weeklyWeighIns = computeWeeklyWeighInCounts(
    [
      { date: '2026-12-21', weightKg: 75 },
      { date: '2026-12-21', weightKg: 75.1 }, // same day should count once
      { date: '2026-12-23', weightKg: 74.8 },
    ],
    '1M',
    '2026-12-26'
  );
  assert.equal(weeklyWeighIns.length, 1);
  assert.equal(weeklyWeighIns[0].daysLogged, 2);
});
