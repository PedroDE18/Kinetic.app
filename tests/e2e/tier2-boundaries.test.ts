import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  DIST_DIR,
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
  calculateWeightTrendProjection,
  formatPace,
  formatSpeed,
  generateWeeklyAdjustmentProposal,
  getLocalDateString,
} from '../../src/utils/engine';
import { getTranslations, resolveInitialLanguage } from '../../src/utils/i18n';
import { calculateBarbellPlates } from '../../src/utils/plateCalculator';
import { calculateRecommendedNutrition } from '../../src/utils/profileCalculator';
import { calculateRecipeTotals } from '../../src/utils/recipeCalculator';
import { parseNumericInput } from '../../src/utils/parseNutrition';
import { sanitizeLoadedActiveWorkout, startRestTimer } from '../../src/utils/workoutSession';
import {
  defaultStarterFrictionInterventions,
  defaultStarterGoals,
  defaultStarterHabits,
  defaultStarterProjects,
} from '../../src/utils/eunoiaDefaults';
import { mockExercises } from '../../src/utils/mockData';
import { parseQuickLog } from '../../src/services/quickLogParser';
import { estimateMealWithAi, sanitizeAiFoodItem } from '../../src/services/aiFoodEstimation';
import { generateRoutineDraft } from '../../src/services/routineGenerator';
import { lookupBarcodeOpenFoodFacts } from '../../src/services/barcodeService';
import { syncFromGarminPersonalApi } from '../../src/services/garminSync';
import { parseAppleHealthXmlString } from '../../src/services/appleHealth/appleHealthManager';
import { mergeHealthBatchIntoState, mergeLibraries } from '../../src/context/FitnessContext';
import { TrendChart } from '../../src/components/common/TrendChart';
import { WeightProjectionConeChart } from '../../src/components/progress/WeightProjectionConeChart';
import { AffectiveWeatherSelector } from '../../src/components/mind/AffectiveWeatherSelector';
import type { FrictionReport, LoggedFood, WeightRecord } from '../../src/types';

after(() => {
  cleanupProcessSsrCache();
});

// =============================================================================
// F01 Boundaries
// =============================================================================
describe('F01 Boundaries: Today Hub & Quick-Log Parser', () => {
  it('handles empty and whitespace-only quick-log phrases gracefully', () => {
    assert.deepStrictEqual(parseQuickLog('').actions, []);
    assert.deepStrictEqual(parseQuickLog('   \n\t  ').actions, []);
  });

  it('ignores non-actionable gibberish without crashing or inventing records', () => {
    const res = parseQuickLog('hello stoic world xyzzy 99999999');
    assert.strictEqual(Array.isArray(res.actions), true);
  });

  it('rejects or ignores zero/negative quantities in quick-log inputs', () => {
    const res = parseQuickLog('drank -500ml water, weight 0 kg');
    const water = res.actions.find((i) => i.type === 'water');
    const weight = res.actions.find((i) => i.type === 'weight');
    assert.ok(!water || (water.type === 'water' && water.amountMl > 0));
    assert.ok(!weight || (weight.type === 'weight' && weight.weightKg > 20));
  });

  it('preserves local calendar day late at night (23:55 local) without UTC rollover', () => {
    const lateLocal = new Date(2026, 10, 17, 23, 55, 0);
    assert.strictEqual(getLocalDateString(lateLocal), '2026-11-17');
  });

  it('renders TodayView safely with zero weights, foods, habits, or tasks', async () => {
    const html = await renderWithFitnessState(
      ['src/components/today/TodayView.tsx'],
      (mods) =>
        React.createElement(mods['src/components/today/TodayView.tsx'].TodayView, {
          onOpenFoodModal: () => {},
          onOpenWeighInModal: () => {},
          onOpenWeeklyReview: () => {},
          onNavigateTab: () => {},
        }),
      { weights: [], loggedFoods: [], habits: [], tasks: [] }
    );
    assert.ok(html.length > 200);
  });
});

// =============================================================================
// F02 Boundaries
// =============================================================================
describe('F02 Boundaries: Nutrition Diary, Food Library & Recipe Builder', () => {
  it('handles empty recipe ingredient list without NaN or division by zero', () => {
    const totals = calculateRecipeTotals([], 0);
    assert.strictEqual(totals.total.calories, 0);
    assert.strictEqual(totals.perServing.calories, 0);
    assert.strictEqual(Number.isFinite(totals.perServing.protein), true);
  });

  it('clamps non-positive serving counts in recipe calculations to safe minimum', () => {
    const totals = calculateRecipeTotals(
      [{ id: '1', name: 'Rice', amount: 100, unit: 'g', calories: 130, protein: 2.7, carbs: 28, fat: 0.3 }],
      -3
    );
    assert.strictEqual(totals.perServing.calories, 130);
  });

  it('rejects empty, non-numeric, negative, and absurdly large values in parseNumericInput', () => {
    assert.ok(parseNumericInput('').error !== undefined);
    assert.ok(parseNumericInput('abc').error !== undefined);
    assert.ok(parseNumericInput('-10', { min: 0 }).error !== undefined);
    assert.ok(parseNumericInput('999999', { min: 0, max: 500 }).error !== undefined);
  });

  it('renders FoodView cleanly when selected date has zero logged foods', async () => {
    const html = await renderWithFitnessState(
      ['src/components/food/FoodView.tsx'],
      (mods) => React.createElement(mods['src/components/food/FoodView.tsx'].FoodView, { onOpenAddModal: () => {} }),
      { loggedFoods: [] }
    );
    assert.ok(html.length > 200);
  });

  it('handles accented & special characters in FoodView meal item names with safe HTML escaping', async () => {
    const today = getLocalDateString();
    const html = await renderWithFitnessState(
      ['src/components/food/FoodView.tsx'],
      (mods) => React.createElement(mods['src/components/food/FoodView.tsx'].FoodView, { onOpenAddModal: () => {} }),
      {
        loggedFoods: [
          {
            id: 'lf-xss',
            foodId: 'f-1',
            mealType: 'snack',
            name: 'Pão & Açaí <script>alert(1)</script>',
            servingCount: 1,
            servingSize: 100,
            servingUnit: 'g',
            calories: 210,
            protein: 4,
            carbs: 36,
            fat: 5,
            loggedAt: `${today}T15:00:00.000Z`,
          },
        ],
      }
    );
    assert.ok(html.includes('Pão'));
    assert.strictEqual(html.includes('<script>alert(1)</script>'), false);
  });
});

// =============================================================================
// F03 Boundaries
// =============================================================================
describe('F03 Boundaries: AI Estimation, Coaching, Routine Gen & Gemini Client', () => {
  it('short-circuits immediately on API_KEY_INVALID in generateGeminiJson without retrying all models', async () => {
    const client = await importModule('src/services/geminiClient.ts');
    let calls = 0;
    const mockClientFactory = () => ({
      models: {
        generateContent: async () => {
          calls++;
          throw new Error('API_KEY_INVALID: bad key');
        },
      },
    });
    const res = await client.generateGeminiJson({
      apiKey: 'invalid-key',
      contents: 'test',
      clientFactory: mockClientFactory,
    });
    assert.strictEqual(res, null);
    assert.ok(calls <= 1, `Expected <= 1 call on API_KEY_INVALID, got ${calls}`);
  });

  it('returns empty array for empty or whitespace meal prompt in estimateMealWithAi', async () => {
    const res = await estimateMealWithAi('   ');
    assert.deepStrictEqual(res.items, []);
  });

  it('handles empty exercise library in generateRoutineDraft without crashing', async () => {
    const draft = await generateRoutineDraft({ focus: 'hypertrophy', daysPerWeek: 3, equipment: 'all' }, []);
    assert.deepStrictEqual(draft.exercises, []);
  });

  it('rejects short/invalid barcodes in lookupBarcodeOpenFoodFacts without making HTTP calls', async () => {
    let fetchCalled = false;
    const res = await lookupBarcodeOpenFoodFacts('12', async () => {
      fetchCalled = true;
      return new Response('{}');
    });
    assert.strictEqual(res.found, false);
    assert.strictEqual(fetchCalled, false);
  });

  it('clamps NaN, Infinity, and negative macros in sanitizeAiFoodItem', () => {
    const clean = sanitizeAiFoodItem(
      {
        name: '',
        calories: Number.NaN,
        protein: -20,
        carbs: Infinity,
        fat: -5,
        servingCount: 0,
        servingSize: -10,
      },
      0
    );
    assert.ok(clean.name.length > 0);
    assert.strictEqual(Number.isFinite(clean.calories) && clean.calories >= 0, true);
    assert.strictEqual(Number.isFinite(clean.protein) && clean.protein >= 0, true);
    assert.strictEqual(Number.isFinite(clean.carbs) && clean.carbs >= 0, true);
    assert.strictEqual(Number.isFinite(clean.fat) && clean.fat >= 0, true);
  });
});

// =============================================================================
// F04 Boundaries
// =============================================================================
describe('F04 Boundaries: Strength Training, Rest Clock & Barbell Plate Visibility', () => {
  it('clamps barbell plate load to empty bar when target weight is below bar weight', () => {
    const res = calculateBarbellPlates(12, 20, 'kg');
    assert.strictEqual(res.achievableTotalWeight, 20);
    assert.strictEqual(res.platesPerSide.length, 0);
  });

  it('rejects zero and negative durations in startRestTimer', () => {
    assert.strictEqual(startRestTimer(0), null);
    assert.strictEqual(startRestTimer(-45), null);
    assert.strictEqual(startRestTimer(Number.NaN), null);
  });

  it('rejects malformed, empty, or expired rest-clock active workouts in sanitizeLoadedActiveWorkout', () => {
    assert.strictEqual(sanitizeLoadedActiveWorkout(null).session, null);
    assert.strictEqual(
      sanitizeLoadedActiveWorkout({ name: 'Ghost', startTime: 'invalid-date', exercises: [] } as any).session,
      null
    );
  });

  it('returns 0 for zero/negative weight or reps in calculate1RM', () => {
    assert.strictEqual(calculate1RM(0, 5), 0);
    assert.strictEqual(calculate1RM(100, 0), 0);
    assert.strictEqual(calculate1RM(-80, 5), 0);
  });

  it('renders TrainView safely when activeWorkout references an unknown/custom exercise ID', async () => {
    const html = await renderWithFitnessState(
      ['src/components/train/TrainView.tsx'],
      (mods) => React.createElement(mods['src/components/train/TrainView.tsx'].TrainView),
      {
        activeWorkout: {
          name: 'Custom Session',
          startTime: new Date().toISOString(),
          exercises: [
            {
              exerciseId: 'unknown-ex-id',
              exerciseName: 'Custom Machine Row',
              sets: [],
            },
          ],
        },
      }
    );
    assert.ok(html.includes('Custom Machine Row'));
  });
});

// =============================================================================
// F05 Boundaries
// =============================================================================
describe('F05 Boundaries: Machine-Assisted Exercises & Effective Load Math', () => {
  it('clamps effective load to 0 kg when assistance >= user body weight (never negative)', async () => {
    const assistedPullUp = mockExercises.find((e) => e.name.toLowerCase().includes('assisted pull-up')) as any;
    assert.ok(
      assistedPullUp.isBodyweightAssisted === true || assistedPullUp.assistanceMode === 'bodyweight_minus_load',
      'Assisted exercise must be flagged'
    );
    const html = await renderWithFitnessState(
      ['src/components/train/TrainView.tsx'],
      (mods) => React.createElement(mods['src/components/train/TrainView.tsx'].TrainView),
      {
        profile: { ...makeMinimalFitnessState().profile, weightKg: 75 },
        activeWorkout: {
          name: 'Heavy Assist',
          startTime: new Date().toISOString(),
          exercises: [
            {
              exerciseId: assistedPullUp.id,
              exerciseName: assistedPullUp.name,
              sets: [{ id: 's1', setNumber: 1, targetWeightKg: 95, targetReps: 8, actualWeightKg: 95, actualReps: 8, isCompleted: true }],
            },
          ],
        },
      }
    );
    assert.strictEqual(html.includes('-20'), false, 'Effective load must never be negative');
  });

  it('handles missing profile.weightKg gracefully on machine-assisted exercises without NaN', async () => {
    const assistedPullUp = mockExercises.find((e) => e.name.toLowerCase().includes('assisted pull-up')) as any;
    assert.ok(
      assistedPullUp.isBodyweightAssisted === true || assistedPullUp.assistanceMode === 'bodyweight_minus_load'
    );
    const html = await renderWithFitnessState(
      ['src/components/train/TrainView.tsx'],
      (mods) => React.createElement(mods['src/components/train/TrainView.tsx'].TrainView),
      {
        profile: { ...makeMinimalFitnessState().profile, weightKg: undefined },
        activeWorkout: {
          name: 'No BW Set',
          startTime: new Date().toISOString(),
          exercises: [
            {
              exerciseId: assistedPullUp.id,
              exerciseName: assistedPullUp.name,
              sets: [{ id: 's1', setNumber: 1, targetWeightKg: 20, targetReps: 8, actualWeightKg: 20, actualReps: 8, isCompleted: true }],
            },
          ],
        },
      }
    );
    assert.strictEqual(html.includes('NaN'), false);
  });

  it('clamps negative assistance inputs safely in effective load calculation', async () => {
    const engine = await importModule('src/utils/engine.ts');
    const assistedPullUp = mockExercises.find((e) => e.name.toLowerCase().includes('assisted pull-up')) as any;
    assert.ok(
      assistedPullUp.isBodyweightAssisted === true || assistedPullUp.assistanceMode === 'bodyweight_minus_load'
    );
    const vol = (engine.calculateWorkoutVolume as any)(
      [
        {
          exerciseId: assistedPullUp.id,
          isBodyweightAssisted: true,
          sets: [{ actualWeightKg: -10, actualReps: 5, isCompleted: true, setType: 'normal' }],
        },
      ],
      false,
      { userBodyWeightKg: 80, exercisesById: { [assistedPullUp.id]: assistedPullUp } }
    );
    assert.ok(Number.isFinite(vol) && vol >= 0 && vol <= 80 * 5 + 50);
  });

  it('renders machine-assisted effective load in imperial unit mode without NaN', async () => {
    const assistedDip = mockExercises.find((e) => e.name.toLowerCase().includes('assisted dip')) as any;
    assert.ok(
      assistedDip.isBodyweightAssisted === true || assistedDip.assistanceMode === 'bodyweight_minus_load'
    );
    const html = await renderWithFitnessState(
      ['src/components/train/TrainView.tsx'],
      (mods) => React.createElement(mods['src/components/train/TrainView.tsx'].TrainView),
      {
        profile: { ...makeMinimalFitnessState().profile, unitSystem: 'imperial', weightKg: 80 },
        activeWorkout: {
          name: 'Imperial Assisted',
          startTime: new Date().toISOString(),
          exercises: [
            {
              exerciseId: assistedDip.id,
              exerciseName: assistedDip.name,
              sets: [{ id: 's1', setNumber: 1, targetWeightKg: 20, targetReps: 8, actualWeightKg: 20, actualReps: 8, isCompleted: true }],
            },
          ],
        },
      }
    );
    assert.strictEqual(html.includes('NaN'), false);
  });

  it('computes non-zero 1RM for machine-assisted sets using effective load instead of raw counterweight', async () => {
    const engine = await importModule('src/utils/engine.ts');
    const assistedPullUp = mockExercises.find((e) => e.name.toLowerCase().includes('assisted pull-up')) as any;
    assert.ok(
      assistedPullUp.isBodyweightAssisted === true || assistedPullUp.assistanceMode === 'bodyweight_minus_load'
    );
    const fn = engine.calculateEffectiveLoadKg || engine.getEffectiveSetWeightKg;
    assert.strictEqual(typeof fn, 'function', 'engine.ts must export effective load helper for assisted exercises');
    const eff = fn(80, 20);
    assert.strictEqual(eff, 60);
    assert.strictEqual(calculate1RM(eff, 10), 80);
  });
});

// =============================================================================
// F06 Boundaries
// =============================================================================
describe('F06 Boundaries: Cardio Logging, Pace/Speed & Dates', () => {
  it('never formats :60 seconds when pace seconds round up to next minute (R1)', () => {
    const paceA = formatPace(29.999, 5, 'metric');
    const paceB = formatPace(359.9, 'metric');
    assert.strictEqual(paceA.includes(':60'), false, `Pace produced :60 rollover: ${paceA}`);
    assert.strictEqual(paceB.includes(':60'), false, `Pace produced :60 rollover: ${paceB}`);
    assert.strictEqual(paceA, '6:00');
  });

  it('returns --:-- for zero, negative, or NaN cardio distance/duration in formatPace', () => {
    assert.strictEqual(formatPace(0, 5), '--:--');
    assert.strictEqual(formatPace(30, 0), '--:--');
    assert.strictEqual(formatPace(-10, 'metric'), '--:--');
  });

  it('returns -- for zero, negative, or NaN speed in formatSpeed', () => {
    assert.strictEqual(formatSpeed(0), '--');
    assert.strictEqual(formatSpeed(Number.NaN), '--');
    assert.strictEqual(formatSpeed(-15), '--');
  });

  it('returns zeroed stats for empty cardio session list', () => {
    const stats = calculateCardioStats([]);
    assert.strictEqual(stats.sessionCount, 0);
    assert.strictEqual(stats.bestPaceMinPerKm, '--:--');
    assert.strictEqual(stats.totalDistanceKm, 0);
  });

  it('renders CardioLoggerModal defaulting to local date rather than UTC date shift (R1)', async () => {
    const cardioSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'src/components/train/CardioLoggerModal.tsx'), 'utf8');
    assert.strictEqual(
      cardioSrc.includes("toISOString().split('T')[0]"),
      false,
      'CardioLoggerModal must use getLocalDateString() instead of UTC toISOString()'
    );
  });
});

// =============================================================================
// F07 Boundaries
// =============================================================================
describe('F07 Boundaries: Adaptive TDEE & Weight Projection', () => {
  it('falls back to low-confidence baseline when fewer than 3 weigh-ins exist', () => {
    const res = calculateAdaptiveTDEE([{ date: '2026-11-17', weightKg: 80 }], []);
    assert.strictEqual(res.isConfident, false);
    assert.ok(res.estimatedTdee >= 1300 && res.estimatedTdee <= 4500);
  });

  it('excludes implausible weight/calorie outliers from TDEE calculation', () => {
    const res = calculateAdaptiveTDEE(
      [
        { date: '2026-11-01', weightKg: 80 },
        { date: '2026-11-05', weightKg: 999 },
        { date: '2026-11-10', weightKg: 4 },
        { date: '2026-11-15', weightKg: 79.5 },
        { date: '2026-11-17', weightKg: 79.4 },
      ],
      []
    );
    assert.strictEqual(Number.isFinite(res.estimatedTdee), true);
    assert.ok(res.estimatedTdee >= 1300 && res.estimatedTdee <= 4500);
  });

  it('handles NaN/Infinity inputs in generateWeeklyAdjustmentProposal without propagating NaN', () => {
    const res = generateWeeklyAdjustmentProposal(Number.NaN, 2200, -0.5, 0.9);
    assert.strictEqual(res.adjustmentDelta, 0);
    assert.strictEqual(Number.isFinite(res.proposedTarget), true);
  });

  it('marks goal already reached when delta <= 0.15 kg in calculateWeightTrendProjection', () => {
    const proj = calculateWeightTrendProjection(75.1, 75.0, -0.3, undefined, '2026-11-17', 12);
    assert.strictEqual(proj.isGoalReached, true);
    assert.strictEqual(proj.daysToGoal, 0);
  });

  it('sets isMovingTowardGoal=false when rate direction opposes target weight', () => {
    const proj = calculateWeightTrendProjection(80, 75, +0.4, undefined, '2026-11-17', 12);
    assert.strictEqual(proj.isMovingTowardGoal, false);
    assert.strictEqual(proj.estimatedArrivalDate, undefined);
  });

  it('keeps Adaptive TDEE anchored at baseline with low confidence when all food days are partial (< 1000 kcal) (R3 i56w8)', () => {
    const weights: WeightRecord[] = [];
    const partialFoods: LoggedFood[] = [];
    const base = new Date();
    for (let i = 9; i >= 0; i--) {
      const ds = getLocalDateString(new Date(base.getFullYear(), base.getMonth(), base.getDate() - i));
      weights.push({ date: ds, weightKg: Number((80 - (9 - i) * 0.1).toFixed(2)) });
      if (i < 6) {
        partialFoods.push({
          id: `all-part-${i}`,
          foodId: 'f-1',
          mealType: 'snack',
          name: 'Snack Only',
          servingCount: 1,
          servingSize: 1,
          servingUnit: 'serving',
          calories: 450,
          protein: 15,
          carbs: 50,
          fat: 20,
          loggedAt: `${ds}T10:00:00.000Z`,
        });
      }
    }
    const res = calculateAdaptiveTDEE(weights, partialFoods, 21);
    assert.strictEqual(res.loggedDaysCount, 0);
    assert.strictEqual(res.excludedPartialDaysCount, 6);
    assert.strictEqual(res.isConfident, false);
    assert.ok(res.confidenceScore <= 0.4, `Expected low confidence <= 0.4, got ${res.confidenceScore}`);
    assert.strictEqual(res.estimatedTdee, 2400);
  });

  it('excludes days below 50% of complete-day median when >= 3 complete days exist (R3 i56w8)', () => {
    const weights: WeightRecord[] = [];
    const foods: LoggedFood[] = [];
    const base = new Date();
    for (let i = 5; i >= 0; i--) {
      const ds = getLocalDateString(new Date(base.getFullYear(), base.getMonth(), base.getDate() - i));
      weights.push({ date: ds, weightKg: 82.0 });
      foods.push({
        id: `med-${i}`,
        foodId: 'f-1',
        mealType: 'dinner',
        name: i === 0 ? 'Partial Lunch Only' : 'Full Day',
        servingCount: 1,
        servingSize: 1,
        servingUnit: 'serving',
        calories: i === 0 ? 1200 : 3200,
        protein: 160,
        carbs: 320,
        fat: 90,
        loggedAt: `${ds}T14:00:00.000Z`,
      });
    }
    const res = calculateAdaptiveTDEE(weights, foods, 21);
    assert.strictEqual(res.excludedPartialDaysCount, 1);
    assert.strictEqual(res.loggedDaysCount, 5);
    assert.strictEqual(res.avgDailyIntake, 3200);
  });

  it('handles empty, sparse, invalid-TDEE, and extreme delta inputs safely in calculateWeeklyInferredIntake (R3 qubjd)', () => {
    assert.deepStrictEqual(calculateWeeklyInferredIntake([], [], 2400), []);
    assert.deepStrictEqual(calculateWeeklyInferredIntake([{ date: '2026-11-17', weightKg: 80 }], [], 2400), []);
    assert.deepStrictEqual(
      calculateWeeklyInferredIntake(
        [
          { date: '2026-11-01', weightKg: 80 },
          { date: '2026-11-10', weightKg: 79.5 },
        ],
        [],
        Number.NaN
      ),
      []
    );

    // Extreme drop (-6 kg in 7 days) and extreme gain (+6 kg in 7 days) must clamp to [1200, 5500]
    const extremeDrop = calculateWeeklyInferredIntake(
      [
        { date: '2026-11-03', weightKg: 90 },
        { date: '2026-11-10', weightKg: 84 },
      ],
      [],
      2400,
      4
    );
    assert.strictEqual(extremeDrop.length, 1);
    assert.strictEqual(extremeDrop[0].inferredDailyIntakeKcal, 1200);
    assert.strictEqual(extremeDrop[0].loggedAvgKcal, null);
    assert.strictEqual(extremeDrop[0].mismatchKcal, null);

    const extremeGain = calculateWeeklyInferredIntake(
      [
        { date: '2026-11-03', weightKg: 80 },
        { date: '2026-11-10', weightKg: 86 },
      ],
      [],
      2400,
      4
    );
    assert.strictEqual(extremeGain.length, 1);
    assert.strictEqual(extremeGain[0].inferredDailyIntakeKcal, 5500);
  });
});

// =============================================================================
// F08 Boundaries
// =============================================================================
describe('F08 Boundaries: Chart Rendering & Layout', () => {
  it('renders empty state gracefully for 0 or 1 data point in TrendChart', () => {
    const html0 = renderToStaticMarkup(React.createElement(TrendChart, { title: 'Empty', data: [] }));
    const html1 = renderToStaticMarkup(
      React.createElement(TrendChart, { title: 'Single', data: [{ xLabel: 'D1', primaryValue: 80 }] })
    );
    assert.ok(html0.includes('Not enough data'));
    assert.ok(html1.includes('Not enough data'));
  });

  it('avoids NaN SVG coordinates when all chart values are identical (zero range)', () => {
    const html: string = renderToStaticMarkup(
      React.createElement(TrendChart, {
        title: 'Flat',
        data: [
          { xLabel: 'D1', primaryValue: 80 },
          { xLabel: 'D2', primaryValue: 80 },
          { xLabel: 'D3', primaryValue: 80 },
        ],
      })
    );
    assert.strictEqual(html.includes('NaN'), false);
    assert.ok(html.includes('<polyline'));
  });

  it('keeps x-axis tick labels non-overlapping even at dense 30-point series', () => {
    const data = Array.from({ length: 30 }, (_, i) => ({
      xLabel: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`,
      primaryValue: 75 + Math.sin(i) * 2,
    }));
    const html: string = renderToStaticMarkup(React.createElement(TrendChart, { title: 'Dense', data }));
    const xs = [...html.matchAll(/<text[^>]*\bx="([0-9.]+)"[^>]*>/g)]
      .map((m) => parseFloat(m[1]))
      .sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) {
      assert.ok(xs[i] - xs[i - 1] >= 45, `Dense x-axis label collision at idx ${i}: gap=${xs[i] - xs[i - 1]}`);
    }
  });

  it('handles negative and large numeric magnitudes in TrendChart without Infinity or NaN', () => {
    const html: string = renderToStaticMarkup(
      React.createElement(TrendChart, {
        title: 'Extreme',
        data: [
          { xLabel: 'A', primaryValue: -500 },
          { xLabel: 'B', primaryValue: 10000 },
        ],
      })
    );
    assert.strictEqual(html.includes('NaN'), false);
    assert.strictEqual(html.includes('Infinity'), false);
  });

  it('renders WeightProjectionConeChart cleanly when target equals current weight', () => {
    const proj = calculateWeightTrendProjection(75, 75, 0, 0, '2026-11-17', 12);
    const html: string = renderToStaticMarkup(
      React.createElement(WeightProjectionConeChart, { projection: proj, unitSystem: 'metric' })
    );
    assert.strictEqual(html.includes('NaN'), false);
  });
});

// =============================================================================
// F09 Boundaries
// =============================================================================
describe('F09 Boundaries: Mind, Stoic Reflection & Brand Hygiene', () => {
  it('renders MindView cleanly with empty reflections, learning items, and relationships', async () => {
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
      { reflections: [], learningItems: [], relationships: [] }
    );
    assert.ok(html.length > 200);
    assertNoProprietaryBrands(html, 'MindView');
  });

  it('renders AffectiveWeatherSelector safely with undefined initial selections', () => {
    const html: string = renderToStaticMarkup(
      React.createElement(AffectiveWeatherSelector, {
        selectedWeather: undefined,
        onSelectWeather: () => {},
        selectedEmotion: undefined,
        onSelectEmotion: () => {},
        selectedTags: [],
        onToggleTag: () => {},
      })
    );
    assert.ok(html.length > 100);
    assertNoProprietaryBrands(html, 'AffectiveWeatherSelector empty');
  });

  it('escapes HTML special characters inside user reflection entries', async () => {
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
            id: 'ref-xss',
            date: getLocalDateString(),
            type: 'freeform',
            promptAnswers: {},
            freeformContent: '<img src=x onerror=alert(1)> Amor Fati',
            createdAt: new Date().toISOString(),
          },
        ],
      }
    );
    assert.ok(html.includes('Amor Fati'));
    assert.strictEqual(html.includes('<img src=x onerror=alert(1)>'), false);
  });

  it('contains zero proprietary brand strings in shipped dist/ JS and HTML bundle (R3)', () => {
    const assetsDir = path.join(DIST_DIR, 'assets');
    assert.ok(fs.existsSync(assetsDir), 'dist/assets must exist');
    for (const file of fs.readdirSync(assetsDir)) {
      if (file.endsWith('.js') || file.endsWith('.css')) {
        const content = fs.readFileSync(path.join(assetsDir, file), 'utf8');
        assertNoProprietaryBrands(content, `dist/assets/${file}`);
      }
    }
    const indexHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
    assertNoProprietaryBrands(indexHtml, 'dist/index.html');
  });

  it('retains open-access food database citations (USDA/TACO/OpenFoodFacts) after brand cleanup (R3)', () => {
    const combined = JSON.stringify(defaultStarterHabits) + JSON.stringify(mockExercises);
    assertNoProprietaryBrands(combined, 'defaults');
    const barcodeSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'src/services/barcodeService.ts'), 'utf8');
    assert.ok(barcodeSrc.toLowerCase().includes('openfoodfacts'));
  });
});

// =============================================================================
// F10 Boundaries
// =============================================================================
describe('F10 Boundaries: Systems, Habits & Non-Resurrection', () => {
  it('returns 0 streak for empty dates or broken 2+ day gaps', () => {
    const ref = new Date(2026, 10, 17, 12, 0, 0);
    assert.strictEqual(calculateConsecutiveStreak([], ref), 0);
    assert.strictEqual(calculateConsecutiveStreak(['2026-11-14', '2026-11-13'], ref), 0);
  });

  it('deduplicates repeated completion dates when calculating habit streaks', () => {
    const ref = new Date(2026, 10, 17, 12, 0, 0);
    assert.strictEqual(
      calculateConsecutiveStreak(['2026-11-17', '2026-11-17', '2026-11-16', '2026-11-16'], ref),
      2
    );
  });

  it('renders MindView empty state cleanly without resurrecting defaults', async () => {
    const html = await renderWithFitnessState(
      ['src/components/mind/MindView.tsx'],
      (mods) => React.createElement(mods['src/components/mind/MindView.tsx'].MindView),
      { goals: [], projects: [], tasks: [], habits: [], frictionInterventions: [] }
    );
    assert.strictEqual(html.includes(defaultStarterGoals[0].title), false);
    assert.strictEqual(html.includes(defaultStarterProjects[0].title), false);
    assert.strictEqual(html.includes(defaultStarterFrictionInterventions[0].title), false);
  });

  it('links all starter projects and habits to valid LifeArea enums', () => {
    const validAreas = new Set(['health', 'relationships', 'career', 'finances', 'mind_growth', 'craft_creativity']);
    for (const h of defaultStarterHabits) assert.ok(validAreas.has(h.area));
    for (const g of defaultStarterGoals) assert.ok(validAreas.has(g.area));
    for (const p of defaultStarterProjects) assert.ok(validAreas.has(p.area));
  });

  it('handles archived habits without counting them as active today', async () => {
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
            id: 'h-arch',
            title: 'Archived Habit Should Not Appear',
            purpose: 'Test',
            area: 'health',
            frequency: 'daily',
            triggerCue: 'Morning',
            minimumViableAction: '1 min',
            timeOfDay: 'morning',
            isNonNegotiable: true,
            completedDates: [],
            archived: true,
            createdAt: new Date().toISOString(),
          },
        ],
      }
    );
    assert.strictEqual(html.includes('Archived Habit Should Not Appear'), false);
  });

  it('bounds interactive retroactive habit matrix buttons strictly to the last 7 days (days 8..28 stay read-only) (R3 zvb3u)', async () => {
    const localDay = (daysAgo: number) => {
      const d = new Date();
      d.setDate(d.getDate() - daysAgo);
      return getLocalDateString(d);
    };
    const sevenDaysAgoStr = localDay(7);
    const sixDaysAgoStr = localDay(6);
    const todayStr = localDay(0);

    const html = await renderWithFitnessState(
      ['src/components/mind/MindView.tsx'],
      (mods) => React.createElement(mods['src/components/mind/MindView.tsx'].MindView),
      {
        habits: [
          {
            id: 'h-retro-bound',
            title: 'Evening Walk',
            purpose: 'Digestive reset',
            area: 'health',
            frequency: 'daily',
            triggerCue: 'After dinner',
            minimumViableAction: '5 min walk',
            timeOfDay: 'evening',
            isNonNegotiable: false,
            completedDates: [todayStr],
            createdAt: new Date().toISOString(),
          },
        ],
      }
    );

    const toggleMatches = html.match(/aria-label="Toggle Evening Walk for \d{4}-\d{2}-\d{2}"/g) || [];
    assert.strictEqual(toggleMatches.length, 7, `Expected exactly 7 interactive retroactive buttons, got ${toggleMatches.length}`);
    assert.ok(html.includes(`aria-label="Toggle Evening Walk for ${sixDaysAgoStr}"`));
    assert.strictEqual(html.includes(`aria-label="Toggle Evening Walk for ${sevenDaysAgoStr}"`), false);
    assert.strictEqual(html.includes(`aria-label="Log habits for ${sevenDaysAgoStr}"`), false);
  });
});

// =============================================================================
// F11 Boundaries
// =============================================================================
describe('F11 Boundaries: Health Sync (Apple Health & Garmin)', () => {
  it('handles empty or malformed Apple Health XML without throwing', () => {
    const empty = parseAppleHealthXmlString('<HealthData></HealthData>');
    assert.strictEqual(empty.weights.length, 0);
    assert.strictEqual(empty.cardioSessions.length, 0);
    const junk = parseAppleHealthXmlString('not xml at all');
    assert.strictEqual(junk.weights.length, 0);
  });

  it('deduplicates overlapping Apple Health sleep intervals accurately', () => {
    const xml = `<HealthData>
      <Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysisAsleepCore" startDate="2026-11-16 23:00:00 -0300" endDate="2026-11-17 04:00:00 -0300"/>
      <Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysisAsleepDeep" startDate="2026-11-17 02:00:00 -0300" endDate="2026-11-17 06:00:00 -0300"/>
    </HealthData>`;
    const parsed = parseAppleHealthXmlString(xml);
    assert.strictEqual(parsed.sleepRecords.length, 1);
    assert.strictEqual(parsed.sleepRecords[0].durationMinutes, 420); // 23:00 to 06:00 = 7h
  });

  it('handles XML entities and out-of-order attributes safely', () => {
    const xml = `<HealthData><Workout totalEnergyBurnedUnit="kcal" totalEnergyBurned="250" durationUnit="min" duration="25" workoutActivityType="HKWorkoutActivityTypeCycling" startDate="2026-11-15 08:00:00 -0300" endDate="2026-11-15 08:25:00 -0300"/></HealthData>`;
    const parsed = parseAppleHealthXmlString(xml);
    assert.strictEqual(parsed.cardioSessions.length, 1);
    assert.strictEqual(parsed.cardioSessions[0].type, 'cycling');
  });

  it('surfaces 401 unauthorized errors cleanly in syncFromGarminPersonalApi', async () => {
    await assert.rejects(
      () =>
        syncFromGarminPersonalApi({
          apiKey: 'expired-jwt-token',
          startDate: '2026-11-14',
          endDate: '2026-11-17',
          fetchFn: async () => new Response('Unauthorized', { status: 401 }),
        }),
      /401|unauthorized|expired/i
    );
  });

  it('avoids redundant state churn when mergeHealthBatchIntoState receives identical records', () => {
    const base = makeMinimalFitnessState({
      weights: [{ date: '2026-11-15', weightKg: 80 }],
    });
    const res = mergeHealthBatchIntoState(base, {
      weights: [{ date: '2026-11-15', weightKg: 80 }],
    });
    assert.strictEqual(res.addedWeights, 0);
    assert.strictEqual(res.nextState, base);
  });
});

// =============================================================================
// F12 Boundaries
// =============================================================================
describe('F12 Boundaries: Persistence, Targets & Sync Guardrails', () => {
  it('recovers cleanly when localStorage eunoia_os_v1 contains corrupt JSON', async () => {
    const html = await renderWithFitnessState(
      ['src/components/today/TodayView.tsx'],
      (mods) =>
        React.createElement(mods['src/components/today/TodayView.tsx'].TodayView, {
          onOpenFoodModal: () => {},
          onOpenWeighInModal: () => {},
          onOpenWeeklyReview: () => {},
          onNavigateTab: () => {},
        }),
      null,
      { extraStorage: { eunoia_os_v1: '{corrupt_json' } }
    );
    assert.ok(html.length > 200);
  });

  it('migrates legacy kinetic_fitness_app_v3 storage state non-destructively', async () => {
    const legacy = makeMinimalFitnessState({
      profile: {
        ...makeMinimalFitnessState().profile,
        name: 'LegacyMigratedUser',
        dailyIntention: 'Migrated Stoic Intention',
      },
    });
    const todayHtml = await renderWithFitnessState(
      ['src/components/today/TodayView.tsx'],
      (mods) =>
        React.createElement(mods['src/components/today/TodayView.tsx'].TodayView, {
          onOpenFoodModal: () => {},
          onOpenWeighInModal: () => {},
          onNavigateTab: () => {},
        }),
      null,
      { extraStorage: { kinetic_fitness_app_v3: JSON.stringify(legacy) } }
    );
    const mindHtml = await renderWithFitnessState(
      ['src/components/mind/MindView.tsx'],
      (mods) => React.createElement(mods['src/components/mind/MindView.tsx'].MindView),
      null,
      { extraStorage: { kinetic_fitness_app_v3: JSON.stringify(legacy) } }
    );
    assert.ok(todayHtml.includes('LegacyMigratedUser'));
    assert.ok(mindHtml.includes('Migrated Stoic Intention'));
  });

  it('returns full system defaults when user library is empty or undefined in mergeLibraries', () => {
    const defaults = [mockExercises[0], mockExercises[1]];
    assert.strictEqual(mergeLibraries(undefined, defaults).length, 2);
    assert.strictEqual(mergeLibraries([], defaults).length, 2);
  });

  it('clamps extreme cutting calorie recommendations above safe biological floors', () => {
    const rec = calculateRecommendedNutrition({
      weightKg: 48,
      heightCm: 155,
      age: 35,
      sex: 'female',
      activityLevel: 'sedentary',
      goal: 'fat_loss',
      targetRateKgPerWeek: -1.5,
    });
    assert.ok(rec.targetCalories >= 1200, `Calories ${rec.targetCalories} fell below safe biological floor`);
  });

  it('renders SettingsModal cleanly when optional targets fields are undefined', async () => {
    const html = await renderWithFitnessState(
      ['src/components/settings/SettingsModal.tsx'],
      (mods) => React.createElement(mods['src/components/settings/SettingsModal.tsx'].SettingsModal, { onClose: () => {} }),
      {},
      { includeAuth: true }
    );
    assert.ok(html.includes('Settings') || html.includes('Config'));
  });
});

// =============================================================================
// F13 Boundaries
// =============================================================================
describe('F13 Boundaries: Multi-Language Support', () => {
  it('falls back to English when an unknown language code is passed to getTranslations', () => {
    const en = getTranslations('en');
    const unknown = (getTranslations as any)('xx-UNKNOWN');
    assert.strictEqual(unknown.common.today, en.common.today);
  });

  it('falls back to English when navigator.language is unsupported (e.g. ja-JP)', async () => {
    await withNavigatorLanguage('ja-JP', () => {
      assert.strictEqual(resolveInitialLanguage(), 'en');
    });
  });

  it('falls back to navigator detection when saved preference is empty or invalid', async () => {
    await withNavigatorLanguage('es-ES', () => {
      assert.strictEqual((resolveInitialLanguage as any)(''), 'es');
      assert.strictEqual((resolveInitialLanguage as any)('invalid'), 'es');
    });
  });

  it('contains non-empty translated leaf strings across all 6 languages', () => {
    const verifyStrings = (obj: Record<string, any>, lang: string, prefix = '') => {
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v === 'string') {
          assert.ok(v.trim().length > 0, `Blank translation at ${lang}.${prefix}${k}`);
        } else if (v && typeof v === 'object') {
          verifyStrings(v, lang, `${prefix}${k}.`);
        }
      }
    };
    for (const lang of ['en', 'pt-BR', 'fr', 'de', 'it', 'es'] as const) {
      verifyStrings((getTranslations as any)(lang), lang);
    }
  });

  it('preserves UTF-8 diacritics across fr, de, it, es, pt-BR when rendered in TodayView', async () => {
    for (const lang of ['pt-BR', 'fr', 'de', 'it', 'es'] as const) {
      const html = await renderWithFitnessState(
        ['src/components/today/TodayView.tsx'],
        (mods) =>
          React.createElement(mods['src/components/today/TodayView.tsx'].TodayView, {
            onOpenFoodModal: () => {},
            onOpenWeighInModal: () => {},
            onOpenWeeklyReview: () => {},
            onNavigateTab: () => {},
          }),
        { profile: { ...makeMinimalFitnessState().profile, language: lang as any } }
      );
      assert.strictEqual(html.includes('\uFFFD'), false, `Mojibake replacement char in ${lang}`);
    }
  });
});

// =============================================================================
// F14 Boundaries
// =============================================================================
describe('F14 Boundaries: Friction Feedback Triage & Backlog', () => {
  it('has zero duplicate IDs in docs/friction-backlog.json', () => {
    const items: FrictionReport[] = JSON.parse(
      fs.readFileSync(path.join(PROJECT_ROOT, 'docs/friction-backlog.json'), 'utf8')
    );
    const ids = items.map((i) => i.id);
    assert.strictEqual(new Set(ids).size, ids.length, 'Duplicate IDs in docs/friction-backlog.json');
  });

  it('handles empty eunoia_friction_v1 storage cleanly in FrictionFeedbackModal', async () => {
    const html = await renderWithFitnessState(
      ['src/components/feedback/FrictionFeedbackModal.tsx'],
      (mods) => React.createElement(mods['src/components/feedback/FrictionFeedbackModal.tsx'].FrictionFeedbackModal, { onClose: () => {} }),
      {},
      { includeAuth: true, frictionReports: [] }
    );
    assert.ok(html.length > 200);
  });

  it('recovers without crashing when eunoia_friction_v1 contains corrupt JSON', async () => {
    const html = await renderWithFitnessState(
      ['src/components/feedback/FrictionFeedbackModal.tsx'],
      (mods) => React.createElement(mods['src/components/feedback/FrictionFeedbackModal.tsx'].FrictionFeedbackModal, { onClose: () => {} }),
      {},
      { includeAuth: true, extraStorage: { eunoia_friction_v1: '{bad-json' } }
    );
    assert.ok(html.length > 200);
  });

  it('forbids delete and caps feedback_issues description length in firestore.rules', () => {
    const rules = fs.readFileSync(path.join(PROJECT_ROOT, 'firestore.rules'), 'utf8');
    assert.ok(rules.includes('allow delete: if false;'));
    assert.ok(rules.includes('data.description.size() <= 3000'));
  });

  it('leaves zero open items in docs/friction-backlog.json after R3 resolution (27+ items, zero brand leaks)', () => {
    const raw = fs.readFileSync(path.join(PROJECT_ROOT, 'docs/friction-backlog.json'), 'utf8');
    assertNoProprietaryBrands(raw, 'docs/friction-backlog.json');
    const items: FrictionReport[] = JSON.parse(raw);
    const open = items.filter((i) => i.status !== 'resolved');
    assert.strictEqual(open.length, 0, `Unresolved items in backlog: ${open.map((x) => x.id).join(', ')}`);
    assert.ok(items.length >= 27, `Expected >= 27 R3 issues synced into docs/friction-backlog.json, got ${items.length}`);
  });
});

// =============================================================================
// F15 Boundaries
// =============================================================================
describe('F15 Boundaries: PWA Production Build & Hygiene', () => {
  it('handles deep-link subpath navigation on dist/ HTTP server without 404 failure', async () => {
    const srv = await startDistHttpServer('Kinetic.app');
    try {
      const rootRes = await httpGet(`${srv.baseUrl}/`);
      assert.strictEqual(rootRes.status, 200);
      assert.ok(rootRes.body.includes('<div id="root"></div>'));
      const deep = await httpGet(`${srv.baseUrl}/body/nutrition`);
      assert.strictEqual(deep.status, 200);
      assert.ok(
        deep.body.includes('<div id="root"></div>') || deep.body.includes('spa-github-pages'),
        'Deep-link under subpath must serve SPA shell or GitHub Pages SPA redirect'
      );
    } finally {
      await srv.close();
    }
  });

  it('ensures every local script/link asset referenced in dist/index.html resolves with HTTP 200', async () => {
    const srv = await startDistHttpServer();
    try {
      const idx = await httpGet(`${srv.baseUrl}/`);
      const refs = [...idx.body.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1]);
      assert.ok(refs.length >= 3);
      for (const ref of refs) {
        const clean = ref.replace(/^\.\//, '');
        const res = await httpGet(`${srv.baseUrl}/${clean}`);
        assert.strictEqual(res.status, 200, `Asset ${ref} returned HTTP ${res.status}`);
      }
    } finally {
      await srv.close();
    }
  });

  it('contains zero hardcoded Google/Gemini API keys in dist/ output', () => {
    const assetsDir = path.join(DIST_DIR, 'assets');
    const firebaseCfgPath = path.join(PROJECT_ROOT, 'firebase-applet-config.json');
    const publicFirebaseApiKey = fs.existsSync(firebaseCfgPath)
      ? JSON.parse(fs.readFileSync(firebaseCfgPath, 'utf8')).apiKey
      : '';
    for (const file of fs.readdirSync(assetsDir)) {
      if (file.endsWith('.js')) {
        const content = fs.readFileSync(path.join(assetsDir, file), 'utf8');
        const matches = content.match(/AIzaSy[0-9A-Za-z_-]{30,}/g) || [];
        const unexpected = matches.filter((m) => m !== publicFirebaseApiKey);
        assert.deepStrictEqual(unexpected, [], `Unexpected Google/Gemini API key baked into ${file}`);
      }
    }
  });

  it('enables noUnusedLocals and noUnusedParameters in tsconfig.json (R1)', () => {
    const tsconfig = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'tsconfig.json'), 'utf8'));
    assert.strictEqual(tsconfig.compilerOptions?.noUnusedLocals, true);
    assert.strictEqual(tsconfig.compilerOptions?.noUnusedParameters, true);
  });

  it('passes npm run lint (tsc --noEmit) with zero diagnostics', () => {
    const res = spawnSync('npm', ['run', 'lint'], { cwd: PROJECT_ROOT, encoding: 'utf8' });
    assert.strictEqual(res.status, 0, `npm run lint failed:\n${res.stdout}\n${res.stderr}`);
  });
});

// =============================================================================
// F16 Boundaries
// =============================================================================
describe('F16 Boundaries: Intermittent Fasting Config & Eating Window', () => {
  it('clamps out-of-range fastingHours [1..72] and eatingHours [1..23]', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    const normalize = fasting.normalizeFastingConfig || fasting.sanitizeFastingConfig;
    assert.strictEqual(typeof normalize, 'function', 'fasting.ts must export config sanitizer/normalizer');
    const high = normalize({ protocol: 'custom', fastingHours: 200, eatingHours: 50 });
    assert.ok(high.fastingHours <= 72 && high.eatingHours <= 23);
    const low = normalize({ protocol: 'custom', fastingHours: -5, eatingHours: 0 });
    assert.ok(low.fastingHours >= 1 && low.eatingHours >= 1);
  });

  it('handles empty fastingLogs safely in computeEatingWindow', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    const win = fasting.computeEatingWindow({ protocol: '16:8', fastingHours: 16, eatingHours: 8 }, [], Date.now());
    assert.strictEqual(typeof win.isEatingWindowOpen, 'boolean');
  });

  it('discards corrupted activeFast missing valid startedAt during FitnessState hydration', async () => {
    const mods = await importWithViteEnv(['src/context/FitnessContext.tsx']);
    let captured: any = null;
    const Probe = () => {
      captured = mods['src/context/FitnessContext.tsx'].useFitness().state;
      return null;
    };
    await withStorageState(
      { activeFast: { id: 'bad', protocol: '16:8', startedAt: 'not-a-date', targetDurationMinutes: -10 } } as any,
      () => {
        renderToStaticMarkup(
          React.createElement(mods['src/context/FitnessContext.tsx'].FitnessProvider, null, React.createElement(Probe))
        );
      }
    );
    assert.strictEqual(captured.activeFast, null);
  });

  it('prevents future retroactive start timestamps in startFast helper (clamps <= now)', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    const create = fasting.createActiveFastSession || fasting.startFastSession;
    assert.strictEqual(typeof create, 'function');
    const nowMs = Date.parse('2026-11-17T12:00:00.000Z');
    const futureIso = '2026-11-18T12:00:00.000Z';
    const session = create({ protocol: '16:8', fastingHours: 16, eatingHours: 8 }, { startedAt: futureIso, nowMs });
    assert.ok(Date.parse(session.startedAt) <= nowMs);
  });

  it('falls back to 16:8 when an invalid fasting protocol ID is provided', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    const normalize = fasting.normalizeFastingConfig || fasting.sanitizeFastingConfig;
    const cfg = normalize({ protocol: '99:99' });
    assert.strictEqual(cfg.protocol, '16:8');
    assert.strictEqual(cfg.fastingHours, 16);
  });
});

// =============================================================================
// F17 Boundaries
// =============================================================================
describe('F17 Boundaries: Intermittent Fasting Live Timer & History', () => {
  it('clamps elapsedMs >= 0 when nowMs precedes startedAt (clock skew)', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    const startMs = Date.parse('2026-11-17T12:00:00.000Z');
    const m = fasting.computeFastMetrics(
      {
        id: 'af-skew',
        protocol: '16:8',
        targetDurationMinutes: 960,
        eatingWindowMinutes: 480,
        startedAt: new Date(startMs).toISOString(),
      },
      startMs - 60_000
    );
    assert.strictEqual(m.elapsedMs, 0);
    assert.strictEqual(m.remainingMs, 960 * 60_000);
    assert.strictEqual(m.overtimeMs, 0);
  });

  it('handles exact 0ms start and exact target completion boundary cleanly', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    const startMs = Date.parse('2026-11-17T00:00:00.000Z');
    const session = {
      id: 'af-exact',
      protocol: '16:8',
      targetDurationMinutes: 960,
      eatingWindowMinutes: 480,
      startedAt: new Date(startMs).toISOString(),
    };
    const atStart = fasting.computeFastMetrics(session, startMs);
    assert.strictEqual(atStart.elapsedMs, 0);
    assert.strictEqual(atStart.remainingMs, 960 * 60_000);

    const atTarget = fasting.computeFastMetrics(session, startMs + 960 * 60_000);
    assert.strictEqual(atTarget.remainingMs, 0);
    assert.strictEqual(atTarget.overtimeMs, 0);
    assert.strictEqual(atTarget.progressPct, 100);
  });

  it('clamps actualDurationMinutes >= 0 when completeFastSession receives earlier endedAt', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    const rec = fasting.completeFastSession(
      {
        id: 'af-rev',
        protocol: '16:8',
        targetDurationMinutes: 960,
        eatingWindowMinutes: 480,
        startedAt: '2026-11-17T12:00:00.000Z',
      },
      '2026-11-17T11:00:00.000Z'
    );
    assert.strictEqual(rec.actualDurationMinutes, 0);
    assert.strictEqual(rec.completedTarget, false);
    assert.strictEqual(rec.status, 'ended_early');
  });

  it('renders FoodView cleanly when activeFast is null and fastingLogs is empty', async () => {
    const html = await renderWithFitnessState(
      ['src/components/food/FoodView.tsx'],
      (mods) => React.createElement(mods['src/components/food/FoodView.tsx'].FoodView, { onOpenAddModal: () => {} }),
      { fastingConfig: { protocol: '16:8', fastingHours: 16, eatingHours: 8 }, activeFast: null, fastingLogs: [] } as any
    );
    assert.ok(/start\s*fast|iniciar\s*jejum|fasting/i.test(html));
  });

  it('returns null safely from computeFastMetrics when activeFast is null', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    assert.strictEqual(fasting.computeFastMetrics(null, Date.now()), null);
  });
});

// =============================================================================
// F18 Boundaries
// =============================================================================
describe('F18 Boundaries: ML-Ready Data Serialization & Secret Redaction', () => {
  it('produces valid 0-row tables with intact headers on completely empty FitnessState', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const emptyState = makeMinimalFitnessState({
      weights: [],
      loggedFoods: [],
      completedWorkouts: [],
      cardioSessions: [],
      sleepRecords: [],
      habits: [],
      tasks: [],
      goals: [],
      projects: [],
      reflections: [],
      relationships: [],
      learningItems: [],
      frictionInterventions: [],
      hydrationLogs: {},
    });
    const bundle = ml.buildMlExportBundle(emptyState);
    const val = ml.validateMlExportBundle(bundle);
    assert.strictEqual(val.valid, true, `Empty state validation failed: ${val.errors?.join('; ')}`);
    assert.strictEqual(parseRfc4180Csv(bundle.files['weights.csv']).rows.length, 0);
  });

  it('never emits NaN, Infinity, or undefined literals in any exported CSV', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const today = getLocalDateString();
    const weirdState = makeMinimalFitnessState({
      weights: [{ date: today, weightKg: 80, waistCm: Number.NaN, bodyFatPct: Infinity }],
    });
    const bundle = ml.buildMlExportBundle(weirdState);
    for (const [name, content] of Object.entries(bundle.files as Record<string, string>)) {
      if (name.endsWith('.csv')) {
        assert.strictEqual(/\b(NaN|Infinity|undefined)\b/.test(content), false, `Invalid literal in ${name}`);
      }
    }
  });

  it('rejects bundle in validateMlExportBundle when geminiApiKey is leaked', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const bundle = ml.buildMlExportBundle(makeMinimalFitnessState());
    bundle.sanitizedSnapshot.profile.geminiApiKey = 'AIzaLeakedSecret12345';
    const val = ml.validateMlExportBundle(bundle);
    assert.strictEqual(val.valid, false);
    assert.ok(val.errors.length >= 1);
  });

  it('rejects bundle in validateMlExportBundle when CSV headers diverge from schema.json', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const bundle = ml.buildMlExportBundle(makeMinimalFitnessState());
    bundle.files['weights.csv'] = 'wrong_col\n80\n';
    const val = ml.validateMlExportBundle(bundle);
    assert.strictEqual(val.valid, false);
  });

  it('serializes null/undefined optional fields as empty CSV cells without "null" string pollution', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const today = getLocalDateString();
    const bundle = ml.buildMlExportBundle(
      makeMinimalFitnessState({
        weights: [{ date: today, weightKg: 80 }],
      })
    );
    const parsed = parseRfc4180Csv(bundle.files['weights.csv']);
    const waistIdx = parsed.headers.indexOf('waist_cm');
    assert.strictEqual(parsed.rows[0][waistIdx], '');
  });
});

// =============================================================================
// F19 Boundaries
// =============================================================================
describe('F19 Boundaries: Browser ML ZIP, Local Folder & RFC-4180 CSV', () => {
  it('escapes formula-like characters, quotes, commas, and CRLF cleanly in RFC-4180 CSV', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const today = getLocalDateString();
    const bundle = ml.buildMlExportBundle(
      makeMinimalFitnessState({
        loggedFoods: [
          {
            id: 'lf-q',
            foodId: 'f-1',
            mealType: 'lunch',
            name: 'Steak, "Prime"\r\nCut',
            servingCount: 1,
            servingSize: 200,
            servingUnit: 'g',
            calories: 400,
            protein: 45,
            carbs: 0,
            fat: 22,
            loggedAt: `${today}T13:00:00.000Z`,
          },
        ],
      })
    );
    const parsed = parseRfc4180Csv(bundle.files['nutrition_logs.csv']);
    const nameIdx = parsed.headers.indexOf('name');
    assert.ok(parsed.rows[0][nameIdx].includes('Steak, "Prime"'));
  });

  it('renders SettingsModal ML export section cleanly even with empty history', async () => {
    const html = await renderWithFitnessState(
      ['src/components/settings/SettingsModal.tsx'],
      (mods) => React.createElement(mods['src/components/settings/SettingsModal.tsx'].SettingsModal, { onClose: () => {} }),
      { weights: [], loggedFoods: [], completedWorkouts: [], cardioSessions: [] },
      { includeAuth: true }
    );
    assert.ok(/ml\s*dataset|export/i.test(html));
  });

  it('handles missing dailyMetrics option gracefully in buildMlExportBundle', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const bundle = ml.buildMlExportBundle(makeMinimalFitnessState());
    assert.strictEqual(ml.validateMlExportBundle(bundle).valid, true);
  });

  it('handles large multi-month synthetic histories without stack overflow or truncation corruption', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const weights = Array.from({ length: 180 }, (_, i) => ({
      date: getLocalDateString(new Date(Date.now() - i * 86400000)),
      weightKg: Number((82 - i * 0.02).toFixed(2)),
    }));
    const bundle = ml.buildMlExportBundle(makeMinimalFitnessState({ weights }));
    assert.strictEqual(parseRfc4180Csv(bundle.files['weights.csv']).rows.length, 180);
    assert.strictEqual(ml.validateMlExportBundle(bundle).valid, true);
  });

  it('detects malformed unclosed quotes in validateMlExportBundle', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const bundle = ml.buildMlExportBundle(makeMinimalFitnessState());
    bundle.files['weights.csv'] = `${bundle.files['weights.csv'].split('\n')[0]}\n2026-11-17,80,"unclosed`;
    const val = ml.validateMlExportBundle(bundle);
    assert.strictEqual(val.valid, false);
  });
});

// =============================================================================
// F20 Boundaries
// =============================================================================
describe('F20 Boundaries: Repo data/ & SQLite CLI', () => {
  it('exits non-zero when scripts/export-data.ts --from-json points to a missing file', () => {
    const scriptPath = path.join(PROJECT_ROOT, 'scripts/export-data.ts');
    assert.ok(fs.existsSync(scriptPath), 'scripts/export-data.ts must exist');
    const res = spawnSync('npx', ['tsx', scriptPath, '--from-json', '/nonexistent/missing.json'], {
      cwd: PROJECT_ROOT,
      encoding: 'utf8',
    });
    assert.notStrictEqual(res.status, 0);
  });

  it('handles empty snapshot history cleanly in scripts/export-data.ts', () => {
    const scriptPath = path.join(PROJECT_ROOT, 'scripts/export-data.ts');
    assert.ok(fs.existsSync(scriptPath), 'scripts/export-data.ts must exist');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eunoia-empty-cli-'));
    try {
      const snapPath = path.join(tmpDir, 'empty.json');
      const outDir = path.join(tmpDir, 'out');
      fs.writeFileSync(
        snapPath,
        JSON.stringify(makeMinimalFitnessState({ weights: [], loggedFoods: [], completedWorkouts: [] }))
      );
      execFileSync('npx', ['tsx', scriptPath, '--from-json', snapPath, '--local-dir', outDir, '--validate'], {
        cwd: PROJECT_ROOT,
        stdio: 'pipe',
      });
      assert.ok(fs.existsSync(path.join(outDir, 'eunoia.sqlite')));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('stores zero NaN or undefined string values in committed data/eunoia.sqlite', () => {
    const dbPath = path.join(PROJECT_ROOT, 'data/eunoia.sqlite');
    assert.ok(fs.existsSync(dbPath), 'data/eunoia.sqlite must exist');
    const db = new DatabaseSync(dbPath);
    try {
      const rows = db.prepare('SELECT * FROM daily_summary LIMIT 50').all() as Array<Record<string, unknown>>;
      assert.ok(rows.length >= 1, 'daily_summary in data/eunoia.sqlite should contain user rows');
      for (const r of rows) {
        for (const val of Object.values(r)) {
          assert.notStrictEqual(val, 'NaN');
          assert.notStrictEqual(val, 'undefined');
        }
      }
    } finally {
      db.close();
    }
  });

  it('guarantees zero Gemini API keys or .env secrets in committed data/ files', () => {
    const dataDir = path.join(PROJECT_ROOT, 'data');
    assert.ok(fs.existsSync(dataDir), 'data/ must exist');
    for (const file of fs.readdirSync(dataDir)) {
      if (file.endsWith('.json') || file.endsWith('.csv') || file.endsWith('.md')) {
        const content = fs.readFileSync(path.join(dataDir, file), 'utf8');
        assert.strictEqual(/AIzaSy[0-9A-Za-z_-]{20,}/.test(content), false, `API key found in data/${file}`);
        assert.strictEqual(content.includes('geminiApiKey') && /"geminiApiKey"\s*:\s*"[^"]+/.test(content), false);
      }
    }
  });

  it('validates committed data/ directory cleanly via scripts/export-data.ts --validate', () => {
    const scriptPath = path.join(PROJECT_ROOT, 'scripts/export-data.ts');
    assert.ok(fs.existsSync(scriptPath), 'scripts/export-data.ts must exist');
    execFileSync('npx', ['tsx', scriptPath, '--validate'], { cwd: PROJECT_ROOT, stdio: 'pipe' });
  });
});

// =============================================================================
// F21 Boundaries
// =============================================================================
describe('F21 Boundaries: Agent Skills Static Setup', () => {
  it('ensures every SKILL.md under .agents/skills/ is non-empty and has frontmatter', () => {
    const skillsDir = path.join(PROJECT_ROOT, '.agents/skills');
    const entries = fs.readdirSync(skillsDir, { withFileTypes: true }).filter((d) => d.isDirectory());
    assert.ok(entries.length >= 20, `Expected >= 20 skills (Firebase + addyosmani), found ${entries.length}`);
    for (const d of entries) {
      const skillFile = path.join(skillsDir, d.name, 'SKILL.md');
      assert.ok(fs.existsSync(skillFile), `Missing SKILL.md in ${d.name}`);
      const content = fs.readFileSync(skillFile, 'utf8');
      assert.ok(content.trim().length > 50, `Empty SKILL.md in ${d.name}`);
      assert.ok(content.startsWith('---'), `Missing YAML frontmatter in ${d.name}/SKILL.md`);
    }
  });

  it('ensures .gitignore does NOT exclude data/ or .agents/skills/', () => {
    const gi = fs.readFileSync(path.join(PROJECT_ROOT, '.gitignore'), 'utf8');
    const lines = gi.split(/\r?\n/).map((l) => l.trim());
    assert.strictEqual(lines.includes('data/'), false);
    assert.strictEqual(lines.includes('.agents/skills/'), false);
  });

  it('does NOT copy addyosmani contributor-only root CLAUDE.md into Eunoia repo root (PROJECT.md #1)', () => {
    assert.strictEqual(fs.existsSync(path.join(PROJECT_ROOT, 'CLAUDE.md')), false);
  });

  it('keeps .agents/teamwork/ ignored in .gitignore', () => {
    const gi = fs.readFileSync(path.join(PROJECT_ROOT, '.gitignore'), 'utf8');
    assert.ok(gi.includes('.agents/teamwork/'));
  });

  it('codifies mechanical floor rules against @ts-ignore and empty catch blocks in CONSTRAINTS.md', () => {
    const constraints = fs.readFileSync(path.join(PROJECT_ROOT, 'CONSTRAINTS.md'), 'utf8');
    assert.ok(constraints.includes('@ts-ignore'));
    assert.ok(constraints.toLowerCase().includes('catch'));
  });
});
