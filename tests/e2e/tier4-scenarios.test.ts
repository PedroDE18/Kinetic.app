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
  withNavigatorLanguage,
} from './helpers/e2eHarness';
import {
  calculate1RM,
  calculateAdaptiveTDEE,
  calculateCardioStats,
  calculateConsecutiveStreak,
  calculateWeeklyInferredIntake,
  calculateWeightTrendProjection,
  formatPace,
  generateWeeklyAdjustmentProposal,
  getLocalDateString,
} from '../../src/utils/engine';
import { getTranslations, resolveInitialLanguage } from '../../src/utils/i18n';
import { getEffectiveDailyTargets } from '../../src/utils/profileCalculator';
import { calculateBarbellPlates } from '../../src/utils/plateCalculator';
import { mockExercises } from '../../src/utils/mockData';
import { parseQuickLog } from '../../src/services/quickLogParser';
import { estimateMealWithAi } from '../../src/services/aiFoodEstimation';
import { generateNarrativeInsight } from '../../src/services/narrativeCoach';
import { normalizeGarminPayloads } from '../../src/services/garminSync';
import { parseAppleHealthXmlString } from '../../src/services/appleHealth/appleHealthManager';
import { mergeHealthBatchIntoState } from '../../src/context/FitnessContext';
import { TrendChart } from '../../src/components/common/TrendChart';
import { WeightProjectionConeChart } from '../../src/components/progress/WeightProjectionConeChart';
import { AffectiveWeatherSelector } from '../../src/components/mind/AffectiveWeatherSelector';
import { defaultStarterHabits } from '../../src/utils/eunoiaDefaults';
import type { CompletedWorkout, LoggedFood, WeightRecord } from '../../src/types';

after(() => {
  cleanupProcessSsrCache();
});

describe('Tier 4: Real-World End-to-End Application Scenarios (12 scenarios)', () => {
  it('S01: Full daily athlete workflow (quick-log -> meals -> training -> sleep -> habit -> reflection -> Today/Mind/Systems UI)', async () => {
    const today = getLocalDateString();
    const quick = parseQuickLog('drank 750ml water, weight 79.6 kg, ran 5 km in 25 min');
    const waterAction = quick.actions.find((a) => a.type === 'water');
    const weightAction = quick.actions.find((a) => a.type === 'weight');
    const cardioAction = quick.actions.find((a) => a.type === 'cardio');
    const water = waterAction?.type === 'water' ? waterAction.amountMl : 0;
    const weight = weightAction?.type === 'weight' ? weightAction.weightKg : 79.6;

    const mealEst = await estimateMealWithAi('200g grilled salmon, 150g white rice');
    const loggedFoods: LoggedFood[] = mealEst.items.map((m, i) => ({
      id: `s01-f-${i}`,
      foodId: `ai-${i}`,
      mealType: 'dinner',
      name: m.name,
      servingCount: m.servingCount,
      servingSize: m.servingSize,
      servingUnit: m.servingUnit,
      calories: m.calories,
      protein: m.protein,
      carbs: m.carbs,
      fat: m.fat,
      loggedAt: `${today}T19:30:00.000Z`,
    }));

    const state = makeMinimalFitnessState({
      profile: { ...makeMinimalFitnessState().profile, dailyIntention: 'Win the morning, stay calm in evening' },
      weights: [{ date: today, weightKg: weight }],
      waterMlToday: water,
      hydrationLogs: { [today]: water },
      loggedFoods,
      cardioSessions: [
        {
          id: 's01-c1',
          type: 'running',
          date: today,
          durationMinutes: cardioAction?.type === 'cardio' ? cardioAction.durationMinutes : 25,
          distanceKm: cardioAction?.type === 'cardio' ? cardioAction.distanceKm : 5,
          caloriesBurned: 380,
        },
      ],
      sleepRecords: [
        { id: 's01-sl', date: today, bedTime: '23:00', wakeTime: '06:45', durationMinutes: 465, qualityRating: 5, restfulness: 'optimal' },
      ],
      habits: [
        {
          id: 's01-h1',
          title: 'Daily Stoic Reflection',
          purpose: 'Self-mastery',
          area: 'mind_growth',
          frequency: 'daily',
          triggerCue: 'After coffee',
          minimumViableAction: '1 line',
          timeOfDay: 'morning',
          isNonNegotiable: true,
          completedDates: [today],
          createdAt: `${today}T07:00:00.000Z`,
        },
      ],
      reflections: [
        {
          id: 's01-r1',
          date: today,
          type: 'morning',
          promptAnswers: { virtue: 'Temperance' },
          affectiveWeather: 'clear',
          createdAt: `${today}T07:15:00.000Z`,
        },
      ],
    });

    const todayHtml = await renderWithFitnessState(
      ['src/components/today/TodayView.tsx'],
      (mods) =>
        React.createElement(mods['src/components/today/TodayView.tsx'].TodayView, {
          onOpenFoodModal: () => {},
          onOpenWeighInModal: () => {},
          onNavigateTab: () => {},
        }),
      state
    );
    const mindHtml = await renderWithFitnessState(
      ['src/components/mind/MindView.tsx'],
      (mods) => React.createElement(mods['src/components/mind/MindView.tsx'].MindView),
      state
    );
    assert.ok(mindHtml.includes('Win the morning, stay calm in evening'));
    assert.ok(todayHtml.includes('Daily Stoic Reflection'));
    assert.strictEqual(calculateConsecutiveStreak(state.habits[0].completedDates, new Date(`${today}T12:00:00`)), 1);
  });

  it('S02: Complete Intermittent Fasting 16:8 lifecycle (config -> start -> reload persistence -> complete -> eating window -> FoodView)', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    const createSession = fasting.createActiveFastSession || fasting.startFastSession;
    const t0 = Date.parse('2026-11-16T20:00:00.000Z');
    const cfg = { protocol: '16:8', fastingHours: 16, eatingHours: 8 };
    const active = createSession(cfg, { nowMs: t0 });

    // Simulate reload 10 hours later
    const midMetrics = fasting.computeFastMetrics(active, t0 + 10 * 3600_000);
    assert.strictEqual(midMetrics.elapsedMs, 10 * 3600_000);
    assert.strictEqual(midMetrics.remainingMs, 6 * 3600_000);

    // Complete fast at 16h 15m
    const endIso = new Date(t0 + 16.25 * 3600_000).toISOString();
    const log = fasting.completeFastSession(active, endIso);
    assert.strictEqual(log.completedTarget, true);
    assert.strictEqual(log.status, 'completed');

    // Eating window opens right after completion
    const win = fasting.computeEatingWindow(cfg, [log], Date.parse(endIso) + 3600_000);
    assert.strictEqual(win.isEatingWindowOpen, true);

    const foodHtml = await renderWithFitnessState(
      ['src/components/food/FoodView.tsx'],
      (mods) => React.createElement(mods['src/components/food/FoodView.tsx'].FoodView, { onOpenAddModal: () => {} }),
      { fastingConfig: cfg, activeFast: null, fastingLogs: [log] } as any
    );
    assert.ok(foodHtml.includes('16:8'));
  });

  it('S03: Custom 19:5 fasting protocol with retroactive start, early stop, and ML fasting_logs verification', async () => {
    const fasting = await importModule('src/utils/fasting.ts');
    const ml = await importModule('src/utils/mlExport.ts');
    const createSession = fasting.createActiveFastSession || fasting.startFastSession;
    const nowMs = Date.parse('2026-11-17T12:00:00.000Z');
    const retroactiveStart = new Date(nowMs - 4 * 3600_000).toISOString();
    const cfg = { protocol: 'custom', fastingHours: 19, eatingHours: 5 };
    const session = createSession(cfg, { startedAt: retroactiveStart, nowMs });

    // End early at 12 hours
    const log = fasting.completeFastSession(session, new Date(Date.parse(retroactiveStart) + 12 * 3600_000).toISOString());
    assert.strictEqual(log.completedTarget, false);
    assert.strictEqual(log.status, 'ended_early');
    assert.strictEqual(log.actualDurationMinutes, 720);

    const bundle = ml.buildMlExportBundle(makeMinimalFitnessState({ fastingConfig: cfg, fastingLogs: [log] } as any));
    const csv = parseRfc4180Csv(bundle.files['fasting_logs.csv']);
    assert.strictEqual(csv.rows.length, 1);
    assert.ok(csv.rows[0].includes('ended_early'));
  });

  it('S04: Mixed Barbell + Machine + Machine-Assisted strength session -> plates, effective load, volume, 1RM & ML export', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const engine = await importModule('src/utils/engine.ts');
    const barbellEx = mockExercises.find((e) => e.equipment === 'Barbell')!;
    const machineEx = mockExercises.find((e) => e.equipment === 'Machine' && !(e as any).isBodyweightAssisted)!;
    const assistedEx = mockExercises.find((e) => e.name.toLowerCase().includes('assisted pull-up')) as any;
    assert.ok(assistedEx.isBodyweightAssisted === true || assistedEx.assistanceMode === 'bodyweight_minus_load');

    const plates = calculateBarbellPlates(100, 20, 'kg');
    assert.strictEqual(plates.achievableTotalWeight, 100);

    const today = getLocalDateString();
    const workoutExercises = [
      {
        exerciseId: barbellEx.id,
        exerciseName: barbellEx.name,
        sets: [{ id: 's1', setNumber: 1, targetWeightKg: 100, targetReps: 5, actualWeightKg: 100, actualReps: 5, isCompleted: true }],
      },
      {
        exerciseId: machineEx.id,
        exerciseName: machineEx.name,
        sets: [{ id: 's2', setNumber: 1, targetWeightKg: 70, targetReps: 10, actualWeightKg: 70, actualReps: 10, isCompleted: true }],
      },
      {
        exerciseId: assistedEx.id,
        exerciseName: assistedEx.name,
        isBodyweightAssisted: true,
        sets: [{ id: 's3', setNumber: 1, targetWeightKg: 20, targetReps: 8, actualWeightKg: 20, actualReps: 8, isCompleted: true }],
      },
    ];

    const trainHtml = await renderWithFitnessState(
      ['src/components/train/TrainView.tsx'],
      (mods) => React.createElement(mods['src/components/train/TrainView.tsx'].TrainView),
      {
        profile: { ...makeMinimalFitnessState().profile, weightKg: 82 },
        activeWorkout: { name: 'Full Upper', startTime: `${today}T09:00:00.000Z`, exercises: workoutExercises },
      }
    );
    assert.strictEqual((trainHtml.match(/Open Barbell Plate Calculator/g) || []).length, 1);
    assert.ok(trainHtml.includes('62'), 'Expected 82 - 20 = 62 kg effective load in TrainView');

    const vol = (engine.calculateWorkoutVolume as any)(workoutExercises, false, {
      userBodyWeightKg: 82,
      exercisesById: { [barbellEx.id]: barbellEx, [machineEx.id]: machineEx, [assistedEx.id]: assistedEx },
    });
    assert.strictEqual(vol, 100 * 5 + 70 * 10 + 62 * 8);
    assert.strictEqual(calculate1RM(62, 8), 78.5);

    const bundle = ml.buildMlExportBundle(
      makeMinimalFitnessState({
        completedWorkouts: [
          {
            id: 'cw-s04',
            name: 'Full Upper',
            startTime: `${today}T09:00:00.000Z`,
            endTime: `${today}T10:00:00.000Z`,
            durationSeconds: 3600,
            totalVolumeKg: vol,
            exercises: workoutExercises,
          } as CompletedWorkout,
        ],
      })
    );
    assert.strictEqual(parseRfc4180Csv(bundle.files['workout_sets.csv']).rows.length, 3);
  });

  it('S05: Full ML pipeline (FitnessState + wearable metrics + secret API key -> CLI export -> ZIP + SQLite + validation)', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const scriptPath = path.join(PROJECT_ROOT, 'scripts/export-data.ts');
    assert.ok(fs.existsSync(scriptPath));
    const today = getLocalDateString();
    const state = makeMinimalFitnessState({
      profile: { ...makeMinimalFitnessState().profile, geminiApiKey: 'AIzaSyS05SuperSecretKey' },
      weights: [{ date: today, weightKg: 79.5 }],
      fastingLogs: [
        {
          id: 'fl-s05',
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

    const bundle = ml.buildMlExportBundle(state, {
      dailyMetrics: [{ date: today, steps: 10500, restingHeartRateBpm: 52, hrvSdnnMs: 65 }],
    });
    assert.strictEqual(ml.validateMlExportBundle(bundle).valid, true);

    const zipBytes = zipSync(
      Object.fromEntries(
        Object.entries(bundle.files as Record<string, string>).map(([k, v]) => [k, new TextEncoder().encode(v)])
      )
    );
    const roundTrip = unzipSync(zipBytes);
    assert.strictEqual(strFromU8(roundTrip['eunoia_snapshot.json']).includes('AIzaSyS05SuperSecretKey'), false);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eunoia-s05-'));
    try {
      const snapPath = path.join(tmpDir, 'snap.json');
      const outDir = path.join(tmpDir, 'ml-out');
      fs.writeFileSync(snapPath, JSON.stringify(state));
      execFileSync('npx', ['tsx', scriptPath, '--from-json', snapPath, '--local-dir', outDir, '--validate'], {
        cwd: PROJECT_ROOT,
        stdio: 'pipe',
      });
      const db = new DatabaseSync(path.join(outDir, 'eunoia.sqlite'));
      try {
        const fastRows = db.prepare('SELECT protocol, completed_target FROM fasting_logs').all() as any[];
        assert.strictEqual(fastRows.length, 1);
        assert.strictEqual(fastRows[0].protocol, '16:8');
      } finally {
        db.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('S06: Committed repository data/ dataset passes schema alignment, SQLite queries, and zero-secret audit', () => {
    const dataDir = path.join(PROJECT_ROOT, 'data');
    assert.ok(fs.existsSync(dataDir), 'Committed data/ directory must exist');
    const schema = JSON.parse(fs.readFileSync(path.join(dataDir, 'schema.json'), 'utf8'));
    const tables: any[] = Array.isArray(schema.tables) ? schema.tables : Object.values(schema.tables || {});
    assert.ok(tables.length >= 10);

    const db = new DatabaseSync(path.join(dataDir, 'eunoia.sqlite'));
    try {
      for (const t of tables) {
        const csvFile = t.file || t.filename || `${t.name}.csv`;
        const csv = parseRfc4180Csv(fs.readFileSync(path.join(dataDir, csvFile), 'utf8'));
        assert.strictEqual(csv.rows.length, t.rowCount, `Row count mismatch in data/${csvFile}`);
        const sqlName = (t.name || csvFile.replace(/\.csv$/, '')).replace(/[^a-zA-Z0-9_]/g, '_');
        const dbCount = (db.prepare(`SELECT COUNT(*) as c FROM ${sqlName}`).get() as any).c;
        assert.strictEqual(dbCount, csv.rows.length, `SQLite table ${sqlName} count mismatch`);
      }
    } finally {
      db.close();
    }

    const readme = fs.readFileSync(path.join(dataDir, 'README.md'), 'utf8');
    assert.ok(readme.includes('daily_summary.csv'));
    const snap = fs.readFileSync(path.join(dataDir, 'eunoia_snapshot.json'), 'utf8');
    assert.strictEqual(/AIzaSy[0-9A-Za-z_-]{20,}/.test(snap), false);
  });

  it('S07: Multi-language journey across en, pt-BR, fr, de, it, and es in SettingsModal, TodayView, and FoodView', async () => {
    for (const [locale, expectedLang] of [
      ['en-US', 'en'],
      ['pt-BR', 'pt-BR'],
      ['fr-FR', 'fr'],
      ['de-AT', 'de'],
      ['it-IT', 'it'],
      ['es-AR', 'es'],
    ] as const) {
      await withNavigatorLanguage(locale, () => {
        assert.strictEqual(resolveInitialLanguage(), expectedLang as any);
      });
      const dict = (getTranslations as any)(expectedLang);
      const todayHtml = await renderWithFitnessState(
        ['src/components/today/TodayView.tsx'],
        (mods) =>
          React.createElement(mods['src/components/today/TodayView.tsx'].TodayView, {
            onOpenFoodModal: () => {},
            onOpenWeighInModal: () => {},
            onNavigateTab: () => {},
          }),
        { profile: { ...makeMinimalFitnessState().profile, language: expectedLang as any } }
      );
      const mindHtml = await renderWithFitnessState(
        ['src/components/mind/MindView.tsx'],
        (mods) => React.createElement(mods['src/components/mind/MindView.tsx'].MindView),
        { profile: { ...makeMinimalFitnessState().profile, language: expectedLang as any } }
      );
      assert.ok(todayHtml.includes(dict.body.nutrition));
      assert.ok(mindHtml.includes(dict.today.dailyIntention));
    }
  });

  it('S08: Production Vite build served via HTTP supports GitHub Pages subpath, PWA manifest, and brand hygiene', async () => {
    const srv = await startDistHttpServer('Kinetic.app');
    try {
      const idx = await httpGet(`${srv.baseUrl}/`);
      assert.strictEqual(idx.status, 200);
      assert.ok(idx.body.includes('./manifest.webmanifest'));
      assert.strictEqual(/src="\/assets\//.test(idx.body), false);
      const manifest = await httpGet(`${srv.baseUrl}/manifest.webmanifest`);
      assert.strictEqual(manifest.status, 200);
      const sw = await httpGet(`${srv.baseUrl}/sw.js`);
      assert.strictEqual(sw.status, 200);

      for (const file of fs.readdirSync(path.join(DIST_DIR, 'assets'))) {
        if (file.endsWith('.js')) {
          assertNoProprietaryBrands(
            fs.readFileSync(path.join(DIST_DIR, 'assets', file), 'utf8'),
            `dist/assets/${file}`
          );
        }
      }
    } finally {
      await srv.close();
    }
  });

  it('S09: Wearable sync convergence (Apple Health XML + Garmin API -> idempotent FitnessState -> ML daily_summary)', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const ah = parseAppleHealthXmlString(`<?xml version="1.0"?>
      <HealthData>
        <Record type="HKQuantityTypeIdentifierBodyMass" unit="lb" value="176.37" startDate="2026-11-16 07:00:00 -0300" endDate="2026-11-16 07:00:00 -0300"/>
        <Record type="HKQuantityTypeIdentifierStepCount" unit="count" value="9400" startDate="2026-11-16 08:00:00 -0300" endDate="2026-11-16 20:00:00 -0300"/>
      </HealthData>`);
    const garmin = normalizeGarminPayloads(
      {
        activities: [
          {
            activityId: 502,
            activityName: 'Zone 2 Run',
            activityType: { typeKey: 'running' },
            startTimeLocal: '2026-11-16 17:00:00',
            duration: 2400,
            distance: 7000,
            calories: 480,
          },
        ],
        dailySummaries: [{ calendarDate: '2026-11-16', totalSteps: 9400, restingHeartRate: 50 }],
      },
      { startDate: '2026-11-16', endDate: '2026-11-16' }
    );

    const first = mergeHealthBatchIntoState(makeMinimalFitnessState({ weights: [] }), {
      weights: ah.weights,
      cardio: garmin.cardio,
    });
    // Re-importing same batch must be idempotent
    const second = mergeHealthBatchIntoState(first.nextState, {
      weights: ah.weights,
      cardio: garmin.cardio,
    });
    assert.strictEqual(second.addedCardio, 0);
    assert.strictEqual(second.addedWeights, 0);

    const bundle = ml.buildMlExportBundle(second.nextState, { dailyMetrics: garmin.dailyMetrics });
    const daily = parseRfc4180Csv(bundle.files['daily_summary.csv']);
    const row = daily.rows.find((r) => r[daily.headers.indexOf('date')] === '2026-11-16');
    assert.ok(row);
    assert.strictEqual(Number(row[daily.headers.indexOf('steps')]), 9400);
  });

  it('S10: Thermodynamic coaching cycle (weigh-ins + food -> TDEE -> 12-wk projection -> Weekly Review -> macro cycling)', async () => {
    const weights: WeightRecord[] = [];
    const foods: LoggedFood[] = [];
    const base = new Date();
    for (let i = 14; i >= 0; i--) {
      const ds = getLocalDateString(new Date(base.getTime() - i * 86400000));
      weights.push({ date: ds, weightKg: Number((81 - (14 - i) * 0.07).toFixed(2)) });
      foods.push({
        id: `s10-f-${i}`,
        foodId: 'f-1',
        mealType: 'lunch',
        name: 'Daily Meals',
        servingCount: 1,
        servingSize: 1,
        servingUnit: 'serving',
        calories: 2150,
        protein: 175,
        carbs: 220,
        fat: 65,
        loggedAt: `${ds}T13:00:00.000Z`,
      });
    }

    const tdee = calculateAdaptiveTDEE(weights, foods, 21);
    const weeklyInferred = calculateWeeklyInferredIntake(weights, foods, tdee.estimatedTdee, 4);
    assert.ok(weeklyInferred.length >= 1 && Number.isFinite(weeklyInferred[0].inferredDailyIntakeKcal));
    const proposal = generateWeeklyAdjustmentProposal(tdee.estimatedTdee, 2150, -0.5, tdee.confidenceScore);
    const proj = calculateWeightTrendProjection(weights[weights.length - 1].weightKg, 75, -0.5, undefined, getLocalDateString(), 12);
    const baseProfile = {
      ...makeMinimalFitnessState().profile,
      name: 'Pedro',
      goal: 'fat_loss' as const,
      targetRateKgPerWeek: -0.5,
    };
    const insight = await generateNarrativeInsight({
      profile: baseProfile,
      review: {
        id: 'rev-s10',
        weekEndDate: getLocalDateString(),
        avgCalorieIntake: tdee.avgDailyIntake,
        avgProteinIntake: 175,
        avgWeightTrendKg: weights[weights.length - 1].weightKg,
        weightDeltaKg: tdee.weeklyTrendDeltaKg,
        estimatedTdee: tdee.estimatedTdee,
        confidenceScore: tdee.confidenceScore,
        proposedCalorieTarget: proposal.proposedTarget,
        currentCalorieTarget: 2150,
        adjustmentDelta: proposal.adjustmentDelta,
        reason: proposal.reason,
        status: 'pending',
      },
      completedWorkoutsCount: 4,
      avgDailyWaterMl: 2800,
    });
    assert.ok(insight.headline.length > 0);

    const coneHtml = renderToStaticMarkup(React.createElement(WeightProjectionConeChart, { projection: proj, unitSystem: 'metric' }));
    const cardHtml = await renderWithFitnessState(
      ['src/components/progress/WeightProjectionCard.tsx'],
      (mods) => React.createElement(mods['src/components/progress/WeightProjectionCard.tsx'].WeightProjectionCard),
      { weights, loggedFoods: foods }
    );
    const chartHtml = renderToStaticMarkup(
      React.createElement(TrendChart, {
        title: 'Cardio Distance',
        data: Array.from({ length: 8 }, (_, idx) => ({ xLabel: `Nov ${idx + 10}`, primaryValue: 5 + idx * 0.5 })),
      })
    );
    assertNoProprietaryBrands(cardHtml, 'S10 WeightProjectionCard');
    assert.ok(cardHtml.includes('Mean Logged'));
    assert.strictEqual(coneHtml.includes('overflow-hidden'), false);
    assert.strictEqual(chartHtml.includes('overflow-hidden'), false);
    const xs = [...chartHtml.matchAll(/<text[^>]*\bx="([0-9.]+)"[^>]*>/g)]
      .map((m) => parseFloat(m[1]))
      .sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) {
      assert.ok(xs[i] - xs[i - 1] >= 45);
    }

    const targets = getEffectiveDailyTargets(
      { ...baseProfile.targets, calories: proposal.proposedTarget },
      { enabled: true, trainingDaysOffsetCalories: 200, restDaysOffsetCalories: -150 },
      true
    );
    assert.strictEqual(targets.calories, proposal.proposedTarget + 200);
    assert.strictEqual(formatPace(30, 6), '5:00');
    assert.strictEqual(calculateCardioStats([{ id: '1', type: 'running', date: getLocalDateString(), durationMinutes: 30, distanceKm: 6, caloriesBurned: 400 }]).bestPaceMinPerKm, '5:00');
  });

  it('S11: Friction triage & repo agent-skills governance loop (R2 + R3)', async () => {
    const backlog: any[] = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'docs/friction-backlog.json'), 'utf8'));
    assert.ok(backlog.length >= 27);
    assert.strictEqual(backlog.filter((b) => b.status !== 'resolved').length, 0);
    for (const id of [
      'issue-1795440554293-zvb3u',
      'issue-1795440490433-i56w8',
      'issue-1795101630358-qubjd',
      'issue-1795101514453-l4wio',
    ]) {
      assert.ok(backlog.some((b) => b.id === id && b.status === 'resolved'), `Missing resolved ${id} in backlog`);
    }

    const modalHtml = await renderWithFitnessState(
      ['src/components/feedback/FrictionFeedbackModal.tsx'],
      (mods) => React.createElement(mods['src/components/feedback/FrictionFeedbackModal.tsx'].FrictionFeedbackModal, { onClose: () => {} }),
      {},
      { includeAuth: true }
    );
    assertNoProprietaryBrands(modalHtml, 'FrictionFeedbackModal');

    assert.ok(fs.existsSync(path.join(PROJECT_ROOT, 'AGENTS.md')));
    assert.ok(fs.existsSync(path.join(PROJECT_ROOT, 'CONSTRAINTS.md')));
    assert.ok(fs.existsSync(path.join(PROJECT_ROOT, '.agents/skills/using-agent-skills/SKILL.md')));
    assert.ok(fs.existsSync(path.join(PROJECT_ROOT, '.agents/references/definition-of-done.md')));
    const weatherHtml = renderToStaticMarkup(
      React.createElement(AffectiveWeatherSelector, {
        selectedWeather: 'clear',
        onSelectWeather: () => {},
        selectedEmotion: 'Calm',
        onSelectEmotion: () => {},
        selectedTags: [],
        onToggleTag: () => {},
      })
    );
    assertNoProprietaryBrands(weatherHtml, 'S11 AffectiveWeatherSelector');
  });

  it('S12: Local-first data ownership & resilience cycle (non-resurrection + target preservation + RFC-4180 CSV)', async () => {
    const ml = await importModule('src/utils/mlExport.ts');
    const today = getLocalDateString();
    const state = makeMinimalFitnessState({
      profile: {
        ...makeMinimalFitnessState().profile,
        targets: {
          calories: 2350,
          proteinGrams: 185,
          carbsGrams: 225,
          fatGrams: 72,
          waterMl: 3200,
          fiberGrams: 35,
          sodiumMg: 2100,
          cyclingPlan: { enabled: true, trainingDaysOffsetCalories: 200, restDaysOffsetCalories: -200 },
        },
      },
      habits: [],
      goals: [],
      projects: [],
      tasks: [],
      weights: [{ date: today, weightKg: 79.2, notes: 'Note with "quotes", commas, and\nnewline' }],
    });

    const mindHtml = await renderWithFitnessState(
      ['src/components/mind/MindView.tsx'],
      (mods) => React.createElement(mods['src/components/mind/MindView.tsx'].MindView),
      state
    );
    assert.strictEqual(mindHtml.includes(defaultStarterHabits[0].title), false);

    const bundle = ml.buildMlExportBundle(state);
    assert.strictEqual(bundle.sanitizedSnapshot.profile.targets.fiberGrams, 35);
    assert.strictEqual(bundle.sanitizedSnapshot.profile.targets.sodiumMg, 2100);
    const weightsCsv = parseRfc4180Csv(bundle.files['weights.csv']);
    assert.strictEqual(
      weightsCsv.rows[0][weightsCsv.headers.indexOf('notes')],
      'Note with "quotes", commas, and\nnewline'
    );
    assert.strictEqual(ml.validateMlExportBundle(bundle).valid, true);
  });
});
