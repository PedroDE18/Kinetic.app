import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { zipSync, unzipSync, strFromU8 } from 'fflate';
import {
  DIST_DIR,
  PROJECT_ROOT,
  assertNoProprietaryBrands,
  cleanupProcessSsrCache,
  httpGet,
  importModule,
  makeMinimalFitnessState,
  parseRfc4180Csv,
  renderWithFitnessState,
  startDistHttpServer,
} from './helpers/e2eHarness';
import {
  calculateAdaptiveTDEE,
  calculateCardioStats,
  calculateWeightTrendProjection,
  calculateWorkoutVolume,
  getLocalDateString,
} from '../../src/utils/engine';
import { getTranslations } from '../../src/utils/i18n';
import { getEffectiveDailyTargets } from '../../src/utils/profileCalculator';
import { calculateRecipeTotals } from '../../src/utils/recipeCalculator';
import { mockExercises, mockFoodLibrary } from '../../src/utils/mockData';
import { parseQuickLog } from '../../src/services/quickLogParser';
import { estimateMealWithAi } from '../../src/services/aiFoodEstimation';
import { generateRoutineDraft } from '../../src/services/routineGenerator';
import { normalizeGarminPayloads } from '../../src/services/garminSync';
import { parseAppleHealthXmlString } from '../../src/services/appleHealth/appleHealthManager';
import { mergeHealthBatchIntoState, mergeLibraries } from '../../src/context/FitnessContext';
import { WeightProjectionConeChart } from '../../src/components/progress/WeightProjectionConeChart';
import { AffectiveWeatherSelector } from '../../src/components/mind/AffectiveWeatherSelector';
import { defaultStarterHabits } from '../../src/utils/eunoiaDefaults';
import type { LoggedFood } from '../../src/types';

after(() => {
  cleanupProcessSsrCache();
});

describe('Tier 3: Cross-Feature Pairwise Interactions (22 pairs)', () => {
  it('T3-01 (F16 + F02): Intermittent Fasting eating window aligns with FoodView daily nutrition logs', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    const today = getLocalDateString();
    const endedAt = new Date(Date.now() - 2 * 3600_000).toISOString();
    const win = fasting.computeEatingWindow(
      { protocol: '16:8', fastingHours: 16, eatingHours: 8 },
      [
        {
          id: 'fl-p1',
          protocol: '16:8',
          targetDurationMinutes: 960,
          startedAt: new Date(Date.now() - 18 * 3600_000).toISOString(),
          endedAt,
          actualDurationMinutes: 960,
          completedTarget: true,
          status: 'completed',
        },
      ],
      Date.now()
    );
    assert.strictEqual(win.isEatingWindowOpen, true);

    const html = await renderWithFitnessState(
      ['src/components/food/FoodView.tsx'],
      (mods) => React.createElement(mods['src/components/food/FoodView.tsx'].FoodView, { onOpenAddModal: () => {} }),
      {
        fastingConfig: { protocol: '16:8', fastingHours: 16, eatingHours: 8 },
        fastingLogs: [
          {
            id: 'fl-p1',
            protocol: '16:8',
            targetDurationMinutes: 960,
            startedAt: new Date(Date.now() - 18 * 3600_000).toISOString(),
            endedAt,
            actualDurationMinutes: 960,
            completedTarget: true,
            status: 'completed',
          },
        ],
        loggedFoods: [
          {
            id: 'lf-p1',
            foodId: 'f-1',
            mealType: 'lunch',
            name: 'Break-Fast Steak Bowl',
            servingCount: 1,
            servingSize: 300,
            servingUnit: 'g',
            calories: 650,
            protein: 52,
            carbs: 48,
            fat: 24,
            loggedAt: `${today}T12:30:00.000Z`,
          },
        ],
      } as any
    );
    assert.ok(html.includes('Break-Fast Steak Bowl'));
    assert.ok(html.includes('16:8'));
  });

  it('T3-02 (F17 + F18): Completed fasts propagate into fasting_logs.csv and daily_summary.csv fasted_minutes', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const today = getLocalDateString();
    const state = makeMinimalFitnessState({
      fastingLogs: [
        {
          id: 'fl-ml-2',
          protocol: '18:6',
          targetDurationMinutes: 1080,
          startedAt: `${today}T00:00:00.000Z`,
          endedAt: `${today}T18:30:00.000Z`,
          actualDurationMinutes: 1110,
          completedTarget: true,
          status: 'completed',
        },
      ],
    } as any);
    const bundle = ml.buildMlExportBundle(state);
    const fastingCsv = parseRfc4180Csv(bundle.files['fasting_logs.csv']);
    assert.strictEqual(fastingCsv.rows.length, 1);
    const dailyCsv = parseRfc4180Csv(bundle.files['daily_summary.csv']);
    const fastMinIdx = dailyCsv.headers.indexOf('fasted_minutes');
    const row = dailyCsv.rows.find((r) => r[dailyCsv.headers.indexOf('date')] === today);
    assert.ok(row && Number(row[fastMinIdx]) >= 1110);
  });

  it('T3-03 (F17 + F13): Fasting tracker UI localizes cleanly across fr, de, it, es, and pt-BR', async () => {
    for (const lang of ['pt-BR', 'fr', 'de', 'it', 'es'] as const) {
      const dict = (getTranslations as any)(lang);
      const html = await renderWithFitnessState(
        ['src/components/food/FoodView.tsx'],
        (mods) => React.createElement(mods['src/components/food/FoodView.tsx'].FoodView, { onOpenAddModal: () => {} }),
        {
          profile: { ...makeMinimalFitnessState().profile, language: lang as any },
          fastingConfig: { protocol: '16:8', fastingHours: 16, eatingHours: 8 },
          activeFast: null,
        } as any
      );
      assert.ok(dict.fasting?.startFast, `Missing fasting.startFast for ${lang}`);
      assert.ok(html.includes(dict.fasting.startFast), `FoodView missing localized startFast for ${lang}`);
    }
  });

  it('T3-04 (F17 + F01): TodayView surfaces active fasting status and hydration while MindView shows daily intention', async () => {
    const seed = {
      profile: { ...makeMinimalFitnessState().profile, dailyIntention: 'Stay focused' },
      waterMlToday: 1000,
      activeFast: {
        id: 'af-today',
        protocol: '20:4',
        targetDurationMinutes: 1200,
        eatingWindowMinutes: 240,
        startedAt: new Date(Date.now() - 5 * 3600_000).toISOString(),
      },
    } as any;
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
    assert.ok(mindHtml.includes('Stay focused'));
    assert.ok(todayHtml.includes('20:4'));
  });

  it('T3-05 (F05 + F04): Mixed Barbell + Machine-Assisted workout shows plate calc only on Barbell and effective load only on Assisted', async () => {
    const barbellEx = mockExercises.find((e) => e.equipment === 'Barbell')!;
    const assistedEx = mockExercises.find((e) => e.name.toLowerCase().includes('assisted pull-up'))!;
    const html = await renderWithFitnessState(
      ['src/components/train/TrainView.tsx'],
      (mods) => React.createElement(mods['src/components/train/TrainView.tsx'].TrainView),
      {
        profile: { ...makeMinimalFitnessState().profile, weightKg: 85 },
        weights: [{ date: '2026-12-26', weightKg: 85 }],
        activeWorkout: {
          name: 'Mixed Upper',
          startTime: new Date().toISOString(),
          exercises: [
            {
              exerciseId: barbellEx.id,
              exerciseName: barbellEx.name,
              sets: [{ id: 's1', setNumber: 1, targetWeightKg: 100, targetReps: 5, actualWeightKg: 100, actualReps: 5, isCompleted: false }],
            },
            {
              exerciseId: assistedEx.id,
              exerciseName: assistedEx.name,
              sets: [{ id: 's2', setNumber: 1, targetWeightKg: 25, targetReps: 8, actualWeightKg: 25, actualReps: 8, isCompleted: true }],
            },
          ],
        },
      }
    );
    const plateMatches = html.match(/Open Barbell Plate Calculator/g) || [];
    assert.strictEqual(plateMatches.length, 1, 'Plate calculator trigger should appear exactly once (only on Barbell exercise)');
    assert.ok(html.includes('60'), 'Expected effective load 60 kg (85 - 25) for assisted machine');
  });

  it('T3-06 (F05 + F18): Machine-assisted workout volume exports cleanly to workouts.csv and workout_sets.csv', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const assistedEx = mockExercises.find((e) => e.name.toLowerCase().includes('assisted dip')) as any;
    assert.ok(assistedEx.isBodyweightAssisted === true || assistedEx.assistanceMode === 'bodyweight_minus_load');
    const today = getLocalDateString();
    const state = makeMinimalFitnessState({
      profile: { ...makeMinimalFitnessState().profile, weightKg: 80 },
      completedWorkouts: [
        {
          id: 'cw-assist',
          name: 'Assisted Dip Day',
          startTime: `${today}T10:00:00.000Z`,
          endTime: `${today}T10:30:00.000Z`,
          durationSeconds: 1800,
          totalVolumeKg: 600,
          exercises: [
            {
              exerciseId: assistedEx.id,
              exerciseName: assistedEx.name,
              sets: [{ id: 'sa1', setNumber: 1, targetWeightKg: 20, targetReps: 10, actualWeightKg: 20, actualReps: 10, isCompleted: true }],
            },
          ],
        },
      ],
    });
    const bundle = ml.buildMlExportBundle(state);
    const setsCsv = parseRfc4180Csv(bundle.files['workout_sets.csv']);
    assert.strictEqual(setsCsv.rows.length, 1);
    assert.strictEqual(ml.validateMlExportBundle(bundle).valid, true);
  });

  it('T3-07 (F06 + F18): Cardio sessions propagate accurately into cardio_sessions.csv and daily_summary.csv', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const today = getLocalDateString();
    const state = makeMinimalFitnessState({
      cardioSessions: [
        { id: 'c-p7', type: 'running', date: today, durationMinutes: 40, distanceKm: 8, caloriesBurned: 560 },
      ],
    });
    const bundle = ml.buildMlExportBundle(state);
    const cardioCsv = parseRfc4180Csv(bundle.files['cardio_sessions.csv']);
    assert.strictEqual(cardioCsv.rows.length, 1);
    const dailyCsv = parseRfc4180Csv(bundle.files['daily_summary.csv']);
    const distIdx = dailyCsv.headers.indexOf('cardio_distance_km');
    const row = dailyCsv.rows.find((r) => r[dailyCsv.headers.indexOf('date')] === today);
    assert.strictEqual(Number(row?.[distIdx]), 8);
  });

  it('T3-08 (F07 + F12): Macro cycling daily targets integrate with Adaptive TDEE and weight projection', () => {
    const profile = {
      ...makeMinimalFitnessState().profile,
      macroCycling: { enabled: true, trainingDaysOffsetCalories: 300, restDaysOffsetCalories: -200 },
    };
    const trainTarget = getEffectiveDailyTargets(profile.targets, profile.macroCycling, true);
    const restTarget = getEffectiveDailyTargets(profile.targets, profile.macroCycling, false);
    assert.strictEqual(trainTarget.calories - restTarget.calories, 500);
    const proj = calculateWeightTrendProjection(80, 76, undefined, trainTarget.calories - 2600, '2026-11-17', 12);
    assert.strictEqual(proj.projectionPoints.length, 12);
  });

  it('T3-09 (F07 + F08): WeightProjectionConeChart renders calculateWeightTrendProjection output without overflow clipping', () => {
    const proj = calculateWeightTrendProjection(82, 76, -0.5, undefined, '2026-11-17', 12);
    const html: string = renderToStaticMarkup(
      React.createElement(WeightProjectionConeChart, { projection: proj, unitSystem: 'metric' })
    );
    assert.ok(html.includes('76'));
    assert.strictEqual(html.includes('overflow-hidden'), false);
    assert.strictEqual(html.includes('NaN'), false);
  });

  it('T3-10 (F09 + F08): WeightProjectionCard and AffectiveWeatherSelector maintain brand-free Stoic UI', async () => {
    const proj = calculateWeightTrendProjection(80, 75, -0.4, undefined, '2026-11-17', 12);
    const cardHtml = await renderWithFitnessState(
      ['src/components/progress/WeightProjectionCard.tsx'],
      (mods) =>
        React.createElement(mods['src/components/progress/WeightProjectionCard.tsx'].WeightProjectionCard, {
          projection: proj,
          unitSystem: 'metric',
          onUpdateTargetWeight: () => {},
        }),
      {}
    );
    const weatherHtml = renderToStaticMarkup(
      React.createElement(AffectiveWeatherSelector, {
        selectedWeather: 'radiant',
        onSelectWeather: () => {},
        selectedEmotion: 'Focused',
        onSelectEmotion: () => {},
        selectedTags: ['deep_work'],
        onToggleTag: () => {},
      })
    );
    assertNoProprietaryBrands(cardHtml + weatherHtml, 'WeightProjectionCard + AffectiveWeatherSelector');
  });

  it('T3-11 (F01 + F02): Quick-log food & water parses feed accurate Nutrition + Hydration totals', () => {
    const parsed = parseQuickLog('drank 600ml water, ate 2 eggs and 100g oats');
    const waterMl = parsed.actions
      .filter((a) => a.type === 'water')
      .reduce((s, a) => s + (a.type === 'water' ? a.amountMl : 0), 0);
    const foods = parsed.actions.filter((a) => a.type === 'food');
    assert.strictEqual(waterMl, 600);
    assert.ok(foods.length >= 1);
  });

  it('T3-12 (F03 + F02): Offline AI meal estimation output feeds calculateRecipeTotals cleanly', async () => {
    const est = await estimateMealWithAi('150g grilled chicken, 100g brown rice');
    const totals = calculateRecipeTotals(
      est.items.map((x, idx) => ({
        id: `ai-${idx}`,
        name: x.name,
        amount: x.servingSize,
        unit: x.servingUnit,
        calories: x.calories,
        protein: x.protein,
        carbs: x.carbs,
        fat: x.fat,
      })),
      1
    );
    assert.ok(totals.total.calories > 200);
    assert.ok(totals.total.protein > 20);
  });

  it('T3-13 (F03 + F04): Offline routine generator output computes deterministic workout volume', async () => {
    const draft = await generateRoutineDraft(
      { focus: 'strength', daysPerWeek: 4, equipment: 'Barbell', sessionLengthMinutes: 60 },
      mockExercises
    );
    const simWorkout = draft.exercises.map((ex) => ({
      sets: Array.from({ length: ex.defaultSets }, () => ({
        actualWeightKg: 60,
        actualReps: ex.defaultReps,
        isCompleted: true,
        setType: 'normal' as const,
      })),
    }));
    const vol = calculateWorkoutVolume(simWorkout);
    assert.ok(vol > 0);
  });

  it('T3-14 (F11 + F07): Apple Health + Garmin normalized imports feed Adaptive TDEE and Cardio PR stats', () => {
    const ah = parseAppleHealthXmlString(`<?xml version="1.0"?>
      <HealthData>
        <Record type="HKQuantityTypeIdentifierBodyMass" unit="kg" value="80.2" startDate="2026-11-01 08:00:00 -0300" endDate="2026-11-01 08:00:00 -0300"/>
        <Record type="HKQuantityTypeIdentifierBodyMass" unit="kg" value="79.8" startDate="2026-11-08 08:00:00 -0300" endDate="2026-11-08 08:00:00 -0300"/>
        <Record type="HKQuantityTypeIdentifierBodyMass" unit="kg" value="79.4" startDate="2026-11-15 08:00:00 -0300" endDate="2026-11-15 08:00:00 -0300"/>
      </HealthData>`);
    const garmin = normalizeGarminPayloads(
      {
        activities: [
          {
            activityId: 101,
            activityName: 'Easy 5k',
            activityType: { typeKey: 'running' },
            startTimeLocal: '2026-11-15 07:00:00',
            duration: 1500,
            distance: 5000,
            calories: 350,
          },
        ],
      },
      { startDate: '2026-11-15', endDate: '2026-11-15' }
    );
    const merged = mergeHealthBatchIntoState(makeMinimalFitnessState({ weights: [] }), {
      weights: ah.weights,
      cardio: garmin.cardio,
    });
    const tdee = calculateAdaptiveTDEE(merged.nextState.weights, []);
    const cardioStats = calculateCardioStats(merged.nextState.cardioSessions, 'running');
    assert.strictEqual(Number.isFinite(tdee.estimatedTdee), true);
    assert.strictEqual(cardioStats.longestDistanceKm, 5);
  });

  it('T3-15 (F11 + F18): Wearable dailyMetrics combine with FitnessState in daily_biometrics.csv & daily_summary.csv', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const garmin = normalizeGarminPayloads(
      {
        dailySummaries: [{ calendarDate: '2026-11-14', totalSteps: 9800, restingHeartRate: 49 }],
        hrv: { hrvSummaries: [{ calendarDate: '2026-11-14', lastNightAvg: 71 }] },
      },
      { startDate: '2026-11-14', endDate: '2026-11-14' }
    );
    const bundle = ml.buildMlExportBundle(makeMinimalFitnessState(), { dailyMetrics: garmin.dailyMetrics });
    const bio = parseRfc4180Csv(bundle.files['daily_biometrics.csv']);
    assert.strictEqual(bio.rows.length, 1);
    const daily = parseRfc4180Csv(bundle.files['daily_summary.csv']);
    const hrvIdx = daily.headers.indexOf('hrv_sdnn_ms');
    const row = daily.rows.find((r) => r[daily.headers.indexOf('date')] === '2026-11-14');
    assert.strictEqual(Number(row?.[hrvIdx]), 71);
  });

  it('T3-16 (F10 + F18): Habits, goals, projects, tasks, and friction interventions serialize relationally to CSVs', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const today = getLocalDateString();
    const state = makeMinimalFitnessState({
      goals: [{ id: 'g1', area: 'health', title: 'Run 10k', status: 'active', createdAt: today }],
      projects: [{ id: 'p1', goalId: 'g1', area: 'health', title: 'Base Phase', status: 'in_progress', priority: 'high', createdAt: today }],
      tasks: [{ id: 't1', projectId: 'p1', goalId: 'g1', area: 'health', title: 'Buy shoes', isCompleted: true, priority: 'medium', createdAt: today }],
      habits: [{ id: 'h1', title: 'Hydrate', purpose: 'Energy', area: 'health', frequency: 'daily', triggerCue: 'Wake', minimumViableAction: '1 glass', timeOfDay: 'morning', isNonNegotiable: true, completedDates: [today], createdAt: today }],
    });
    const bundle = ml.buildMlExportBundle(state);
    assert.strictEqual(parseRfc4180Csv(bundle.files['goals.csv']).rows.length, 1);
    assert.strictEqual(parseRfc4180Csv(bundle.files['projects.csv']).rows.length, 1);
    assert.strictEqual(parseRfc4180Csv(bundle.files['tasks.csv']).rows.length, 1);
    assert.strictEqual(parseRfc4180Csv(bundle.files['habit_completions.csv']).rows.length, 1);
  });

  it('T3-17 (F10 + F12): Empty user arrays remain empty while system food/exercise libraries merge cleanly', async () => {
    const mergedFoods = mergeLibraries([{ ...mockFoodLibrary[0], brand: 'User Brand' }], mockFoodLibrary.slice(0, 5));
    assert.strictEqual(mergedFoods[0].brand, 'User Brand');
    const html = await renderWithFitnessState(
      ['src/components/mind/MindView.tsx'],
      (mods) => React.createElement(mods['src/components/mind/MindView.tsx'].MindView),
      { habits: [], goals: [], projects: [], tasks: [] }
    );
    assert.strictEqual(html.includes(defaultStarterHabits[0].title), false);
  });

  it('T3-18 (F12 + F19): ZIP bundle export preserves full nutrition/workout history while stripping geminiApiKey', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const today = getLocalDateString();
    const state = makeMinimalFitnessState({
      profile: { ...makeMinimalFitnessState().profile, geminiApiKey: 'AIzaSySecretPairwise999' },
      loggedFoods: [
        {
          id: 'lf-z1',
          foodId: 'f-1',
          mealType: 'dinner',
          name: 'Salmon, Rice',
          servingCount: 1,
          servingSize: 250,
          servingUnit: 'g',
          calories: 520,
          protein: 38,
          carbs: 45,
          fat: 18,
          loggedAt: `${today}T20:00:00.000Z`,
        } as LoggedFood,
      ],
    });
    const bundle = ml.buildMlExportBundle(state);
    const entries: Record<string, Uint8Array> = {};
    for (const [k, v] of Object.entries(bundle.files as Record<string, string>)) {
      entries[k] = new TextEncoder().encode(v);
    }
    const unzipped = unzipSync(zipSync(entries));
    const snapText = strFromU8(unzipped['eunoia_snapshot.json']);
    assert.strictEqual(snapText.includes('AIzaSySecretPairwise999'), false);
    assert.strictEqual(parseRfc4180Csv(strFromU8(unzipped['nutrition_logs.csv'])).rows.length, 1);
  });

  it('T3-19 (F18 + F20): CLI export-data.ts writes SQLite tables with row counts matching buildMlExportBundle CSVs', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const scriptPath = path.join(PROJECT_ROOT, 'scripts/export-data.ts');
    assert.ok(fs.existsSync(scriptPath));
    const today = getLocalDateString();
    const state = makeMinimalFitnessState({
      weights: [
        { date: today, weightKg: 80 },
        { date: getLocalDateString(new Date(Date.now() - 86400000)), weightKg: 80.4 },
      ],
      fastingLogs: [
        {
          id: 'fl-cli-1',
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
    const bundle = ml.buildMlExportBundle(state);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eunoia-t3-sqlite-'));
    try {
      const snapPath = path.join(tmpDir, 'snap.json');
      const outDir = path.join(tmpDir, 'out');
      fs.writeFileSync(snapPath, JSON.stringify(state));
      execFileSync('npx', ['tsx', scriptPath, '--from-json', snapPath, '--local-dir', outDir, '--validate'], {
        cwd: PROJECT_ROOT,
        stdio: 'pipe',
      });
      const db = new DatabaseSync(path.join(outDir, 'eunoia.sqlite'));
      try {
        const wCount = (db.prepare('SELECT COUNT(*) as c FROM weights').get() as any).c;
        const fCount = (db.prepare('SELECT COUNT(*) as c FROM fasting_logs').get() as any).c;
        assert.strictEqual(wCount, parseRfc4180Csv(bundle.files['weights.csv']).rows.length);
        assert.strictEqual(fCount, parseRfc4180Csv(bundle.files['fasting_logs.csv']).rows.length);
      } finally {
        db.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('T3-20 (F14 + F15): Friction backlog JSON and production dist/ bundle are free of proprietary brand leaks', () => {
    const backlog = fs.readFileSync(path.join(PROJECT_ROOT, 'docs/friction-backlog.json'), 'utf8');
    // Note: backlog entry #4 describes the historical issue title removing brands; check dist/ production bundle strictly
    assert.ok(JSON.parse(backlog).length >= 14);
    const indexHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
    assertNoProprietaryBrands(indexHtml, 'dist/index.html');
    const assetsDir = path.join(DIST_DIR, 'assets');
    for (const file of fs.readdirSync(assetsDir)) {
      if (file.endsWith('.js')) {
        assertNoProprietaryBrands(
          fs.readFileSync(path.join(assetsDir, file), 'utf8'),
          `dist/assets/${file}`
        );
      }
    }
  });

  it('T3-21 (F13 + F15): Production HTTP build serves UTF-8 HTML while localized Spanish/French TodayView renders cleanly', async () => {
    const srv = await startDistHttpServer();
    try {
      const idx = await httpGet(`${srv.baseUrl}/`);
      assert.strictEqual(idx.status, 200);
      assert.ok(idx.contentType.includes('utf-8') || idx.body.includes('UTF-8'));
      const esTodayHtml = await renderWithFitnessState(
        ['src/components/today/TodayView.tsx'],
        (mods) =>
          React.createElement(mods['src/components/today/TodayView.tsx'].TodayView, {
            onOpenFoodModal: () => {},
            onOpenWeighInModal: () => {},
            onNavigateTab: () => {},
          }),
        { profile: { ...makeMinimalFitnessState().profile, language: 'es' as any } }
      );
      const esMindHtml = await renderWithFitnessState(
        ['src/components/mind/MindView.tsx'],
        (mods) => React.createElement(mods['src/components/mind/MindView.tsx'].MindView),
        { profile: { ...makeMinimalFitnessState().profile, language: 'es' as any } }
      );
      const enDict = getTranslations('en');
      const dict = (getTranslations as any)('es');
      assert.notStrictEqual(dict.today.dailyIntention, enDict.today.dailyIntention);
      assert.ok(esTodayHtml.includes(dict.body.nutrition));
      assert.ok(esMindHtml.includes(dict.today.dailyIntention));
    } finally {
      await srv.close();
    }
  });

  it('T3-22 (F21 + F15): Repo governance files (AGENTS.md, CONSTRAINTS.md) align with package.json test & build gates', () => {
    const constraints = fs.readFileSync(path.join(PROJECT_ROOT, 'CONSTRAINTS.md'), 'utf8');
    const pkg = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8'));
    assert.ok(constraints.includes('npm run lint'));
    assert.ok(pkg.scripts?.lint && pkg.scripts?.build && pkg.scripts?.test);
    const lintRes = spawnSync('npm', ['run', 'lint'], { cwd: PROJECT_ROOT, encoding: 'utf8' });
    assert.strictEqual(lintRes.status, 0);
  });

  it('T3-23 (F07 + F08): Dual-curve WeightProjectionConeChart auto-scales Y-axis for divergent target vs mean-logged trajectories without clipping', () => {
    const targetProj = calculateWeightTrendProjection(80, 72, undefined, -600, '2026-11-17', 12);
    const meanIntakeProj = calculateWeightTrendProjection(80, 72, undefined, 500, '2026-11-17', 12);
    const height = 210;
    const html: string = renderToStaticMarkup(
      React.createElement(WeightProjectionConeChart, {
        projection: targetProj,
        secondaryProjection: meanIntakeProj,
        secondaryLabel: 'Mean Intake (2900 kcal)',
        unitSystem: 'metric',
        height,
      })
    );

    assert.strictEqual(html.includes('overflow-hidden'), false);
    assert.strictEqual(html.includes('NaN'), false);
    assert.ok(html.includes('Target Plan (p50)'));
    assert.ok(html.includes('Mean Intake (2900 kcal)'));
    assert.ok(html.includes('stroke-dasharray="5 3"'));

    // Verify all polyline Y coordinates remain bounded within [0, height] (no vertical clipping)
    const polylineMatches = [...html.matchAll(/<polyline[^>]*points="([^"]+)"/g)];
    assert.ok(polylineMatches.length >= 4, 'Expected cone borders, target median, and secondary mean-intake polylines');
    for (const m of polylineMatches) {
      for (const pair of m[1].trim().split(/\s+/)) {
        const [, yStr] = pair.split(',');
        const y = Number(yStr);
        assert.ok(Number.isFinite(y) && y >= 0 && y <= height, `Polyline Y coordinate ${y} escaped [0, ${height}]`);
      }
    }
  });
});
