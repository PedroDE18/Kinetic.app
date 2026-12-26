import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { zipSync, unzipSync, strFromU8 } from 'fflate';
import {
  PROJECT_ROOT,
  assertNoProprietaryBrands,
  cleanupProcessSsrCache,
  httpGet,
  importModule,
  importWithViteEnv,
  makeMinimalFitnessState,
  parseRfc4180Csv,
  renderWithFitnessState,
  startDistHttpServer,
  withNavigatorLanguage,
  withStorageState,
} from './helpers/e2eHarness';
import {
  calculate1RM,
  calculateAdaptiveTDEE,
  calculateCardioStats,
  calculateConsecutiveStreak,
  calculateWeeklyInferredIntake,
  calculateWeightTrend,
  calculateWeightTrendProjection,
  calculateWorkoutVolume,
  formatPace,
  formatSpeed,
  generateWeeklyAdjustmentProposal,
  getLocalDateString,
  getWeekDates,
} from '../../src/utils/engine';
import { getTranslations, resolveInitialLanguage } from '../../src/utils/i18n';
import { calculateBarbellPlates } from '../../src/utils/plateCalculator';
import { calculateBMR, calculateRecommendedNutrition, getEffectiveDailyTargets } from '../../src/utils/profileCalculator';
import { calculateRecipeTotals, scaleIngredientFromFood } from '../../src/utils/recipeCalculator';
import { parseNumericInput } from '../../src/utils/parseNutrition';
import { computeRestRemainingSeconds, extendRestTimer, startRestTimer } from '../../src/utils/workoutSession';
import {
  defaultStarterFrictionInterventions,
  defaultStarterGoals,
  defaultStarterHabits,
  defaultStarterProjects,
} from '../../src/utils/eunoiaDefaults';
import { mockExercises, mockFoodLibrary } from '../../src/utils/mockData';
import { parseQuickLog } from '../../src/services/quickLogParser';
import { estimateMealWithAi } from '../../src/services/aiFoodEstimation';
import { generateNarrativeInsight } from '../../src/services/narrativeCoach';
import { generateRoutineDraft } from '../../src/services/routineGenerator';
import { lookupBarcodeOpenFoodFacts, parseOpenFoodFactsProduct } from '../../src/services/barcodeService';
import { parseFitnessCsv, parseGarminGpx, parseGarminTcx, parseJsonPayload } from '../../src/services/healthSync';
import { normalizeGarminPayloads } from '../../src/services/garminSync';
import { parseAppleHealthXmlString } from '../../src/services/appleHealth/appleHealthManager';
import { mergeHealthBatchIntoState, mergeLibraries } from '../../src/context/FitnessContext';
import { TrendChart } from '../../src/components/common/TrendChart';
import { WeightProjectionConeChart } from '../../src/components/progress/WeightProjectionConeChart';
import { AffectiveWeatherSelector } from '../../src/components/mind/AffectiveWeatherSelector';
import type { CardioSession, CompletedWorkout, LoggedFood, WeightRecord } from '../../src/types';

after(() => {
  cleanupProcessSsrCache();
});

// =============================================================================
// F01: Today Hub & Quick-Log Natural Language Parser
// =============================================================================
describe('F01: Today Hub & Quick-Log Natural Language Parser', () => {
  it('parses multi-intent English phrase into water, weight, cardio, and food actions', () => {
    const res = parseQuickLog('drank 500ml water, weight 79.4 kg, ran 5 km in 26 min, ate 2 eggs', 'metric');
    assert.strictEqual(res.actions.length, 4);
    const water = res.actions.find((a) => a.type === 'water');
    const weight = res.actions.find((a) => a.type === 'weight');
    const cardio = res.actions.find((a) => a.type === 'cardio');
    assert.strictEqual(water?.type === 'water' ? water.amountMl : 0, 500);
    assert.strictEqual(weight?.type === 'weight' ? weight.weightKg : 0, 79.4);
    assert.strictEqual(cardio?.type === 'cardio' ? cardio.distanceKm : 0, 5);
    assert.ok(res.actions.some((a) => a.type === 'food'));
  });

  it('parses Portuguese (PT-BR) natural language quick-log phrases', () => {
    const res = parseQuickLog('bebi 750 ml de agua, me pesei 81,2 kg, corri 6km em 32 min', 'metric');
    const water = res.actions.find((a) => a.type === 'water');
    const weight = res.actions.find((a) => a.type === 'weight');
    const cardio = res.actions.find((a) => a.type === 'cardio');
    assert.strictEqual(water?.type === 'water' ? water.amountMl : 0, 750);
    assert.strictEqual(weight?.type === 'weight' ? weight.weightKg : 0, 81.2);
    assert.strictEqual(cardio?.type === 'cardio' ? cardio.durationMinutes : 0, 32);
  });

  it('converts imperial quick-log units (lbs and miles) to canonical metric values', () => {
    const res = parseQuickLog('weight 176 lbs, ran 3 miles in 24 min', 'imperial');
    const weight = res.actions.find((a) => a.type === 'weight');
    const cardio = res.actions.find((a) => a.type === 'cardio');
    assert.ok(weight?.type === 'weight' && Math.abs(weight.weightKg - 79.83) < 0.2);
    assert.ok(cardio?.type === 'cardio' && cardio.distanceKm && Math.abs(cardio.distanceKm - 4.83) < 0.1);
  });

  it('renders TodayView 4-block hub (hydration, nutrition, training, habits) and MindView daily intention', async () => {
    const today = getLocalDateString();
    const seed = {
      profile: {
        ...makeMinimalFitnessState().profile,
        dailyIntention: 'Train deliberately and eat whole foods',
      },
      waterMlToday: 1250,
      hydrationLogs: { [today]: 1250 },
    };
    const todayHtml = await renderWithFitnessState(
      ['src/components/today/TodayView.tsx'],
      (mods) =>
        React.createElement(mods['src/components/today/TodayView.tsx'].TodayView, {
          onOpenFoodModal: () => {},
          onOpenWeighInModal: () => {},
          onNavigateTab: () => {},
        }),
      seed
    );
    const mindHtml = await renderWithFitnessState(
      ['src/components/mind/MindView.tsx'],
      (mods) => React.createElement(mods['src/components/mind/MindView.tsx'].MindView),
      seed
    );
    assert.ok(mindHtml.includes('Train deliberately and eat whole foods'));
    assert.ok(todayHtml.includes('1.25') && todayHtml.includes('3.0 L'));
    assert.ok(todayHtml.includes('2400') || todayHtml.includes('2,400'));
  });

  it('produces Monday-first 7-day local week calendar dates via getWeekDates', () => {
    const anchor = new Date(2026, 10, 18, 12, 0, 0); // Wednesday Nov 18, 2026
    const week = getWeekDates(anchor);
    assert.strictEqual(week.length, 7);
    assert.strictEqual(week[0], '2026-11-16'); // Monday
    assert.strictEqual(week[6], '2026-11-22'); // Sunday
  });
});

// =============================================================================
// F02: Nutrition Diary, Food Library & Recipe Builder
// =============================================================================
describe('F02: Nutrition Diary, Food Library & Recipe Builder', () => {
  it('provides 300+ verified TACO/USDA food items with searchable names and macros', () => {
    assert.ok(mockFoodLibrary.length >= 300, `Expected >= 300 foods, found ${mockFoodLibrary.length}`);
    const rice = mockFoodLibrary.find((f) => f.name.toLowerCase().includes('rice') || f.name.toLowerCase().includes('arroz'));
    assert.ok(rice && rice.calories > 0);
  });

  it('computes accurate total and per-serving macros for multi-serving composite recipes', () => {
    const summary = calculateRecipeTotals(
      [
        { id: '1', name: 'Oats', amount: 100, unit: 'g', calories: 380, protein: 13, carbs: 66, fat: 7 },
        { id: '2', name: 'Whey', amount: 60, unit: 'g', calories: 240, protein: 48, carbs: 4, fat: 2 },
      ],
      2
    );
    assert.strictEqual(summary.total.calories, 620);
    assert.strictEqual(summary.perServing.calories, 310);
    assert.strictEqual(summary.perServing.protein, 30.5);
  });

  it('scales ingredient nutrition proportionally from base FoodItem serving size', () => {
    const food = mockFoodLibrary[0];
    const scaled = scaleIngredientFromFood(food, food.servingSize * 2);
    assert.ok(Math.abs(scaled.calories - food.calories * 2) <= 1);
    assert.ok(Math.abs(scaled.protein - food.protein * 2) <= 0.5);
  });

  it('parses localized decimal commas and dot decimals cleanly via parseNumericInput', () => {
    const br = parseNumericInput('185,5', { min: 0, max: 10000 });
    const us = parseNumericInput('79.25', { min: 20, max: 350 });
    assert.strictEqual(br.error, undefined);
    assert.strictEqual(br.value, 185.5);
    assert.strictEqual(us.error, undefined);
    assert.strictEqual(us.value, 79.25);
  });

  it('renders FoodView with meal groups and macro totals from seeded loggedFoods', async () => {
    const today = getLocalDateString();
    const meals: LoggedFood[] = [
      {
        id: 'lf-1',
        foodId: 'f-1',
        mealType: 'breakfast',
        name: 'Scrambled Pasture Eggs',
        servingCount: 1,
        servingSize: 150,
        servingUnit: 'g',
        calories: 220,
        protein: 19,
        carbs: 2,
        fat: 15,
        loggedAt: `${today}T08:30:00.000Z`,
      },
      {
        id: 'lf-2',
        foodId: 'f-2',
        mealType: 'dinner',
        name: 'Grilled Wild Salmon',
        servingCount: 1,
        servingSize: 200,
        servingUnit: 'g',
        calories: 410,
        protein: 44,
        carbs: 0,
        fat: 24,
        loggedAt: `${today}T19:00:00.000Z`,
      },
    ];
    const html = await renderWithFitnessState(
      ['src/components/food/FoodView.tsx'],
      (mods) => React.createElement(mods['src/components/food/FoodView.tsx'].FoodView, { onOpenAddModal: () => {} }),
      { loggedFoods: meals }
    );
    assert.ok(html.includes('Scrambled Pasture Eggs'));
    assert.ok(html.includes('Grilled Wild Salmon'));
    assert.ok(html.includes('630'));
  });
});

// =============================================================================
// F03: AI Meal Estimation, Coaching, Routine Gen & Shared Gemini Client
// =============================================================================
describe('F03: AI Meal Estimation, Coaching, Routine Gen & Shared Gemini Client', () => {
  it('exposes shared generateGeminiJson contract in src/services/geminiClient.ts (R1)', async () => {
    const client = await importModule('src/services/geminiClient.ts');
    assert.strictEqual(typeof client.generateGeminiJson, 'function');
  });

  it('estimates itemized meal macros offline at zero cost when no Gemini key is provided', async () => {
    const result = await estimateMealWithAi('2 eggs, 150g grilled chicken breast, 100g white rice');
    assert.ok(result.items.length >= 2);
    const totalCalories = result.items.reduce((s, x) => s + x.calories, 0);
    assert.ok(totalCalories > 250 && totalCalories < 1200);
  });

  it('generates grounded weekly coaching narrative offline across goals', async () => {
    const insight = await generateNarrativeInsight({
      profile: { ...makeMinimalFitnessState().profile, goal: 'fat_loss' },
      review: {
        id: 'rev-1',
        weekEndDate: '2026-11-17',
        avgCalorieIntake: 2050,
        avgProteinIntake: 170,
        avgWeightTrendKg: 79.4,
        weightDeltaKg: -0.45,
        estimatedTdee: 2550,
        confidenceScore: 0.85,
        proposedCalorieTarget: 2050,
        currentCalorieTarget: 2050,
        adjustmentDelta: 0,
        reason: 'Tracking on target',
        status: 'pending',
      },
      completedWorkoutsCount: 4,
      avgDailyWaterMl: 2800,
    });
    assert.ok(insight.headline.length > 5);
    assert.ok(insight.story.length > 20);
  });

  it('generates workout routines constrained strictly to known library exercise IDs', async () => {
    const draft = await generateRoutineDraft(
      { focus: 'hypertrophy', daysPerWeek: 4, equipment: 'all', sessionLengthMinutes: 60 },
      mockExercises
    );
    const validIds = new Set(mockExercises.map((e) => e.id));
    assert.ok(draft.exercises.length >= 3);
    for (const ex of draft.exercises) {
      assert.ok(validIds.has(ex.exerciseId), `Unexpected exerciseId ${ex.exerciseId}`);
    }
  });

  it('looks up and scales OpenFoodFacts product nutrition via network boundary', async () => {
    const mockFetch = async () =>
      new Response(
        JSON.stringify({
          status: 1,
          product: {
            product_name: 'Greek Yogurt Plain',
            brands: 'Fage',
            serving_size: '150g',
            nutriments: {
              'energy-kcal_100g': 60,
              proteins_100g: 10,
              carbohydrates_100g: 4,
              fat_100g: 0,
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    const res = await lookupBarcodeOpenFoodFacts('0012345678905', mockFetch as typeof fetch);
    assert.strictEqual(res.found, true);
    assert.strictEqual(res.food?.name, 'Greek Yogurt Plain');
    const parsed = parseOpenFoodFactsProduct(
      {
        status: 1,
        product: {
          product_name: 'Oat Milk',
          nutriments: { 'energy-kcal_serving': 120, proteins_serving: 3, carbohydrates_serving: 16, fat_serving: 5 },
        },
      },
      '11111111'
    );
    assert.strictEqual(parsed.found, true);
    assert.strictEqual(parsed.food?.calories, 120);
  });
});

// =============================================================================
// F04: Strength Training, Rest Clock & Barbell Plate Visibility
// =============================================================================
describe('F04: Strength Training, Rest Clock & Barbell Plate Visibility', () => {
  it('computes symmetric barbell plate breakdown in kg and lbs', () => {
    const metric = calculateBarbellPlates(100, 20, 'kg');
    assert.strictEqual(metric.achievableTotalWeight, 100);
    assert.strictEqual(metric.platesPerSide[0].weight, 25);
    assert.strictEqual(metric.platesPerSide[0].countPerSide, 1);
    assert.strictEqual(metric.platesPerSide[1].weight, 15);
    assert.strictEqual(metric.platesPerSide[1].countPerSide, 1);

    const imperial = calculateBarbellPlates(225, 45, 'lbs');
    assert.strictEqual(imperial.achievableTotalWeight, 225);
    assert.strictEqual(imperial.platesPerSide[0].weight, 45);
    assert.strictEqual(imperial.platesPerSide[0].countPerSide, 2);
  });

  it('derives rest timer remaining time strictly from clock timestamps and supports +30s extension', () => {
    const t0 = 1_700_000_000_000;
    const clock = startRestTimer(90, t0)!;
    assert.strictEqual(computeRestRemainingSeconds(clock, t0 + 30_000), 60);
    const extended = extendRestTimer(clock, 30, t0 + 30_000);
    assert.ok(extended);
    assert.strictEqual(computeRestRemainingSeconds(extended, t0 + 30_000), 90);
  });

  it('computes Epley 1RM and working workout volume excluding warmup sets', () => {
    assert.strictEqual(calculate1RM(100, 10), 133.3);
    const vol = calculateWorkoutVolume([
      {
        sets: [
          { actualWeightKg: 60, actualReps: 10, isCompleted: true, setType: 'warmup' },
          { actualWeightKg: 100, actualReps: 5, isCompleted: true, setType: 'normal' },
          { actualWeightKg: 100, actualReps: 5, isCompleted: false, setType: 'normal' },
        ],
      },
    ]);
    assert.strictEqual(vol, 500);
  });

  it('shows barbell plate calculator trigger on Barbell exercises in TrainView', async () => {
    const barbellEx = mockExercises.find((e) => e.equipment === 'Barbell')!;
    const html = await renderWithFitnessState(
      ['src/components/train/TrainView.tsx'],
      (mods) => React.createElement(mods['src/components/train/TrainView.tsx'].TrainView),
      {
        activeWorkout: {
          name: 'Barbell Push',
          startTime: new Date().toISOString(),
          exercises: [
            {
              exerciseId: barbellEx.id,
              exerciseName: barbellEx.name,
              sets: [{ id: 's1', setNumber: 1, targetWeightKg: 80, targetReps: 5, actualWeightKg: 80, actualReps: 5, isCompleted: false }],
            },
          ],
        },
      }
    );
    assert.ok(html.includes('Barbell Plate Calculator') || html.includes('Plate Calculator'));
  });

  it('hides barbell plate calculator trigger on Machine exercises in TrainView (R3)', async () => {
    const machineEx = mockExercises.find((e) => e.equipment === 'Machine')!;
    const html = await renderWithFitnessState(
      ['src/components/train/TrainView.tsx'],
      (mods) => React.createElement(mods['src/components/train/TrainView.tsx'].TrainView),
      {
        activeWorkout: {
          name: 'Machine Day',
          startTime: new Date().toISOString(),
          exercises: [
            {
              exerciseId: machineEx.id,
              exerciseName: machineEx.name,
              sets: [{ id: 's1', setNumber: 1, targetWeightKg: 60, targetReps: 10, actualWeightKg: 60, actualReps: 10, isCompleted: false }],
            },
          ],
        },
      }
    );
    assert.strictEqual(
      html.includes('Open Barbell Plate Calculator'),
      false,
      'Machine exercises must not show the Barbell Plate Calculator trigger'
    );
  });
});

// =============================================================================
// F05: Machine-Assisted Exercises & Effective Load Math (R3)
// =============================================================================
describe('F05: Machine-Assisted Exercises & Effective Load Math (R3)', () => {
  it('flags assisted machine exercises in mockExercises with assisted metadata', () => {
    const assistedPullUp = mockExercises.find((e) => e.name.toLowerCase().includes('assisted pull-up')) as any;
    const assistedDip = mockExercises.find((e) => e.name.toLowerCase().includes('assisted dip')) as any;
    assert.ok(assistedPullUp, 'Assisted Pull-Up Machine must exist');
    assert.ok(assistedDip, 'Assisted Dip Machine must exist');
    assert.ok(
      assistedPullUp.isBodyweightAssisted === true || assistedPullUp.assistanceMode === 'bodyweight_minus_load',
      'Assisted Pull-Up Machine must declare bodyweight-assisted metadata'
    );
    assert.ok(
      assistedDip.isBodyweightAssisted === true || assistedDip.assistanceMode === 'bodyweight_minus_load',
      'Assisted Dip Machine must declare bodyweight-assisted metadata'
    );
  });

  it('displays effective load (bodyWeight - assistanceWeight) for Assisted Pull-Up Machine in TrainView', async () => {
    const assistedPullUp = mockExercises.find((e) => e.name.toLowerCase().includes('assisted pull-up'))!;
    const html = await renderWithFitnessState(
      ['src/components/train/TrainView.tsx'],
      (mods) => React.createElement(mods['src/components/train/TrainView.tsx'].TrainView),
      {
        profile: { ...makeMinimalFitnessState().profile, weightKg: 82 },
        weights: [{ date: '2026-12-26', weightKg: 82 }],
        activeWorkout: {
          name: 'Assisted Pull',
          startTime: new Date().toISOString(),
          exercises: [
            {
              exerciseId: assistedPullUp.id,
              exerciseName: assistedPullUp.name,
              sets: [{ id: 's1', setNumber: 1, targetWeightKg: 22, targetReps: 8, actualWeightKg: 22, actualReps: 8, isCompleted: true }],
            },
          ],
        },
      }
    );
    assert.ok(html.includes('60'), 'Expected effective load 60 kg (82 - 22) to be rendered');
  });

  it('displays effective load for Assisted Dip Machine and omits barbell plate trigger', async () => {
    const assistedDip = mockExercises.find((e) => e.name.toLowerCase().includes('assisted dip'))!;
    const html = await renderWithFitnessState(
      ['src/components/train/TrainView.tsx'],
      (mods) => React.createElement(mods['src/components/train/TrainView.tsx'].TrainView),
      {
        profile: { ...makeMinimalFitnessState().profile, weightKg: 78 },
        weights: [{ date: '2026-12-26', weightKg: 78 }],
        activeWorkout: {
          name: 'Assisted Dip Session',
          startTime: new Date().toISOString(),
          exercises: [
            {
              exerciseId: assistedDip.id,
              exerciseName: assistedDip.name,
              sets: [{ id: 's1', setNumber: 1, targetWeightKg: 18, targetReps: 10, actualWeightKg: 18, actualReps: 10, isCompleted: true }],
            },
          ],
        },
      }
    );
    assert.ok(html.includes('60'), 'Expected effective load 60 kg (78 - 18) to be rendered');
    assert.strictEqual(html.includes('Open Barbell Plate Calculator'), false);
  });

  it('updates effective load when user bodyWeight changes for identical machine assistance', async () => {
    const assistedPullUp = mockExercises.find((e) => e.name.toLowerCase().includes('assisted pull-up'))!;
    const renderForBw = (bw: number) =>
      renderWithFitnessState(
        ['src/components/train/TrainView.tsx'],
        (mods) => React.createElement(mods['src/components/train/TrainView.tsx'].TrainView),
        {
          profile: { ...makeMinimalFitnessState().profile, weightKg: bw },
          weights: [{ date: '2026-12-26', weightKg: bw }],
          activeWorkout: {
            name: 'Assisted Test',
            startTime: new Date().toISOString(),
            exercises: [
              {
                exerciseId: assistedPullUp.id,
                exerciseName: assistedPullUp.name,
                sets: [{ id: 's1', setNumber: 1, targetWeightKg: 25, targetReps: 8, actualWeightKg: 25, actualReps: 8, isCompleted: true }],
              },
            ],
          },
        }
      );
    const htmlHeavy = await renderForBw(93);
    const htmlLight = await renderForBw(71);
    assert.ok(htmlHeavy.includes('68'), 'Expected 93 - 25 = 68 kg effective load');
    assert.ok(htmlLight.includes('46'), 'Expected 71 - 25 = 46 kg effective load');
  });

  it('computes effective load volume using (BW - assistance) when assisted exercise metadata is supplied', async () => {
    const engine = await importModule('src/utils/engine.ts');
    const assistedPullUp = mockExercises.find((e) => e.name.toLowerCase().includes('assisted pull-up')) as any;
    assert.ok(
      assistedPullUp.isBodyweightAssisted === true || assistedPullUp.assistanceMode === 'bodyweight_minus_load',
      'Assisted exercise must be flagged before volume calculation'
    );
    const vol = (engine.calculateWorkoutVolume as any)(
      [
        {
          exerciseId: assistedPullUp.id,
          isBodyweightAssisted: true,
          sets: [{ actualWeightKg: 20, actualReps: 10, isCompleted: true, setType: 'normal' }],
        },
      ],
      false,
      { userBodyWeightKg: 80, exercisesById: { [assistedPullUp.id]: assistedPullUp } }
    );
    assert.strictEqual(vol, 600);
  });
});

// =============================================================================
// F06: Cardio Logging, Pace/Speed Formatting & MET Calories
// =============================================================================
describe('F06: Cardio Logging, Pace/Speed Formatting & MET Calories', () => {
  it('formats pace from minutes and distance in both metric and imperial', () => {
    assert.strictEqual(formatPace(25, 5, 'metric'), '5:00');
    assert.strictEqual(formatPace(25, 5, 'imperial'), '8:03');
  });

  it('formats pace from seconds/km with unit suffixes', () => {
    assert.strictEqual(formatPace(300, 'metric'), '5:00 /km');
    assert.strictEqual(formatPace(300, 'imperial'), '8:03 /mi');
  });

  it('formats speed in km/h and mph accurately', () => {
    assert.strictEqual(formatSpeed(20, 'metric'), '20.0 km/h');
    assert.strictEqual(formatSpeed(20, 'imperial'), '12.4 mph');
  });

  it('aggregates cardio totals, longest distance, and fastest pace/speed', () => {
    const sessions: CardioSession[] = [
      { id: 'c1', type: 'running', date: '2026-11-10', durationMinutes: 30, distanceKm: 6, caloriesBurned: 420 },
      { id: 'c2', type: 'running', date: '2026-11-12', durationMinutes: 45, distanceKm: 10, caloriesBurned: 680 },
    ];
    const stats = calculateCardioStats(sessions);
    assert.strictEqual(stats.sessionCount, 2);
    assert.strictEqual(stats.totalDistanceKm, 16);
    assert.strictEqual(stats.longestDistanceKm, 10);
    assert.strictEqual(stats.bestPaceMinPerKm, '4:30');
    assert.strictEqual(stats.totalCaloriesBurned, 1100);
  });

  it('segments cardio personal records by activity modality', () => {
    const sessions: CardioSession[] = [
      { id: 'c1', type: 'running', date: '2026-11-10', durationMinutes: 30, distanceKm: 6, caloriesBurned: 420 },
      { id: 'c2', type: 'cycling', date: '2026-11-12', durationMinutes: 60, distanceKm: 30, caloriesBurned: 650 },
    ];
    const runStats = calculateCardioStats(sessions, 'running');
    const cycleStats = calculateCardioStats(sessions, 'cycling');
    assert.strictEqual(runStats.longestDistanceKm, 6);
    assert.strictEqual(cycleStats.longestDistanceKm, 30);
  });
});

// =============================================================================
// F07: Progress Analytics, Adaptive TDEE & 12-Week Weight Projection Cone
// =============================================================================
describe('F07: Progress Analytics, Adaptive TDEE & 12-Week Weight Projection Cone', () => {
  const buildSeries = (): { weights: WeightRecord[]; foods: LoggedFood[] } => {
    const weights: WeightRecord[] = [];
    const foods: LoggedFood[] = [];
    const base = new Date();
    for (let i = 14; i >= 0; i--) {
      const d = new Date(base.getTime() - i * 86400000);
      const ds = getLocalDateString(d);
      weights.push({ date: ds, weightKg: Number((80 - (14 - i) * 0.06).toFixed(2)) });
      foods.push({
        id: `f-${i}`,
        foodId: 'f-1',
        mealType: 'lunch',
        name: 'Balanced Bowl',
        servingCount: 1,
        servingSize: 1,
        servingUnit: 'serving',
        calories: 2100,
        protein: 170,
        carbs: 220,
        fat: 60,
        loggedAt: `${ds}T12:30:00.000Z`,
      });
    }
    return { weights, foods };
  };

  it('smooths weight fluctuations chronologically using EWMA', () => {
    const smoothed = calculateWeightTrend([
      { date: '2026-11-02', weightKg: 81.0 },
      { date: '2026-11-01', weightKg: 80.0 },
      { date: '2026-11-03', weightKg: 80.2 },
    ]);
    assert.strictEqual(smoothed[0].date, '2026-11-01');
    assert.strictEqual(smoothed[0].trendWeightKg, 80);
    assert.ok(smoothed[1].trendWeightKg > 80 && smoothed[1].trendWeightKg < 81);
  });

  it('estimates Adaptive TDEE and inferred actual intake from 15-day history', () => {
    const { weights, foods } = buildSeries();
    const tdee = calculateAdaptiveTDEE(weights, foods, 21);
    assert.ok(tdee.estimatedTdee >= 2100 && tdee.estimatedTdee <= 3000);
    assert.ok(typeof tdee.inferredActualIntake === 'number' && tdee.inferredActualIntake > 1500);
    assert.strictEqual(tdee.isConfident, true);
  });

  it('generates bounded weekly target adjustment rounded to 25 kcal increments', () => {
    const proposal = generateWeeklyAdjustmentProposal(2600, 2200, -0.5, 0.8);
    assert.strictEqual(Math.abs(proposal.adjustmentDelta % 25), 0);
    assert.ok(proposal.adjustmentDelta >= -200 && proposal.adjustmentDelta <= 200);
    assert.strictEqual(proposal.proposedTarget, 2200 + proposal.adjustmentDelta);
  });

  it('models 12-week p10/p50/p90 weight projection cone and target arrival date', () => {
    const proj = calculateWeightTrendProjection(80, 75, -0.5, undefined, '2026-11-17', 12);
    assert.strictEqual(proj.projectionPoints.length, 12);
    assert.strictEqual(proj.isMovingTowardGoal, true);
    assert.ok(proj.estimatedArrivalDate && proj.daysToGoal && proj.daysToGoal > 60);
    const w12 = proj.projectionPoints[11];
    assert.ok(w12.aggressiveKg < w12.medianKg && w12.medianKg < w12.conservativeKg);
  });

  it('renders ProgressView displaying Adaptive TDEE and Weight Projection sections', async () => {
    const { weights, foods } = buildSeries();
    const html = await renderWithFitnessState(
      ['src/components/progress/ProgressView.tsx'],
      (mods) =>
        React.createElement(mods['src/components/progress/ProgressView.tsx'].ProgressView, {
          onOpenWeeklyReview: () => {},
          onOpenWeighInModal: () => {},
        }),
      { weights, loggedFoods: foods }
    );
    assert.ok(html.includes('TDEE') || html.includes('Expenditure'));
    assert.ok(html.includes('12-Week') || html.includes('Projection') || html.includes('Proje'));
  });

  it('excludes partial low-calorie days (< 1000 kcal) from dragging Adaptive TDEE downward (R3 i56w8)', () => {
    const weights: WeightRecord[] = [];
    const completeFoods: LoggedFood[] = [];
    const base = new Date();
    for (let i = 13; i >= 0; i--) {
      const ds = getLocalDateString(new Date(base.getFullYear(), base.getMonth(), base.getDate() - i));
      weights.push({ date: ds, weightKg: Number((80 - (13 - i) * 0.04).toFixed(2)) });
      if (i >= 4) {
        completeFoods.push({
          id: `comp-${i}`,
          foodId: 'f-1',
          mealType: 'lunch',
          name: 'Full Day Meals',
          servingCount: 1,
          servingSize: 1,
          servingUnit: 'serving',
          calories: 2500,
          protein: 180,
          carbs: 260,
          fat: 75,
          loggedAt: `${ds}T12:00:00.000Z`,
        });
      }
    }
    const partialFoods: LoggedFood[] = [3, 2, 1, 0].map((i) => {
      const ds = getLocalDateString(new Date(base.getFullYear(), base.getMonth(), base.getDate() - i));
      return {
        id: `part-${i}`,
        foodId: 'f-2',
        mealType: 'snack',
        name: 'Morning Coffee',
        servingCount: 1,
        servingSize: 1,
        servingUnit: 'cup',
        calories: 350,
        protein: 8,
        carbs: 30,
        fat: 18,
        loggedAt: `${ds}T09:00:00.000Z`,
      };
    });

    const withoutPartial = calculateAdaptiveTDEE(weights, completeFoods, 21);
    const withPartial = calculateAdaptiveTDEE(weights, [...completeFoods, ...partialFoods], 21);
    assert.strictEqual(withPartial.excludedPartialDaysCount, 4);
    assert.strictEqual(withPartial.loggedDaysCount, 10);
    assert.strictEqual(withPartial.avgDailyIntake, 2500);
    assert.strictEqual(withPartial.estimatedTdee, withoutPartial.estimatedTdee);
  });

  it('computes 7-day moving average weekly inferred intake, balance, and mismatch and renders in ProgressView (R3 qubjd)', async () => {
    const weights: WeightRecord[] = [];
    const foods: LoggedFood[] = [];
    const base = new Date();
    for (let i = 20; i >= 0; i--) {
      const ds = getLocalDateString(new Date(base.getFullYear(), base.getMonth(), base.getDate() - i));
      const weightKg = i >= 14 ? 81.0 : i >= 7 ? 80.0 : 79.3;
      weights.push({ date: ds, weightKg });
      if (i <= 13) {
        foods.push({
          id: `wk-f-${i}`,
          foodId: 'f-1',
          mealType: 'dinner',
          name: 'Daily Ration',
          servingCount: 1,
          servingSize: 1,
          servingUnit: 'serving',
          calories: 2000,
          protein: 160,
          carbs: 200,
          fat: 60,
          loggedAt: `${ds}T18:00:00.000Z`,
        });
      }
    }

    const weeks = calculateWeeklyInferredIntake(weights, foods, 2500, 4);
    assert.ok(weeks.length >= 2);
    assert.strictEqual(weeks[0].weeklyWeightDeltaKg, -0.7);
    assert.strictEqual(weeks[0].dailyBalanceKcal, -770);
    assert.strictEqual(weeks[0].inferredDailyIntakeKcal, 1730);
    assert.strictEqual(weeks[0].loggedAvgKcal, 2000);
    assert.strictEqual(weeks[0].mismatchKcal, -270);

    const html = await renderWithFitnessState(
      ['src/components/progress/ProgressView.tsx'],
      (mods) =>
        React.createElement(mods['src/components/progress/ProgressView.tsx'].ProgressView, {
          onOpenWeeklyReview: () => {},
          onOpenWeighInModal: () => {},
        }),
      { weights, loggedFoods: foods }
    );
    assert.ok(html.includes('Weekly Inferred Intake'));
    assert.ok(html.includes('kcal/d inferred'));
    assert.ok(html.includes('kcal/d deficit'));
  });

  it('renders dual-curve 12-week weight projection comparing target calories vs mean logged intake (R3 l4wio)', async () => {
    const weights: WeightRecord[] = [];
    const foods: LoggedFood[] = [];
    const base = new Date();
    for (let i = 13; i >= 0; i--) {
      const ds = getLocalDateString(new Date(base.getFullYear(), base.getMonth(), base.getDate() - i));
      weights.push({ date: ds, weightKg: 80.0 });
      foods.push({
        id: `dc-f-${i}`,
        foodId: 'f-1',
        mealType: 'lunch',
        name: 'High Intake Day',
        servingCount: 1,
        servingSize: 1,
        servingUnit: 'serving',
        calories: 2700,
        protein: 180,
        carbs: 300,
        fat: 85,
        loggedAt: `${ds}T13:00:00.000Z`,
      });
    }

    const html = await renderWithFitnessState(
      ['src/components/progress/WeightProjectionCard.tsx'],
      (mods) => React.createElement(mods['src/components/progress/WeightProjectionCard.tsx'].WeightProjectionCard),
      {
        weights,
        loggedFoods: foods,
        profile: {
          ...makeMinimalFitnessState().profile,
          targetWeightKg: 75,
          targets: {
            calories: 2000,
            proteinGrams: 180,
            carbsGrams: 200,
            fatGrams: 60,
            waterMl: 3000,
          },
        },
      }
    );

    assert.ok(html.includes('Target (2000 kcal)'));
    assert.ok(html.includes('Mean Logged (2700 kcal)'));
    assert.ok(html.includes('Target Plan (p50)'));
    assert.ok(html.includes('Mean Intake (2700 kcal)'));
    assert.ok(html.includes('stroke-dasharray="5 3"'));
  });
});

// =============================================================================
// F08: Chart Rendering, Tooltip Non-Clipping & X-Axis Non-Overlap (R3)
// =============================================================================
describe('F08: Chart Rendering, Tooltip Non-Clipping & X-Axis Non-Overlap (R3)', () => {
  const extractXPositions = (svgHtml: string): number[] => {
    const matches = [...svgHtml.matchAll(/<text[^>]*\bx="([0-9.]+)"[^>]*>/g)];
    return matches.map((m) => parseFloat(m[1])).sort((a, b) => a - b);
  };

  it('renders TrendChart SVG polyline and screen-reader accessible data table', () => {
    const html: string = renderToStaticMarkup(
      React.createElement(TrendChart, {
        title: 'Weight Trend',
        data: [
          { xLabel: 'Nov 10', primaryValue: 80.1, secondaryValue: 80.4, unit: 'kg' },
          { xLabel: 'Nov 11', primaryValue: 79.9, secondaryValue: 79.8, unit: 'kg' },
          { xLabel: 'Nov 12', primaryValue: 79.8, secondaryValue: 80.0, unit: 'kg' },
        ],
      })
    );
    assert.ok(html.includes('<polyline'));
    assert.ok(html.includes('<table>'));
    assert.ok(html.includes('Weight Trend data history'));
  });

  it('prevents overlapping x-axis tick labels across 6, 8, 11, and 16 cardio/weight points', () => {
    for (const count of [6, 8, 11, 16]) {
      const data = Array.from({ length: count }, (_, i) => ({
        xLabel: `Nov ${String(i + 1).padStart(2, '0')}`,
        primaryValue: 10 + i * 0.5,
      }));
      const html: string = renderToStaticMarkup(
        React.createElement(TrendChart, { title: `Cardio ${count}`, data })
      );
      const xs = extractXPositions(html);
      for (let i = 1; i < xs.length; i++) {
        const gap = xs[i] - xs[i - 1];
        assert.ok(
          gap >= 45,
          `Adjacent x-axis labels overlap at n=${count}: x=${xs[i - 1].toFixed(1)} and x=${xs[i].toFixed(1)} (gap=${gap.toFixed(1)})`
        );
      }
    }
  });

  it('renders TrendChart without overflow-hidden on the tooltip-hosting wrapper', () => {
    const html: string = renderToStaticMarkup(
      React.createElement(TrendChart, {
        title: 'Cardio Pace',
        data: [
          { xLabel: 'D1', primaryValue: 5.1 },
          { xLabel: 'D2', primaryValue: 5.0 },
        ],
      })
    );
    assert.strictEqual(html.includes('overflow-hidden'), false);
    assert.ok(html.includes('overflow-visible'));
  });

  it('renders WeightProjectionConeChart in metric and imperial without overflow clipping', () => {
    const proj = calculateWeightTrendProjection(80, 75, -0.5, undefined, '2026-11-17', 12);
    const html: string = renderToStaticMarkup(
      React.createElement(WeightProjectionConeChart, { projection: proj, unitSystem: 'imperial' })
    );
    assert.ok(html.includes('lbs'));
    assert.strictEqual(html.includes('overflow-hidden'), false);
  });

  it('renders ProgressView chart cards without overflow-hidden clipping tooltip popups', async () => {
    const today = getLocalDateString();
    const html = await renderWithFitnessState(
      ['src/components/progress/ProgressView.tsx'],
      (mods) =>
        React.createElement(mods['src/components/progress/ProgressView.tsx'].ProgressView, {
          onOpenWeeklyReview: () => {},
          onOpenWeighInModal: () => {},
        }),
      {
        weights: [
          { date: today, weightKg: 80 },
          { date: getLocalDateString(new Date(Date.now() - 86400000)), weightKg: 80.3 },
          { date: getLocalDateString(new Date(Date.now() - 2 * 86400000)), weightKg: 80.5 },
        ],
      }
    );
    assert.strictEqual(
      /class="[^"]*overflow-hidden[^"]*"[^>]*>[\s\S]{0,400}<svg[^>]*viewBox="0 0 340/.test(html),
      false,
      'Chart card container must not apply overflow-hidden around SVG/tooltip'
    );
  });
});

// =============================================================================
// F09: Mind, Stoic Reflection, Affective Weather & Brand Hygiene
// =============================================================================
describe('F09: Mind, Stoic Reflection, Affective Weather & Brand Hygiene', () => {
  it('renders AffectiveWeatherSelector with 4 emotional weather quadrants and context tags', () => {
    const html: string = renderToStaticMarkup(
      React.createElement(AffectiveWeatherSelector, {
        selectedWeather: 'clear',
        onSelectWeather: () => {},
        selectedEmotion: 'Calm',
        onSelectEmotion: () => {},
        selectedTags: ['clarity'],
        onToggleTag: () => {},
      })
    );
    assert.ok(html.includes('Calm'));
    assert.ok(html.toLowerCase().includes('clarity'));
  });

  it('renders MindView with Stoic rituals, Intellect, Philia, and Socratic advisor', async () => {
    const html = await renderWithFitnessState(
      ['src/components/mind/MindView.tsx'],
      (mods) =>
        React.createElement(mods['src/components/mind/MindView.tsx'].MindView, {
          onOpenReflectionModal: () => {},
          onOpenBreathworkModal: () => {},
          onOpenDichotomyModal: () => {},
          onOpenMoodCheckIn: () => {},
          onOpenLearningModal: () => {},
          onOpenRelationshipModal: () => {},
        }),
      {
        reflections: [
          {
            id: 'ref-1',
            date: getLocalDateString(),
            type: 'morning',
            promptAnswers: { focus: 'Focus on what is up to me' },
            affectiveWeather: 'clear',
            createdAt: new Date().toISOString(),
          },
        ],
      }
    );
    assert.ok(html.includes('Focus on what is up to me') || html.toLowerCase().includes('morning'));
  });

  it('removes proprietary brand references from AffectiveWeatherSelector (R3)', () => {
    const html: string = renderToStaticMarkup(
      React.createElement(AffectiveWeatherSelector, {
        selectedWeather: 'clear',
        onSelectWeather: () => {},
        selectedEmotion: 'Calm',
        onSelectEmotion: () => {},
        selectedTags: [],
        onToggleTag: () => {},
      })
    );
    assertNoProprietaryBrands(html, 'AffectiveWeatherSelector');
  });

  it('removes proprietary brand references from WeightProjectionCard (R3)', async () => {
    const html = await renderWithFitnessState(
      ['src/components/progress/WeightProjectionCard.tsx'],
      (mods) => React.createElement(mods['src/components/progress/WeightProjectionCard.tsx'].WeightProjectionCard)
    );
    assertNoProprietaryBrands(html, 'WeightProjectionCard');
  });

  it('contains zero proprietary brand references across rendered ProgressView and TodayView (R3)', async () => {
    const progressHtml = await renderWithFitnessState(
      ['src/components/progress/ProgressView.tsx'],
      (mods) =>
        React.createElement(mods['src/components/progress/ProgressView.tsx'].ProgressView, {
          onOpenWeeklyReview: () => {},
          onOpenWeighInModal: () => {},
        })
    );
    const todayHtml = await renderWithFitnessState(
      ['src/components/today/TodayView.tsx'],
      (mods) =>
        React.createElement(mods['src/components/today/TodayView.tsx'].TodayView, {
          onOpenFoodModal: () => {},
          onOpenWeighInModal: () => {},
          onOpenWeeklyReview: () => {},
          onNavigateTab: () => {},
        })
    );
    assertNoProprietaryBrands(progressHtml, 'ProgressView');
    assertNoProprietaryBrands(todayHtml, 'TodayView');
  });
});

// =============================================================================
// F10: Systems, Habits, Telos Organization & Non-Resurrection
// =============================================================================
describe('F10: Systems, Habits, Telos Organization & Non-Resurrection', () => {
  it('supplies valid starter habits, friction interventions, goals, and projects', () => {
    assert.ok(defaultStarterHabits.length >= 1);
    assert.ok(defaultStarterFrictionInterventions.length >= 1);
    assert.ok(defaultStarterGoals.length >= 1);
    assert.ok(defaultStarterProjects.length >= 1);
  });

  it('computes consecutive habit streaks anchored on today or yesterday regardless of date order', () => {
    const ref = new Date(2026, 10, 17, 12, 0, 0);
    assert.strictEqual(
      calculateConsecutiveStreak(['2026-11-15', '2026-11-17', '2026-11-16'], ref),
      3
    );
    assert.strictEqual(
      calculateConsecutiveStreak(['2026-11-16', '2026-11-15'], ref),
      2
    );
  });

  it('renders MindView with habits, minimum viable actions, and streaks', async () => {
    const today = getLocalDateString();
    const html = await renderWithFitnessState(
      ['src/components/mind/MindView.tsx'],
      (mods) => React.createElement(mods['src/components/mind/MindView.tsx'].MindView),
      {
        habits: [
          {
            id: 'h-custom-1',
            title: 'Evening Stoic Journaling',
            purpose: 'Clarity before sleep',
            area: 'mind_growth',
            frequency: 'daily',
            triggerCue: 'After herbal tea',
            minimumViableAction: 'Write 1 sentence',
            timeOfDay: 'evening',
            isNonNegotiable: true,
            completedDates: [today],
            createdAt: new Date().toISOString(),
          },
        ],
      }
    );
    assert.ok(html.includes('Evening Stoic Journaling'));
    assert.ok(html.includes('Write 1 sentence'));
  });

  it('does NOT resurrect deleted starter habits/goals/tasks when localStorage explicitly stores empty arrays (R1)', async () => {
    const html = await renderWithFitnessState(
      ['src/components/mind/MindView.tsx'],
      (mods) => React.createElement(mods['src/components/mind/MindView.tsx'].MindView),
      {
        habits: [],
        goals: [],
        projects: [],
        tasks: [],
        frictionInterventions: [],
      }
    );
    assert.strictEqual(
      html.includes(defaultStarterHabits[0].title),
      false,
      `Starter habit "${defaultStarterHabits[0].title}" was resurrected despite empty persisted array`
    );
  });

  it('renders TodayView priority disciplines reflecting seeded tasks and habits', async () => {
    const html = await renderWithFitnessState(
      ['src/components/today/TodayView.tsx'],
      (mods) =>
        React.createElement(mods['src/components/today/TodayView.tsx'].TodayView, {
          onOpenFoodModal: () => {},
          onOpenWeighInModal: () => {},
          onOpenWeeklyReview: () => {},
          onNavigateTab: () => {},
        }),
      {
        habits: [
          {
            id: 'h-t1',
            title: 'Morning Walk',
            purpose: 'Sunlight & movement',
            area: 'health',
            frequency: 'daily',
            triggerCue: 'After waking',
            minimumViableAction: 'Walk 5 min',
            timeOfDay: 'morning',
            isNonNegotiable: true,
            completedDates: [],
            createdAt: new Date().toISOString(),
          },
        ],
      }
    );
    assert.ok(html.includes('Morning Walk'));
  });

  it('renders interactive 7-day retroactive habit controls in MindView and restores streak on backfill (R3 zvb3u)', async () => {
    const localDay = (daysAgo: number) => {
      const d = new Date();
      d.setDate(d.getDate() - daysAgo);
      return getLocalDateString(d);
    };
    const todayStr = localDay(0);
    const yesterdayStr = localDay(1);
    const twoDaysAgoStr = localDay(2);
    const sixDaysAgoStr = localDay(6);

    const html = await renderWithFitnessState(
      ['src/components/mind/MindView.tsx'],
      (mods) => React.createElement(mods['src/components/mind/MindView.tsx'].MindView),
      {
        habits: [
          {
            id: 'h-retro-1',
            title: 'Cold Plunge',
            purpose: 'Resilience',
            area: 'health',
            frequency: 'daily',
            triggerCue: 'After waking',
            minimumViableAction: '30s cold shower',
            timeOfDay: 'morning',
            isNonNegotiable: false,
            completedDates: [todayStr, twoDaysAgoStr],
            createdAt: new Date().toISOString(),
          },
        ],
      }
    );

    // 7-day date strip (today + past 6 days) and interactive per-habit 7-day heatmap buttons
    assert.ok(html.includes('aria-label="Select habit logging date"'));
    assert.ok(html.includes(`aria-label="Log habits for ${todayStr}"`));
    assert.ok(html.includes(`aria-label="Log habits for ${yesterdayStr}"`));
    assert.ok(html.includes(`aria-label="Log habits for ${sixDaysAgoStr}"`));
    assert.ok(html.includes(`aria-label="Toggle Cold Plunge for ${yesterdayStr}"`));
    assert.ok(html.includes(`aria-label="Toggle Cold Plunge for ${sixDaysAgoStr}"`));

    // Verify streak calculation before and after backfilling yesterday's missed date
    const refNow = new Date();
    assert.strictEqual(calculateConsecutiveStreak([todayStr, twoDaysAgoStr], refNow), 1);
    assert.strictEqual(calculateConsecutiveStreak([todayStr, yesterdayStr, twoDaysAgoStr], refNow), 3);
  });
});

// =============================================================================
// F11: Health Sync (Apple Health Streaming XML & Garmin Personal API)
// =============================================================================
describe('F11: Health Sync (Apple Health Streaming XML & Garmin Personal API)', () => {
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
<HealthData>
  <Record type="HKQuantityTypeIdentifierBodyMass" unit="lb" value="176.37" startDate="2026-11-15 07:30:00 -0300" endDate="2026-11-15 07:30:00 -0300"/>
  <Record type="HKQuantityTypeIdentifierStepCount" unit="count" value="8500" startDate="2026-11-15 08:00:00 -0300" endDate="2026-11-15 20:00:00 -0300"/>
  <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30" durationUnit="min" totalDistance="5" totalDistanceUnit="km" totalEnergyBurned="380" totalEnergyBurnedUnit="kcal" startDate="2026-11-15 07:00:00 -0300" endDate="2026-11-15 07:30:00 -0300"/>
</HealthData>`;

  it('normalizes Apple Health XML body mass (lb->kg), steps, and running workouts', () => {
    const parsed = parseAppleHealthXmlString(sampleXml);
    assert.strictEqual(parsed.weights.length, 1);
    assert.ok(Math.abs(parsed.weights[0].weightKg - 80) < 0.1);
    assert.strictEqual(parsed.cardioSessions.length, 1);
    assert.strictEqual(parsed.cardioSessions[0].type, 'running');
    assert.strictEqual(parsed.dailyMetrics[0].steps, 8500);
  });

  it('produces deterministic IDs for idempotent re-imports of Apple Health XML', () => {
    const a = parseAppleHealthXmlString(sampleXml);
    const b = parseAppleHealthXmlString(sampleXml);
    assert.strictEqual(a.cardioSessions[0].id, b.cardioSessions[0].id);
  });

  it('normalizes Garmin payloads including grams->kg weights, sleep, and HRV', () => {
    const norm = normalizeGarminPayloads(
      {
        activities: [
          {
            activityId: 991,
            activityName: 'Morning Tempo',
            activityType: { typeKey: 'running' },
            startTimeLocal: '2026-11-16 06:30:00',
            duration: 1800,
            distance: 6000,
            calories: 450,
            averageHR: 158,
          },
        ],
        weights: [{ calendarDate: '2026-11-16', weight: 79500, bodyFat: 14.2 }],
        sleep: [{ calendarDate: '2026-11-16', sleepTimeSeconds: 27000, sleepScores: { overall: { value: 84 } } }],
        dailySummaries: [{ calendarDate: '2026-11-16', totalSteps: 11200, restingHeartRate: 51 }],
        hrv: { hrvSummaries: [{ calendarDate: '2026-11-16', lastNightAvg: 64 }] },
      },
      { startDate: '2026-11-16', endDate: '2026-11-16' }
    );
    assert.strictEqual(norm.cardio[0].distanceKm, 6);
    assert.strictEqual(norm.weights[0].weightKg, 79.5);
    assert.strictEqual(norm.sleep[0].durationMinutes, 450);
    assert.strictEqual(norm.dailyMetrics[0].hrvSdnnMs, 64);
  });

  it('ingests Garmin TCX, GPX, CSV, and iOS Shortcut JSON payloads', () => {
    const tcx = `<TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>2026-11-10T07:00:00Z</Id><Lap><TotalTimeSeconds>1800</TotalTimeSeconds><DistanceMeters>5000</DistanceMeters><Calories>350</Calories></Lap></Activity></Activities></TrainingCenterDatabase>`;
    const gpx = `<gpx><trk><name>Trail</name><trkseg><trkpt lat="0" lon="0"><time>2026-11-10T07:00:00Z</time></trkpt><trkpt lat="0.01" lon="0"><time>2026-11-10T07:20:00Z</time></trkpt></trkseg></trk></gpx>`;
    const csv = `date,type,durationMinutes,distanceKm,calories\n2026-11-10,cycling,40,18,410`;
    const json = parseJsonPayload([{ date: '2026-11-10', type: 'rowing', durationMinutes: 20, calories: 210 }]);
    assert.strictEqual(parseGarminTcx(tcx).cardio.length, 1);
    assert.strictEqual(parseGarminGpx(gpx).cardio.length, 1);
    assert.strictEqual(parseFitnessCsv(csv).cardio.length, 1);
    assert.strictEqual(json.cardio.length, 1);
  });

  it('merges health batches into FitnessState idempotently while preserving waistCm', () => {
    const state = makeMinimalFitnessState({
      weights: [{ date: '2026-11-15', weightKg: 80, waistCm: 82.5 }],
    });
    const merged = mergeHealthBatchIntoState(state, {
      weights: [{ date: '2026-11-15', weightKg: 79.8 }],
      cardio: [{ id: 'g-1', type: 'running', date: '2026-11-15', durationMinutes: 30, caloriesBurned: 360 }],
    });
    assert.strictEqual(merged.addedCardio, 1);
    assert.strictEqual(merged.nextState.weights.find((w) => w.date === '2026-11-15')?.waistCm, 82.5);
  });
});

// =============================================================================
// F12: Local-First State Persistence, Target Preservation & Sync Guardrails
// =============================================================================
describe('F12: Local-First State Persistence, Target Preservation & Sync Guardrails', () => {
  it('merges new system foods and exercises without overwriting user customizations', () => {
    const merged = mergeLibraries(
      [{ ...mockFoodLibrary[0], brand: 'Custom Local Brand' }],
      [mockFoodLibrary[0], mockFoodLibrary[1]]
    );
    assert.strictEqual(merged.length, 2);
    assert.strictEqual(merged[0].brand, 'Custom Local Brand');
  });

  it('hydrates persisted user profile and logged records from localStorage eunoia_os_v1', async () => {
    const seed = {
      profile: {
        ...makeMinimalFitnessState().profile,
        name: 'EpictetusTest',
        dailyIntention: 'Hydrated from eunoia_os_v1',
      },
    };
    const todayHtml = await renderWithFitnessState(
      ['src/components/today/TodayView.tsx'],
      (mods) =>
        React.createElement(mods['src/components/today/TodayView.tsx'].TodayView, {
          onOpenFoodModal: () => {},
          onOpenWeighInModal: () => {},
          onNavigateTab: () => {},
        }),
      seed
    );
    const mindHtml = await renderWithFitnessState(
      ['src/components/mind/MindView.tsx'],
      (mods) => React.createElement(mods['src/components/mind/MindView.tsx'].MindView),
      seed
    );
    assert.ok(todayHtml.includes('EpictetusTest'));
    assert.ok(mindHtml.includes('Hydrated from eunoia_os_v1'));
  });

  it('computes Mifflin-St Jeor BMR, athletic macros, and training/rest macro cycling targets', () => {
    const bmr = calculateBMR(80, 180, 30, 'male');
    assert.strictEqual(Math.round(bmr), 1780);
    const rec = calculateRecommendedNutrition({
      weightKg: 80,
      heightCm: 180,
      age: 30,
      sex: 'male',
      activityLevel: 'moderate',
      goal: 'fat_loss',
      targetRateKgPerWeek: -0.5,
    });
    assert.ok(rec.targetCalories >= 1400 && rec.macros.proteinGrams >= 140);
    const eff = getEffectiveDailyTargets(
      makeMinimalFitnessState().profile.targets,
      { enabled: true, trainingDaysOffsetCalories: 250, restDaysOffsetCalories: -200 },
      true
    );
    assert.strictEqual(eff.calories, 2650);
  });

  it('preserves fiberGrams, sodiumMg, and cyclingPlan when SettingsModal saves or renders targets (R1)', async () => {
    const settingsSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'src/components/settings/SettingsModal.tsx'), 'utf8');
    const html = await renderWithFitnessState(
      ['src/components/settings/SettingsModal.tsx'],
      (mods) => React.createElement(mods['src/components/settings/SettingsModal.tsx'].SettingsModal, { onClose: () => {} }),
      {
        profile: {
          ...makeMinimalFitnessState().profile,
          targets: {
            calories: 2400,
            proteinGrams: 180,
            carbsGrams: 240,
            fatGrams: 75,
            waterMl: 3000,
            fiberGrams: 38,
            sodiumMg: 2300,
            cyclingPlan: { enabled: true, trainingDaysOffsetCalories: 200, restDaysOffsetCalories: -150 },
          },
        },
      },
      { includeAuth: true }
    );
    assert.ok(html.includes('2400'));
    assert.ok(
      settingsSrc.includes('...state.profile.targets') || settingsSrc.includes('...profile.targets'),
      'SettingsModal updateProfile must preserve existing targets fields (fiberGrams, sodiumMg, cyclingPlan)'
    );
  });

  it('enforces Firestore payload size truncation threshold <= 750_000 bytes matching firestore.rules 800KB cap (R1)', () => {
    const firebaseSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'src/services/firebase.ts'), 'utf8');
    const rulesSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'firestore.rules'), 'utf8');
    assert.ok(rulesSrc.includes('800000'), 'firestore.rules must specify 800000 byte cap');
    assert.strictEqual(
      firebaseSrc.includes('900_000') || firebaseSrc.includes('900000'),
      false,
      'firebase.ts must not use 900_000 truncation threshold above firestore.rules 800KB cap'
    );
    assert.ok(
      firebaseSrc.includes('750_000') || firebaseSrc.includes('750000'),
      'firebase.ts must truncate payloadJson at <= 750_000 bytes'
    );
  });
});

// =============================================================================
// F13: Multi-Language Support (en, pt-BR, fr, de, it, es) (R3)
// =============================================================================
describe('F13: Multi-Language Support (en, pt-BR, fr, de, it, es) (R3)', () => {
  it('returns complete English and Brazilian Portuguese translation bundles', () => {
    const en = getTranslations('en');
    const pt = getTranslations('pt-BR');
    assert.strictEqual(en.common.today, 'Today');
    assert.strictEqual(pt.common.today, 'Hoje');
    assert.notStrictEqual(pt.nav.body, en.nav.body);
  });

  it('returns distinct localized translations for French, German, Italian, and Spanish', () => {
    const en = getTranslations('en');
    for (const lang of ['fr', 'de', 'it', 'es'] as const) {
      const dict = (getTranslations as any)(lang);
      assert.ok(dict && dict.common && dict.today && dict.body, `Missing dictionary sections for ${lang}`);
      assert.notStrictEqual(
        dict.common.settings,
        en.common.settings,
        `Language "${lang}" fell back to English common.settings`
      );
      assert.notStrictEqual(
        dict.today.trainingPlan,
        en.today.trainingPlan,
        `Language "${lang}" fell back to English today.trainingPlan`
      );
    }
  });

  it('resolves explicit preference and navigator.language locales for all 6 languages', async () => {
    for (const lang of ['en', 'pt-BR', 'fr', 'de', 'it', 'es']) {
      assert.strictEqual((resolveInitialLanguage as any)(lang), lang);
    }
    await withNavigatorLanguage('fr-FR', () => {
      assert.strictEqual(resolveInitialLanguage(), 'fr' as any);
    });
    await withNavigatorLanguage('de-DE', () => {
      assert.strictEqual(resolveInitialLanguage(), 'de' as any);
    });
    await withNavigatorLanguage('it-IT', () => {
      assert.strictEqual(resolveInitialLanguage(), 'it' as any);
    });
    await withNavigatorLanguage('es-MX', () => {
      assert.strictEqual(resolveInitialLanguage(), 'es' as any);
    });
  });

  it('renders language selector options for en, pt-BR, fr, de, it, and es in SettingsModal', async () => {
    const html = await renderWithFitnessState(
      ['src/components/settings/SettingsModal.tsx'],
      (mods) => React.createElement(mods['src/components/settings/SettingsModal.tsx'].SettingsModal, { onClose: () => {} }),
      {},
      { includeAuth: true }
    );
    for (const code of ['fr', 'de', 'it', 'es']) {
      assert.ok(
        html.includes(`value="${code}"`) || html.toLowerCase().includes(code === 'fr' ? 'français' : code === 'de' ? 'deutsch' : code === 'it' ? 'italiano' : 'español'),
        `SettingsModal missing language selector option for ${code}`
      );
    }
  });

  it('renders TodayView and MindView with localized copy when profile language is fr, de, it, or es', async () => {
    const en = getTranslations('en');
    for (const lang of ['fr', 'de', 'it', 'es'] as const) {
      const dict = (getTranslations as any)(lang);
      const todayHtml = await renderWithFitnessState(
        ['src/components/today/TodayView.tsx'],
        (mods) =>
          React.createElement(mods['src/components/today/TodayView.tsx'].TodayView, {
            onOpenFoodModal: () => {},
            onOpenWeighInModal: () => {},
            onNavigateTab: () => {},
          }),
        {
          profile: { ...makeMinimalFitnessState().profile, language: lang as any },
        }
      );
      const mindHtml = await renderWithFitnessState(
        ['src/components/mind/MindView.tsx'],
        (mods) => React.createElement(mods['src/components/mind/MindView.tsx'].MindView),
        {
          profile: { ...makeMinimalFitnessState().profile, language: lang as any },
        }
      );
      assert.ok(todayHtml.includes(dict.body.nutrition), `TodayView did not render ${lang} nutrition label`);
      assert.ok(mindHtml.includes(dict.today.dailyIntention), `MindView did not render ${lang} dailyIntention`);
      assert.notStrictEqual(dict.today.dailyIntention, en.today.dailyIntention);
    }
  });
});

// =============================================================================
// F14: Friction Feedback Triage, Roadmap Filtering & Backlog Sync (R3)
// =============================================================================
describe('F14: Friction Feedback Triage, Roadmap Filtering & Backlog Sync (R3)', () => {
  it('maintains valid JSON schema across all entries in docs/friction-backlog.json', () => {
    const raw = fs.readFileSync(path.join(PROJECT_ROOT, 'docs/friction-backlog.json'), 'utf8');
    const items = JSON.parse(raw);
    assert.ok(Array.isArray(items) && items.length >= 14);
    for (const item of items) {
      assert.ok(typeof item.id === 'string' && item.id.length > 0);
      assert.ok(typeof item.title === 'string' && item.title.length > 0);
      assert.ok(typeof item.description === 'string' && item.description.length > 0);
      assert.ok(['open', 'triaged', 'in_progress', 'resolved'].includes(item.status));
    }
  });

  it('marks newly resolved R3 feedback_issues as resolved in docs/friction-backlog.json', () => {
    const raw = fs.readFileSync(path.join(PROJECT_ROOT, 'docs/friction-backlog.json'), 'utf8');
    const items: Array<{ id: string; title: string; status: string }> = JSON.parse(raw);
    const resolvedTitles = items.filter((i) => i.status === 'resolved').map((i) => i.title.toLowerCase());
    const requiredTopics = ['plate', 'assisted', 'github pages', 'language', 'roadmap'];
    for (const topic of requiredTopics) {
      assert.ok(
        resolvedTitles.some((t) => t.includes(topic)),
        `docs/friction-backlog.json missing resolved R3 entry covering "${topic}"`
      );
    }
  });

  it('renders FrictionFeedbackModal cleanly without proprietary brand strings', async () => {
    const html = await renderWithFitnessState(
      ['src/components/feedback/FrictionFeedbackModal.tsx'],
      (mods) => React.createElement(mods['src/components/feedback/FrictionFeedbackModal.tsx'].FrictionFeedbackModal, { onClose: () => {} }),
      {},
      { includeAuth: true }
    );
    assert.ok(html.includes('Roadmap'));
    assert.ok(html.includes('My Recommendations') || html.includes('Recommendations'));
    assertNoProprietaryBrands(html, 'FrictionFeedbackModal');
  });

  it('filters resolved recommendations out of My Recommendations into Roadmap (R3)', async () => {
    const modalMod = await importWithViteEnv(['src/components/feedback/FrictionFeedbackModal.tsx']);
    const mod = modalMod['src/components/feedback/FrictionFeedbackModal.tsx'];
    if (typeof mod.partitionFrictionReports === 'function') {
      const res = mod.partitionFrictionReports(
        [
          { id: 'r1', title: 'Open Item', status: 'open', category: 'feature_request', severity: 'enhancement', description: 'd', timestamp: '2026-11-17T00:00:00Z', deviceContext: { viewport: '', userAgent: '', isStandalonePwa: false, theme: 'dark' }, reporter: 'human_user' },
          { id: 'r2', title: 'Barbell plate visualizer on machine exercises', status: 'resolved', category: 'workout_logging', severity: 'minor_annoyance', description: 'd', timestamp: '2026-11-17T00:00:00Z', deviceContext: { viewport: '', userAgent: '', isStandalonePwa: false, theme: 'dark' }, reporter: 'human_user' },
        ],
        [{ id: 'r2', title: 'Barbell plate visualizer on machine exercises', status: 'resolved' }]
      );
      assert.strictEqual(res.myRecommendations.length, 1);
      assert.strictEqual(res.myRecommendations[0].id, 'r1');
      assert.ok(res.roadmapItems.some((x: any) => x.id === 'r2'));
    } else {
      const html = await renderWithFitnessState(
        ['src/components/feedback/FrictionFeedbackModal.tsx'],
        (mods) => React.createElement(mods['src/components/feedback/FrictionFeedbackModal.tsx'].FrictionFeedbackModal, { onClose: () => {} }),
        {},
        {
          includeAuth: true,
          frictionReports: [
            {
              id: 'fric-014',
              timestamp: '2026-11-12T15:00:00.000Z',
              category: 'workout_logging',
              severity: 'enhancement',
              title: 'Resolved Item Should Move Out',
              description: 'Already resolved',
              deviceContext: { viewport: '390x844', userAgent: 'test', isStandalonePwa: false, theme: 'dark' },
              reporter: 'human_user',
              status: 'resolved',
            },
          ],
        }
      );
      assert.strictEqual(
        html.includes('Resolved Item Should Move Out'),
        false,
        'Resolved item must be filtered out of My Recommendations into Roadmap'
      );
    }
  });

  it('enforces valid feedback_issues schema rules in firestore.rules', () => {
    const rules = fs.readFileSync(path.join(PROJECT_ROOT, 'firestore.rules'), 'utf8');
    assert.ok(rules.includes('match /feedback_issues/{issueId}'));
    assert.ok(rules.includes("['open', 'in_progress', 'resolved']"));
  });

  it('covers all 27 resolved feedback_issues including the 4 Nov 24 suggestions without proprietary brand leaks (R3 Item #24)', () => {
    const raw = fs.readFileSync(path.join(PROJECT_ROOT, 'docs/friction-backlog.json'), 'utf8');
    assertNoProprietaryBrands(raw, 'docs/friction-backlog.json');
    const items: Array<{ id: string; title: string; status: string }> = JSON.parse(raw);
    assert.ok(items.length >= 27, `Expected >= 27 backlog entries covering all 27 feedback_issues, got ${items.length}`);
    for (const requiredId of [
      'issue-1795440554293-zvb3u',
      'issue-1795440490433-i56w8',
      'issue-1795101630358-qubjd',
      'issue-1795101514453-l4wio',
    ]) {
      const entry = items.find((i) => i.id === requiredId);
      assert.ok(entry, `docs/friction-backlog.json missing ${requiredId}`);
      assert.strictEqual(entry.status, 'resolved', `${requiredId} must be marked resolved`);
    }
  });
});

// =============================================================================
// F15: PWA Production Build, Asset Hygiene & GitHub Pages Routing (R1 + R3)
// =============================================================================
describe('F15: PWA Production Build, Asset Hygiene & GitHub Pages Routing (R1 + R3)', () => {
  it('serves production dist/ index.html, manifest.webmanifest, sw.js, and icons over real HTTP', async () => {
    const srv = await startDistHttpServer();
    try {
      const idx = await httpGet(`${srv.baseUrl}/`);
      assert.strictEqual(idx.status, 200);
      assert.ok(idx.body.includes('<div id="root"></div>'));

      const manifest = await httpGet(`${srv.baseUrl}/manifest.webmanifest`);
      assert.strictEqual(manifest.status, 200);
      const parsedManifest = JSON.parse(manifest.body);
      assert.ok(parsedManifest.name && Array.isArray(parsedManifest.icons));

      const sw = await httpGet(`${srv.baseUrl}/sw.js`);
      assert.strictEqual(sw.status, 200);
      assert.ok(sw.body.includes('notification'));

      const icon = await httpGet(`${srv.baseUrl}/icon.svg`);
      assert.strictEqual(icon.status, 200);
    } finally {
      await srv.close();
    }
  });

  it('uses relative ./ asset paths and GitHub Pages SPA routing in dist/index.html', async () => {
    const srv = await startDistHttpServer('Kinetic.app');
    try {
      const idx = await httpGet(`${srv.baseUrl}/`);
      assert.strictEqual(idx.status, 200);
      assert.strictEqual(/src="\/assets\//.test(idx.body), false, 'Absolute /assets/ breaks GitHub Pages subpath');
      assert.strictEqual(/href="\/assets\//.test(idx.body), false, 'Absolute /assets/ CSS breaks GitHub Pages subpath');
      assert.ok(idx.body.includes('./assets/') || idx.body.includes('assets/'));
      assert.ok(idx.body.includes('window.history.replaceState'));
    } finally {
      await srv.close();
    }
  });

  it('provisions a GitHub Pages deployment workflow under .github/workflows/ (R3)', () => {
    const wfDir = path.join(PROJECT_ROOT, '.github/workflows');
    const files = fs.readdirSync(wfDir);
    const hasPagesWorkflow = files.some((f) => {
      const content = fs.readFileSync(path.join(wfDir, f), 'utf8').toLowerCase();
      return content.includes('deploy-pages') || content.includes('gh-pages') || content.includes('github-pages');
    });
    assert.strictEqual(hasPagesWorkflow, true, 'Missing GitHub Pages workflow in .github/workflows/');
  });

  it('removes dead duplicate public/manifest.json and unreferenced image_64311092.png (R1)', () => {
    assert.strictEqual(fs.existsSync(path.join(PROJECT_ROOT, 'public/manifest.json')), false);
    assert.strictEqual(
      fs.existsSync(path.join(PROJECT_ROOT, 'public/assets/aistudio/image_64311092.png')),
      false
    );
  });

  it('configures package.json test script and removes unused express/autoprefixer/clean (R1)', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8'));
    assert.ok(pkg.scripts?.test, 'package.json must define "test" script');
    assert.strictEqual(pkg.scripts?.clean, undefined, 'Dead "clean" script should be removed');
    assert.strictEqual(pkg.dependencies?.express, undefined, 'Unused express dependency should be removed');
    assert.strictEqual(pkg.devDependencies?.autoprefixer, undefined, 'Unused autoprefixer should be removed');
  });
});

// =============================================================================
// F16: Intermittent Fasting Protocol Config & Eating Window (R4)
// =============================================================================
describe('F16: Intermittent Fasting Protocol Config & Eating Window (R4)', () => {
  it('provides preset protocol definitions for 12:12, 14:10, 16:8, 18:6, 20:4, and custom', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    const presets = fasting.FASTING_PROTOCOLS || fasting.getFastingPresets?.() || fasting.PRESET_PROTOCOLS;
    assert.ok(presets, 'src/utils/fasting.ts must expose protocol presets');
    for (const id of ['12:12', '14:10', '16:8', '18:6', '20:4']) {
      const found = Array.isArray(presets) ? presets.find((p: any) => p.id === id || p.protocol === id) : presets[id];
      assert.ok(found, `Missing preset for ${id}`);
    }
  });

  it('computes open eating window state and next fast suggestion after a completed fast', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    assert.strictEqual(typeof fasting.computeEatingWindow, 'function');
    const endedAt = new Date('2026-11-17T12:00:00.000Z');
    const nowMs = endedAt.getTime() + 2 * 3600_000;
    const win = fasting.computeEatingWindow(
      { protocol: '16:8', fastingHours: 16, eatingHours: 8 },
      [
        {
          id: 'fl-1',
          protocol: '16:8',
          targetDurationMinutes: 960,
          startedAt: '2026-11-16T20:00:00.000Z',
          endedAt: endedAt.toISOString(),
          actualDurationMinutes: 960,
          completedTarget: true,
          status: 'completed',
        },
      ],
      nowMs
    );
    assert.strictEqual(win.isEatingWindowOpen, true);
    assert.ok(Math.abs((win.remainingMs ?? win.eatingRemainingMs) - 6 * 3600_000) < 1000);
  });

  it('initializes FitnessState with default fastingConfig (16:8), null activeFast, and empty fastingLogs', async () => {
    const mods = await importWithViteEnv(['src/context/FitnessContext.tsx']);
    let capturedState: any = null;
    const Probe = () => {
      const { state } = mods['src/context/FitnessContext.tsx'].useFitness();
      capturedState = state;
      return null;
    };
    await withStorageState({}, () => {
      renderToStaticMarkup(
        React.createElement(mods['src/context/FitnessContext.tsx'].FitnessProvider, null, React.createElement(Probe))
      );
    });
    assert.ok(capturedState.fastingConfig, 'FitnessState must initialize fastingConfig');
    assert.strictEqual(capturedState.fastingConfig.protocol, '16:8');
    assert.strictEqual(capturedState.activeFast, null);
    assert.ok(Array.isArray(capturedState.fastingLogs));
  });

  it('non-destructively migrates legacy localStorage data lacking fasting fields', async () => {
    const mods = await importWithViteEnv(['src/context/FitnessContext.tsx']);
    const legacy = makeMinimalFitnessState({ waterMlToday: 1500 });
    let capturedState: any = null;
    const Probe = () => {
      capturedState = mods['src/context/FitnessContext.tsx'].useFitness().state;
      return null;
    };
    await withStorageState(null, (storage) => {
      storage.setItem('eunoia_os_v1', JSON.stringify(legacy));
      renderToStaticMarkup(
        React.createElement(mods['src/context/FitnessContext.tsx'].FitnessProvider, null, React.createElement(Probe))
      );
    });
    assert.strictEqual(capturedState.waterMlToday, 1500);
    assert.strictEqual(capturedState.fastingConfig?.protocol, '16:8');
    assert.strictEqual(capturedState.activeFast, null);
    assert.deepStrictEqual(capturedState.fastingLogs, []);
  });

  it('persists custom fasting protocol hours across reload in FitnessState', async () => {
    const mods = await importWithViteEnv(['src/context/FitnessContext.tsx']);
    let capturedState: any = null;
    const Probe = () => {
      capturedState = mods['src/context/FitnessContext.tsx'].useFitness().state;
      return null;
    };
    await withStorageState(
      {
        fastingConfig: { protocol: 'custom', fastingHours: 19, eatingHours: 5 },
      } as any,
      () => {
        renderToStaticMarkup(
          React.createElement(mods['src/context/FitnessContext.tsx'].FitnessProvider, null, React.createElement(Probe))
        );
      }
    );
    assert.strictEqual(capturedState.fastingConfig.protocol, 'custom');
    assert.strictEqual(capturedState.fastingConfig.fastingHours, 19);
    assert.strictEqual(capturedState.fastingConfig.eatingHours, 5);
  });
});

// =============================================================================
// F17: Intermittent Fasting Live Timer, Actions, UI & i18n (R4)
// =============================================================================
describe('F17: Intermittent Fasting Live Timer, Actions, UI & i18n (R4)', () => {
  it('computes reload-proof elapsedMs, remainingMs, and overtimeMs strictly from startedAt and nowMs', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    assert.strictEqual(typeof fasting.computeFastMetrics, 'function');
    const startMs = Date.parse('2026-11-17T00:00:00.000Z');
    const session = {
      id: 'af-1',
      protocol: '16:8',
      targetDurationMinutes: 960,
      eatingWindowMinutes: 480,
      startedAt: new Date(startMs).toISOString(),
    };
    const half = fasting.computeFastMetrics(session, startMs + 8 * 3600_000);
    assert.strictEqual(half.elapsedMs, 8 * 3600_000);
    assert.strictEqual(half.remainingMs, 8 * 3600_000);
    assert.strictEqual(half.overtimeMs, 0);

    const over = fasting.computeFastMetrics(session, startMs + 18 * 3600_000);
    assert.strictEqual(over.elapsedMs, 18 * 3600_000);
    assert.strictEqual(over.remainingMs, 0);
    assert.strictEqual(over.overtimeMs, 2 * 3600_000);
  });

  it('records completed fast when elapsed duration meets or exceeds targetDurationMinutes', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    const startIso = '2026-11-16T20:00:00.000Z';
    const endIso = '2026-11-17T12:30:00.000Z';
    const session = {
      id: 'af-2',
      protocol: '16:8',
      targetDurationMinutes: 960,
      eatingWindowMinutes: 480,
      startedAt: startIso,
    };
    const record = fasting.completeFastSession(session, endIso);
    assert.strictEqual(record.actualDurationMinutes, 990);
    assert.strictEqual(record.completedTarget, true);
    assert.strictEqual(record.status, 'completed');
  });

  it('records ended_early when fast finishes prior to targetDurationMinutes', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    const startIso = '2026-11-16T20:00:00.000Z';
    const endIso = '2026-11-17T06:00:00.000Z';
    const session = {
      id: 'af-3',
      protocol: '16:8',
      targetDurationMinutes: 960,
      eatingWindowMinutes: 480,
      startedAt: startIso,
    };
    const record = fasting.completeFastSession(session, endIso);
    assert.strictEqual(record.actualDurationMinutes, 600);
    assert.strictEqual(record.completedTarget, false);
    assert.strictEqual(record.status, 'ended_early');
  });

  it('renders fasting tracker, active fast timer, and fast history in FoodView and TodayView', async () => {
    const activeFast = {
      id: 'af-ui',
      protocol: '18:6',
      targetDurationMinutes: 1080,
      eatingWindowMinutes: 360,
      startedAt: new Date(Date.now() - 4 * 3600_000).toISOString(),
    };
    const foodHtml = await renderWithFitnessState(
      ['src/components/food/FoodView.tsx'],
      (mods) => React.createElement(mods['src/components/food/FoodView.tsx'].FoodView, { onOpenAddModal: () => {} }),
      {
        fastingConfig: { protocol: '18:6', fastingHours: 18, eatingHours: 6 },
        activeFast,
        fastingLogs: [
          {
            id: 'fl-hist',
            protocol: '16:8',
            targetDurationMinutes: 960,
            startedAt: '2026-11-15T20:00:00.000Z',
            endedAt: '2026-11-16T12:15:00.000Z',
            actualDurationMinutes: 975,
            completedTarget: true,
            status: 'completed',
          },
        ],
      } as any
    );
    const todayHtml = await renderWithFitnessState(
      ['src/components/today/TodayView.tsx'],
      (mods) =>
        React.createElement(mods['src/components/today/TodayView.tsx'].TodayView, {
          onOpenFoodModal: () => {},
          onOpenWeighInModal: () => {},
          onOpenWeeklyReview: () => {},
          onNavigateTab: () => {},
        }),
      { activeFast } as any
    );
    assert.ok(foodHtml.includes('18:6') && /fast/i.test(foodHtml));
    assert.ok(/\d{2}:\d{2}:\d{2}/.test(foodHtml), 'FoodView must display HH:MM:SS live timer');
    assert.ok(/fast|18:6/i.test(todayHtml), 'TodayView must display active fasting indicator');
  });

  it('provides Intermittent Fasting translation keys across all supported languages', () => {
    for (const lang of ['en', 'pt-BR', 'fr', 'de', 'it', 'es'] as const) {
      const dict = (getTranslations as any)(lang);
      assert.ok(dict.fasting, `Missing fasting i18n dictionary for ${lang}`);
      assert.ok(typeof dict.fasting.startFast === 'string' && dict.fasting.startFast.length > 0);
      assert.ok(typeof dict.fasting.endFast === 'string' && dict.fasting.endFast.length > 0);
    }
  });
});

// =============================================================================
// F18: ML-Ready Data Serialization, Schema & Secret Redaction (R5)
// =============================================================================
describe('F18: ML-Ready Data Serialization, Schema & Secret Redaction (R5)', () => {
  const buildRichState = () => {
    const today = getLocalDateString();
    return makeMinimalFitnessState({
      profile: {
        ...makeMinimalFitnessState().profile,
        geminiApiKey: 'AIzaSyTestSecretKeyNeverExport12345',
      },
      weights: [{ date: today, weightKg: 80.2, waistCm: 82, bodyFatPct: 14.5 }],
      loggedFoods: [
        {
          id: 'lf-ml',
          foodId: 'f-1',
          mealType: 'lunch',
          name: 'Chicken, Rice & Beans',
          servingCount: 1,
          servingSize: 300,
          servingUnit: 'g',
          calories: 540,
          protein: 45,
          carbs: 60,
          fat: 12,
          loggedAt: `${today}T12:15:00.000Z`,
        },
      ],
      hydrationLogs: { [today]: 2500 },
      completedWorkouts: [
        {
          id: 'cw-ml',
          name: 'Push Day',
          startTime: `${today}T09:00:00.000Z`,
          endTime: `${today}T09:55:00.000Z`,
          durationSeconds: 3300,
          totalVolumeKg: 4200,
          exercises: [
            {
              exerciseId: 'ex-1',
              exerciseName: 'Bench Press',
              sets: [{ id: 's1', setNumber: 1, targetWeightKg: 80, targetReps: 8, actualWeightKg: 80, actualReps: 8, isCompleted: true }],
            },
          ],
        },
      ] as CompletedWorkout[],
      cardioSessions: [
        { id: 'cs-ml', type: 'running', date: today, durationMinutes: 30, distanceKm: 5.5, caloriesBurned: 400 },
      ],
      sleepRecords: [
        { id: 'sl-ml', date: today, bedTime: '23:00', wakeTime: '06:45', durationMinutes: 465, qualityRating: 4, restfulness: 'good' },
      ],
      fastingLogs: [
        {
          id: 'fl-ml',
          protocol: '16:8',
          targetDurationMinutes: 960,
          startedAt: `${today}T00:00:00.000Z`,
          endedAt: `${today}T16:00:00.000Z`,
          actualDurationMinutes: 960,
          completedTarget: true,
          status: 'completed',
        },
      ],
    } as any);
  };

  it('generates normalized RFC-4180 CSVs across all domains including daily_summary.csv and fasting_logs.csv', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const bundle = ml.buildMlExportBundle(buildRichState(), { exportedAt: '2026-11-17T15:00:00.000Z' });
    for (const file of [
      'daily_summary.csv',
      'weights.csv',
      'nutrition_logs.csv',
      'workouts.csv',
      'workout_sets.csv',
      'cardio_sessions.csv',
      'fasting_logs.csv',
      'sleep_records.csv',
      'hydration_logs.csv',
      'habits.csv',
      'reflections.csv',
    ]) {
      assert.ok(typeof bundle.files[file] === 'string', `Missing ML export file ${file}`);
      const parsed = parseRfc4180Csv(bundle.files[file]);
      assert.ok(parsed.headers.length >= 2, `${file} must have header columns`);
    }
  });

  it('generates schema.json matching every exported CSV table headers and row counts', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const bundle = ml.buildMlExportBundle(buildRichState());
    assert.ok(bundle.schema && Array.isArray(bundle.schema.tables || Object.values(bundle.schema)));
    const schemaJson = JSON.parse(bundle.files['schema.json']);
    const tables: any[] = Array.isArray(schemaJson.tables) ? schemaJson.tables : Object.values(schemaJson.tables || {});
    assert.ok(tables.length >= 10);
    for (const t of tables) {
      const csv = bundle.files[t.file || t.filename || `${t.name}.csv`];
      assert.ok(csv, `Schema references missing CSV for ${t.name || t.file}`);
      const parsed = parseRfc4180Csv(csv);
      assert.strictEqual(parsed.rows.length, t.rowCount, `Row count mismatch for ${t.file || t.name}`);
    }
  });

  it('includes README.md documenting ML dataset schema and usage', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const bundle = ml.buildMlExportBundle(buildRichState());
    assert.ok(typeof bundle.files['README.md'] === 'string' && bundle.files['README.md'].length > 100);
    assert.ok(bundle.files['README.md'].includes('daily_summary.csv'));
  });

  it('redacts profile.geminiApiKey from sanitizedSnapshot and all exported files', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const bundle = ml.buildMlExportBundle(buildRichState());
    assert.strictEqual(bundle.sanitizedSnapshot?.profile?.geminiApiKey, undefined);
    for (const [name, content] of Object.entries(bundle.files)) {
      assert.strictEqual(
        String(content).includes('AIzaSyTestSecretKeyNeverExport12345'),
        false,
        `Secret geminiApiKey leaked into exported file ${name}`
      );
    }
  });

  it('validates complete, schema-aligned, redacted ML bundles as valid via validateMlExportBundle', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const bundle = ml.buildMlExportBundle(buildRichState());
    const validation = ml.validateMlExportBundle(bundle);
    assert.strictEqual(validation.valid, true, `Validation errors: ${validation.errors?.join('; ')}`);
    assert.deepStrictEqual(validation.errors, []);
  });
});

// =============================================================================
// F19: Browser ML Dataset ZIP, Local Folder & RFC-4180 CSV Export (R5)
// =============================================================================
describe('F19: Browser ML Dataset ZIP, Local Folder & RFC-4180 CSV Export (R5)', () => {
  it('renders ML Dataset export controls (ZIP and Local Folder) in SettingsModal', async () => {
    const html = await renderWithFitnessState(
      ['src/components/settings/SettingsModal.tsx'],
      (mods) => React.createElement(mods['src/components/settings/SettingsModal.tsx'].SettingsModal, { onClose: () => {} }),
      {},
      { includeAuth: true }
    );
    assert.ok(/ml\s*dataset|export\s*ml/i.test(html), 'SettingsModal missing ML Dataset export button');
    assert.ok(/local\s*folder|folder/i.test(html), 'SettingsModal missing Save to Local Folder export control');
  });

  it('exposes cardio and fasting CSV export buttons in SettingsModal', async () => {
    const html = await renderWithFitnessState(
      ['src/components/settings/SettingsModal.tsx'],
      (mods) => React.createElement(mods['src/components/settings/SettingsModal.tsx'].SettingsModal, { onClose: () => {} }),
      {},
      { includeAuth: true }
    );
    assert.ok(/cardio/i.test(html), 'SettingsModal missing cardio CSV export button');
    assert.ok(/fasting/i.test(html), 'SettingsModal missing fasting CSV export button');
  });

  it('packages all ML export files into a valid fflate ZIP archive', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const bundle = ml.buildMlExportBundle(makeMinimalFitnessState());
    const zipEntries: Record<string, Uint8Array> = {};
    for (const [k, v] of Object.entries(bundle.files as Record<string, string>)) {
      zipEntries[k] = new TextEncoder().encode(v);
    }
    const zipped = zipSync(zipEntries);
    const unzipped = unzipSync(zipped);
    assert.ok(unzipped['daily_summary.csv']);
    assert.ok(unzipped['schema.json']);
    const parsed = parseRfc4180Csv(strFromU8(unzipped['daily_summary.csv']));
    assert.ok(parsed.headers.includes('date'));
  });

  it('properly quotes commas, embedded quotes, and newlines per RFC-4180', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const today = getLocalDateString();
    const state = makeMinimalFitnessState({
      weights: [{ date: today, weightKg: 79.5, notes: 'Morning "fasted", post-run\nfeeling strong' }],
    });
    const bundle = ml.buildMlExportBundle(state);
    const parsed = parseRfc4180Csv(bundle.files['weights.csv']);
    assert.strictEqual(parsed.rows.length, 1);
    const notesIdx = parsed.headers.indexOf('notes');
    assert.strictEqual(parsed.rows[0][notesIdx], 'Morning "fasted", post-run\nfeeling strong');
  });

  it('merges IndexedDB dailyMetrics wearable history into daily_summary.csv and daily_biometrics.csv', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const bundle = ml.buildMlExportBundle(makeMinimalFitnessState(), {
      dailyMetrics: [
        {
          date: '2026-11-16',
          steps: 12345,
          activeEnergyKcal: 620,
          restingHeartRateBpm: 50,
          hrvSdnnMs: 68,
        },
      ],
    });
    const daily = parseRfc4180Csv(bundle.files['daily_summary.csv']);
    const row = daily.rows.find((r) => r[daily.headers.indexOf('date')] === '2026-11-16');
    assert.ok(row, 'Expected 2026-11-16 row from dailyMetrics');
    assert.strictEqual(row[daily.headers.indexOf('steps')], '12345');
  });
});

// =============================================================================
// F20: Repo data/ & SQLite Persistence CLI + Validation (R5)
// =============================================================================
describe('F20: Repo data/ & SQLite Persistence CLI + Validation (R5)', () => {
  it('runs scripts/export-data.ts with --from-json, --local-dir, and --validate successfully', () => {
    const scriptPath = path.join(PROJECT_ROOT, 'scripts/export-data.ts');
    assert.ok(fs.existsSync(scriptPath), 'scripts/export-data.ts must exist');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eunoia-export-t1-'));
    try {
      const snapPath = path.join(tmpDir, 'snapshot.json');
      const outDir = path.join(tmpDir, 'out');
      fs.writeFileSync(
        snapPath,
        JSON.stringify(
          makeMinimalFitnessState({
            profile: { ...makeMinimalFitnessState().profile, geminiApiKey: 'SECRET_SHOULD_STRIP' },
          })
        )
      );
      execFileSync('npx', ['tsx', scriptPath, '--from-json', snapPath, '--local-dir', outDir, '--validate'], {
        cwd: PROJECT_ROOT,
        stdio: 'pipe',
      });
      assert.ok(fs.existsSync(path.join(outDir, 'daily_summary.csv')));
      assert.ok(fs.existsSync(path.join(outDir, 'schema.json')));
      assert.ok(fs.existsSync(path.join(outDir, 'eunoia.sqlite')));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('writes valid relational SQLite DB queryable via Node 24 built-in node:sqlite', () => {
    const scriptPath = path.join(PROJECT_ROOT, 'scripts/export-data.ts');
    assert.ok(fs.existsSync(scriptPath), 'scripts/export-data.ts must exist');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eunoia-sqlite-t1-'));
    try {
      const snapPath = path.join(tmpDir, 'snapshot.json');
      const outDir = path.join(tmpDir, 'out');
      fs.writeFileSync(snapPath, JSON.stringify(makeMinimalFitnessState()));
      execFileSync('npx', ['tsx', scriptPath, '--from-json', snapPath, '--local-dir', outDir], {
        cwd: PROJECT_ROOT,
        stdio: 'pipe',
      });
      const db = new DatabaseSync(path.join(outDir, 'eunoia.sqlite'));
      try {
        const tables = db
          .prepare("SELECT name FROM sqlite_master WHERE type='table'")
          .all()
          .map((r: any) => r.name);
        assert.ok(tables.includes('daily_summary'));
        assert.ok(tables.includes('weights'));
        assert.ok(tables.includes('fasting_logs'));
      } finally {
        db.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('redacts geminiApiKey in eunoia_snapshot.json emitted by scripts/export-data.ts', () => {
    const scriptPath = path.join(PROJECT_ROOT, 'scripts/export-data.ts');
    assert.ok(fs.existsSync(scriptPath), 'scripts/export-data.ts must exist');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eunoia-redact-t1-'));
    try {
      const snapPath = path.join(tmpDir, 'snapshot.json');
      const outDir = path.join(tmpDir, 'out');
      fs.writeFileSync(
        snapPath,
        JSON.stringify(
          makeMinimalFitnessState({
            profile: { ...makeMinimalFitnessState().profile, geminiApiKey: 'AIzaSySecretCli123' },
          })
        )
      );
      execFileSync('npx', ['tsx', scriptPath, '--from-json', snapPath, '--local-dir', outDir], {
        cwd: PROJECT_ROOT,
        stdio: 'pipe',
      });
      const exportedSnap = fs.readFileSync(path.join(outDir, 'eunoia_snapshot.json'), 'utf8');
      assert.strictEqual(exportedSnap.includes('AIzaSySecretCli123'), false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('populates committed data/ folder in repository with CSVs, schema.json, README.md, and eunoia.sqlite', () => {
    const dataDir = path.join(PROJECT_ROOT, 'data');
    assert.ok(fs.existsSync(dataDir), 'Committed data/ directory must exist');
    for (const file of ['daily_summary.csv', 'fasting_logs.csv', 'schema.json', 'README.md', 'eunoia.sqlite']) {
      assert.ok(fs.existsSync(path.join(dataDir, file)), `Missing committed data/${file}`);
    }
  });

  it('registers export:data script in package.json', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8'));
    assert.ok(pkg.scripts?.['export:data'], 'package.json must define "export:data" script');
  });
});

// =============================================================================
// F21: addyosmani/agent-skills Static Governance Setup (R2)
// =============================================================================
describe('F21: addyosmani/agent-skills Static Governance Setup (R2)', () => {
  it('installs addyosmani/agent-skills SKILL.md packs statically under .agents/skills/', () => {
    const skillsDir = path.join(PROJECT_ROOT, '.agents/skills');
    const required = [
      'using-agent-skills',
      'test-driven-development',
      'code-simplification',
      'code-review-and-quality',
      'constraint-driven-development',
    ];
    for (const skill of required) {
      assert.ok(
        fs.existsSync(path.join(skillsDir, skill, 'SKILL.md')),
        `Missing .agents/skills/${skill}/SKILL.md`
      );
    }
  });

  it('includes reference checklists under .agents/references/', () => {
    const refDir = path.join(PROJECT_ROOT, '.agents/references');
    for (const ref of ['definition-of-done.md', 'testing-patterns.md', 'security-checklist.md']) {
      assert.ok(fs.existsSync(path.join(refDir, ref)), `Missing .agents/references/${ref}`);
    }
  });

  it('configures .gitignore to ignore .agents/teamwork/ while tracking .agents/skills/', () => {
    const gi = fs.readFileSync(path.join(PROJECT_ROOT, '.gitignore'), 'utf8');
    const lines = gi.split(/\r?\n/).map((l) => l.trim());
    assert.strictEqual(lines.includes('.agents/'), false, '.gitignore must not ignore all of .agents/');
    assert.ok(lines.includes('.agents/teamwork/'), '.gitignore must ignore .agents/teamwork/');
  });

  it('provides root AGENTS.md bridging Eunoia invariants and addyosmani/agent-skills', () => {
    const agentsMd = path.join(PROJECT_ROOT, 'AGENTS.md');
    assert.ok(fs.existsSync(agentsMd), 'Root AGENTS.md must exist');
    const content = fs.readFileSync(agentsMd, 'utf8');
    assert.ok(content.includes('.agents/skills'));
  });

  it('provides root CONSTRAINTS.md codifying mechanical lint, test, and build gates', () => {
    const constraintsMd = path.join(PROJECT_ROOT, 'CONSTRAINTS.md');
    assert.ok(fs.existsSync(constraintsMd), 'Root CONSTRAINTS.md must exist');
    const content = fs.readFileSync(constraintsMd, 'utf8');
    assert.ok(content.includes('npm run lint'));
    assert.ok(content.includes('npm run build'));
  });
});
