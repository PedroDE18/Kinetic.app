import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANNUAL_CALISTHENICS_TARGET_PER_EXERCISE,
  ANNUAL_CALISTHENICS_TARGET_TOTAL,
  applyPlan2027Templates,
  CALISTHENICS_2027_TEMPLATE_ID,
  computeCalisthenicsTotals,
  computeCalisthenicsWeek2027,
  DEFAULT_CALISTHENICS_EXERCISES,
  DEFAULT_CALISTHENICS_STATE,
  DEFAULT_HR_ZONES_2027,
  getAnnualCycleBlock2027,
  getContinuousQueueState,
  getEffectiveCalisthenicsWeek,
  getSaoPauloDateString,
  getSwimEligibilityAfterPull,
  getVisibleCalisthenicsExercises,
  getWeeklyAdherenceSnapshot,
  hasPlan2027Templates,
  mergeCalisthenicsChallenge,
  PLAN_2027_TEMPLATES,
  sanitizeCalisthenicsChallenge,
  suggestCalisthenicsSubsets,
} from './trainingPlan2027';
import { mockExercises } from './mockData';
import { resolveMuscleRecruitment } from './muscleScore';
import { CompletedWorkout, WorkoutTemplate } from '../types';

test('computeCalisthenicsWeek2027 uses America/Sao_Paulo timezone and clamps pre-2027 & day 365', () => {
  // Pre-2027 defaults to W = 1
  assert.equal(computeCalisthenicsWeek2027('2026-12-31').week, 1);
  assert.equal(computeCalisthenicsWeek2027('2026-12-31').isBeforeAnchor, true);

  // UTC 2027-01-01T01:30:00Z is still 2026-12-31 22:30 in America/Sao_Paulo (UTC-3)
  const utcJan1Early = computeCalisthenicsWeek2027(new Date('2027-01-01T01:30:00Z'));
  assert.equal(utcJan1Early.saoPauloDate, '2026-12-31');
  assert.equal(utcJan1Early.week, 1);
  assert.equal(utcJan1Early.isBeforeAnchor, true);

  // UTC 2027-01-01T03:05:00Z is 2027-01-01 00:05 in America/Sao_Paulo -> Week 1
  const spJan1 = computeCalisthenicsWeek2027(new Date('2027-01-01T03:05:00Z'));
  assert.equal(spJan1.saoPauloDate, '2027-01-01');
  assert.equal(spJan1.week, 1);
  assert.equal(spJan1.dailyTargetTotal, 6);

  // Week 1 ends on 2027-01-07; Week 2 begins on 2027-01-08 in America/Sao_Paulo
  assert.equal(computeCalisthenicsWeek2027(new Date('2027-01-08T02:30:00Z')).week, 1); // 2027-01-07 23:30 BRT
  assert.equal(computeCalisthenicsWeek2027(new Date('2027-01-08T03:00:00Z')).week, 2); // 2027-01-08 00:00 BRT

  // Week 26 = 26 reps/ex = 156 total
  const w26 = computeCalisthenicsWeek2027('2027-06-25');
  assert.equal(w26.week, 26);
  assert.equal(w26.dailyTargetTotal, 156);

  // Day 364 (2027-12-30) and Day 365 (2027-12-31) both yield W = 52 (312 reps/day)
  assert.equal(computeCalisthenicsWeek2027('2027-12-30').week, 52);
  const dec31 = computeCalisthenicsWeek2027('2027-12-31');
  assert.equal(dec31.week, 52);
  assert.equal(dec31.dailyTargetTotal, 312);
});

test('365-day cumulative sum of 2027 Calisthenics Challenge equals 9,698 reps/ex and 58,188 total', () => {
  let perExerciseSum = 0;
  let totalSum = 0;
  const startUtc = Date.UTC(2027, 0, 1);
  for (let i = 0; i < 365; i++) {
    const d = new Date(startUtc + i * 86_400_000);
    const ymd = d.toISOString().slice(0, 10);
    const info = computeCalisthenicsWeek2027(ymd);
    perExerciseSum += info.dailyTargetPerExercise;
    totalSum += info.dailyTargetTotal;
  }
  assert.equal(perExerciseSum, ANNUAL_CALISTHENICS_TARGET_PER_EXERCISE);
  assert.equal(perExerciseSum, 9698);
  assert.equal(totalSum, ANNUAL_CALISTHENICS_TARGET_TOTAL);
  assert.equal(totalSum, 58188);
});

test('getAnnualCycleBlock2027 divides 52 weeks into 4 quarterly blocks with deload weeks', () => {
  assert.deepEqual(getAnnualCycleBlock2027(1).block, 1);
  assert.equal(getAnnualCycleBlock2027(1).isDeload, false);
  assert.equal(getAnnualCycleBlock2027(13).block, 1);
  assert.equal(getAnnualCycleBlock2027(13).isDeload, true);
  assert.equal(getAnnualCycleBlock2027(26).block, 2);
  assert.equal(getAnnualCycleBlock2027(26).isDeload, true);
  assert.equal(getAnnualCycleBlock2027(39).block, 3);
  assert.equal(getAnnualCycleBlock2027(39).isDeload, true);
  assert.equal(getAnnualCycleBlock2027(52).block, 4);
  assert.equal(getAnnualCycleBlock2027(52).isDeload, true);
});

test('continuous queue cycles Push -> Pull -> Pernas Ant -> Pernas Post and ignores Calisthenics', () => {
  // Empty history -> Push first
  const empty = getContinuousQueueState(PLAN_2027_TEMPLATES, []);
  assert.equal(empty.nextTemplate?.id, 'tmpl-push');

  const mkWorkout = (id: string, templateId: string, startTime: string, name: string): CompletedWorkout => ({
    id,
    templateId,
    name,
    startTime,
    endTime: startTime,
    durationSeconds: 2400,
    exercises: [],
    totalVolumeKg: 5000,
  });

  // After Push + Calisthenics -> still Pull next (Calisthenics does not disturb queue)
  const afterPushAndCal = getContinuousQueueState(PLAN_2027_TEMPLATES, [
    mkWorkout('w1', 'tmpl-push', '2027-01-02T10:00:00Z', 'Sessão 01 — Push'),
    mkWorkout('w2', CALISTHENICS_2027_TEMPLATE_ID, '2027-01-03T08:00:00Z', 'Sessão 05 — Calistenia 2027'),
  ]);
  assert.equal(afterPushAndCal.nextTemplate?.id, 'tmpl-pull');
  assert.equal(afterPushAndCal.lastCompletedTemplate?.id, 'tmpl-push');

  // After Pernas Posterior -> wraps back to Push
  const afterPost = getContinuousQueueState(PLAN_2027_TEMPLATES, [
    mkWorkout('w3', 'tmpl-legs-post', '2027-01-05T10:00:00Z', 'Sessão 04 — Pernas Posterior'),
  ]);
  assert.equal(afterPost.nextTemplate?.id, 'tmpl-push');
});

test('swim eligibility rule enforces >= 3 days after Pull', () => {
  const pullWorkout: CompletedWorkout = {
    id: 'w-pull',
    templateId: 'tmpl-pull',
    name: 'Sessão 02 — Pull',
    startTime: '2027-01-10T15:00:00Z', // 12:00 BRT on Jan 10
    endTime: '2027-01-10T15:45:00Z',
    durationSeconds: 2700,
    exercises: [],
    totalVolumeKg: 4000,
  };

  const day1 = getSwimEligibilityAfterPull([pullWorkout], new Date('2027-01-11T15:00:00Z'));
  assert.equal(day1.daysSincePull, 1);
  assert.equal(day1.canSwimToday, false);
  assert.equal(day1.daysRemaining, 2);

  const day3 = getSwimEligibilityAfterPull([pullWorkout], new Date('2027-01-13T15:00:00Z'));
  assert.equal(day3.daysSincePull, 3);
  assert.equal(day3.canSwimToday, true);
  assert.equal(day3.daysRemaining, 0);
});

test('all 4 Plano 2027 sessions have exact Express count, zero forbidden moves, and 100% % muscular compatibility', () => {
  assert.equal(PLAN_2027_TEMPLATES.length, 4);
  const exById = new Map(mockExercises.map((e) => [e.id, e]));

  const forbidden = /lying leg curl|mesa flexora|hip thrust|eleva[cç][aã]o p[eé]lvica|plank|prancha|hollow body|l-sit|frog stand|handstand|ponte/i;

  for (const tmpl of PLAN_2027_TEMPLATES) {
    const expressList = tmpl.exercises.filter((e) => e.isExpress);
    assert.equal(expressList.length, 2, `${tmpl.id} must have exactly 2 Express exercises`);
    assert.ok(tmpl.microWarmup && tmpl.microWarmup.length >= 2, `${tmpl.id} must include micro-warmup`);
    assert.ok(tmpl.alliedCardio, `${tmpl.id} must define alliedCardio`);

    for (const item of tmpl.exercises) {
      const def = exById.get(item.exerciseId);
      assert.ok(def, `Exercise ${item.exerciseId} in ${tmpl.id} must exist in mockExercises`);
      assert.ok(!forbidden.test(def.name), `Forbidden exercise found: ${def.name}`);
      assert.ok(!forbidden.test(item.displayName || ''), `Forbidden displayName: ${item.displayName}`);

      // Verify % muscular compatibility (weights sum to 1.0)
      const weights = resolveMuscleRecruitment(def.name, def.muscleGroup);
      const sum = Object.values(weights).reduce((acc, w) => acc + (w || 0), 0);
      assert.ok(
        Math.abs(sum - 1) < 0.001,
        `Muscle recruitment for ${def.name} (${item.exerciseId}) should sum to 1.0, got ${sum}`
      );
    }
  }
});

test('applyPlan2027Templates preserves custom user templates non-destructively', () => {
  const custom: WorkoutTemplate = {
    id: 'tmpl-custom-mobility',
    name: 'My Custom Mobility',
    targetSplit: 'Custom',
    exercises: [{ exerciseId: 'ex-11', defaultSets: 2, defaultReps: 10 }],
  };
  const legacyPush: WorkoutTemplate = {
    id: 'tmpl-push',
    name: 'Old Push',
    targetSplit: 'Old',
    exercises: [],
  };

  assert.equal(hasPlan2027Templates([legacyPush, custom]), false);
  const updated = applyPlan2027Templates([legacyPush, custom]);
  assert.equal(hasPlan2027Templates(updated), true);
  assert.ok(updated.some((t) => t.id === 'tmpl-custom-mobility'), 'Custom template must survive migration');
  assert.equal(updated.length, 5);
});

test('Calisthenics challenge sanitization, manual week override, totals, and cloud merge', () => {
  // Exact 6 exercises in order
  assert.deepEqual(
    DEFAULT_CALISTHENICS_EXERCISES.map((e) => e.name),
    [
      'Flexão',
      'Remada na porta c/ toalha/lençol',
      'Tibial na parede',
      'Panturrilha em pé bilateral (chão plano)',
      'Agachamento controlado',
      'Reverse crunch estrito',
    ]
  );

  // Legacy placeholder slots auto-upgrade to canonical exercises 5 and 6
  const upgraded = sanitizeCalisthenicsChallenge({
    exercises: [
      ...DEFAULT_CALISTHENICS_EXERCISES.slice(0, 4),
      { id: 'cal-5', order: 5, name: 'Exercício 5 (configurar)', cue: 'old', isPlaceholder: true },
      { id: 'cal-6', order: 6, name: 'Exercício 6 (configurar)', cue: 'old', isPlaceholder: true },
    ],
  });
  assert.equal(upgraded.exercises[4].name, 'Agachamento controlado');
  assert.equal(upgraded.exercises[5].name, 'Reverse crunch estrito');

  // Optional A/B split membership
  const dayA = getVisibleCalisthenicsExercises({ ...DEFAULT_CALISTHENICS_STATE, splitABMode: 'A' });
  assert.deepEqual(dayA.map((e) => e.name), [
    'Flexão',
    'Agachamento controlado',
    'Remada na porta c/ toalha/lençol',
  ]);
  const dayB = getVisibleCalisthenicsExercises({ ...DEFAULT_CALISTHENICS_STATE, splitABMode: 'B' });
  assert.deepEqual(dayB.map((e) => e.name), [
    'Tibial na parede',
    'Panturrilha em pé bilateral (chão plano)',
    'Reverse crunch estrito',
  ]);

  // Sub-series suggestions
  assert.equal(suggestCalisthenicsSubsets(6), null);
  assert.equal(suggestCalisthenicsSubsets(52), '2×26 ou 3×17–18');

  // Separated sequential HR zones Z1..Z5
  assert.deepEqual(DEFAULT_HR_ZONES_2027.map((z) => z.zone), ['Z1', 'Z2', 'Z3', 'Z4', 'Z5']);

  const local = sanitizeCalisthenicsChallenge({
    manualWeekOverride: 26,
    splitABMode: 'all',
    exercises: [
      ...DEFAULT_CALISTHENICS_STATE.exercises.slice(0, 4),
      { id: 'cal-5', order: 5, name: 'Agachamento controlado', cue: 'Peito aberto.' },
    ],
    dailyLogs: {
      '2027-01-01': {
        date: '2027-01-01',
        weekNumber: 1,
        targetRepsPerExercise: 1,
        repsByExerciseId: { 'cal-1': 1, 'cal-2': 1 },
      },
    },
  });
  const cloud = sanitizeCalisthenicsChallenge({
    manualWeekOverride: null,
    exercises: DEFAULT_CALISTHENICS_STATE.exercises,
    dailyLogs: {
      '2027-01-01': {
        date: '2027-01-01',
        weekNumber: 1,
        targetRepsPerExercise: 1,
        repsByExerciseId: { 'cal-1': 2, 'cal-3': 1 },
      },
    },
  });

  const merged = mergeCalisthenicsChallenge(local, cloud);
  assert.equal(merged.manualWeekOverride, 26);
  assert.equal(merged.exercises[4].name, 'Agachamento controlado');
  assert.equal(merged.dailyLogs['2027-01-01'].repsByExerciseId['cal-1'], 2);
  assert.equal(merged.dailyLogs['2027-01-01'].repsByExerciseId['cal-2'], 1);
  assert.equal(merged.dailyLogs['2027-01-01'].repsByExerciseId['cal-3'], 1);

  const eff = getEffectiveCalisthenicsWeek(merged, new Date('2027-01-01T15:00:00Z'));
  assert.equal(eff.effectiveWeek, 26);
  assert.equal(eff.isManualOverride, true);

  const totals = computeCalisthenicsTotals(merged, new Date('2027-01-01T15:00:00Z'));
  assert.equal(totals.todayRepsDone, 4);
  assert.equal(totals.todayTargetTotal, 156);
  assert.equal(totals.yearTotalReps, 4);

  const adherence = getWeeklyAdherenceSnapshot([], [], merged, new Date('2027-01-01T15:00:00Z'));
  assert.equal(adherence.calisthenicsDaysLast7d, 1);
  assert.equal(adherence.activeGear, 'piso');
  assert.equal(getSaoPauloDateString(new Date('2027-01-01T15:00:00Z')), '2027-01-01');
});

test('malformed legacy workout dates and missing template exercises never throw', () => {
  // Invalid Date must never throw RangeError in getSaoPauloDateString
  const fallbackDate = getSaoPauloDateString(new Date('invalid-date'));
  assert.match(fallbackDate, /^\d{4}-\d{2}-\d{2}$/);

  const badPull: CompletedWorkout = {
    id: 'cw-bad-pull',
    templateId: 'tmpl-pull',
    name: 'Pull Old',
    startTime: 'invalid-date',
    endTime: 'invalid-date',
    durationSeconds: 1800,
    totalVolumeKg: 1000,
    exercises: [],
  };
  const emptyPull: CompletedWorkout = {
    id: 'cw-empty-pull',
    templateId: 'tmpl-pull',
    name: 'Pull Empty',
    startTime: '',
    endTime: '',
    durationSeconds: 1800,
    totalVolumeKg: 1000,
    exercises: [],
  };

  const swim = getSwimEligibilityAfterPull([badPull, emptyPull], new Date('2027-01-10T15:00:00Z'));
  assert.equal(swim.canSwimToday, true);
  assert.equal(swim.lastPullDate, null);

  const q = getContinuousQueueState(PLAN_2027_TEMPLATES, [badPull]);
  assert.equal(q.nextTemplate?.id, 'tmpl-legs-ant');
});

