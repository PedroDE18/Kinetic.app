import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMuscleOutputAnalysis, resolveMuscleRecruitment } from './muscleScore';
import { CompletedWorkout, ExerciseDefinition } from '../types';

test('resolveMuscleRecruitment matches exact percentages from the training plan (.md)', () => {
  const chestPress = resolveMuscleRecruitment('Machine Chest Press');
  assert.equal((chestPress['Mid/Lower Pec'] || 0) + (chestPress['Upper Pec'] || 0), 0.6);
  assert.equal(chestPress['Anterior Delts'], 0.2);
  assert.equal(chestPress.Triceps, 0.2);

  const pecDeck = resolveMuscleRecruitment('Pec Deck / Machine Fly');
  assert.equal((pecDeck['Mid/Lower Pec'] || 0) + (pecDeck['Upper Pec'] || 0), 0.8);
  assert.equal(pecDeck['Anterior Delts'], 0.15);
  assert.equal(pecDeck.Biceps, 0.05);

  const legPress = resolveMuscleRecruitment('Leg Press 45°');
  assert.equal(legPress.Quadriceps, 0.65);
  assert.equal(legPress['Gluteus Maximus'], 0.25);
  assert.equal(legPress.Adductors, 0.1);

  const seatedLegCurl = resolveMuscleRecruitment('Seated Leg Curl');
  assert.equal(seatedLegCurl.Hamstrings, 0.9);
  assert.equal(seatedLegCurl.Gastrocnemius, 0.1);

  const seatedCalf = resolveMuscleRecruitment('Seated Calf Raise');
  assert.equal(seatedCalf.Soleus, 0.8);
  assert.equal(seatedCalf.Gastrocnemius, 0.2);

  const latPull = resolveMuscleRecruitment('Wide-Grip Lat Pulldown');
  assert.equal(latPull['Latissimus Dorsi'], 0.65);
  assert.equal(latPull.Biceps, 0.2);

  // Unknown exercise falls back to muscleGroup
  const fallback = resolveMuscleRecruitment('Mystery Isolation Machine', 'Core');
  assert.equal(fallback['Rectus Abdominis'], 0.75);
  assert.equal(fallback.Obliques, 0.25);
});

test('computeMuscleOutputAnalysis computes RI-weighted scores, contributions, and skips 0-volume / linked workouts', () => {
  const exercises: ExerciseDefinition[] = [
    {
      id: 'ex-incline',
      name: 'Incline Chest Press',
      muscleGroup: 'Chest',
      primaryMuscles: ['Upper Pec'],
      secondaryMuscles: ['Anterior Delts', 'Triceps'],
      equipment: 'Machine',
      defaultRestSeconds: 90,
    },
  ];

  const workouts: CompletedWorkout[] = [
    {
      id: 'w1',
      name: 'Push A',
      startTime: '2026-12-10T10:00:00Z',
      endTime: '2026-12-10T11:00:00Z',
      durationSeconds: 3600,
      totalVolumeKg: 1800,
      exercises: [
        {
          exerciseId: 'ex-incline',
          exerciseName: 'Incline Chest Press',
          sets: [
            { id: 's1', setNumber: 1, targetWeightKg: 60, targetReps: 10, actualReps: 10, actualWeightKg: 60, isCompleted: true },
            { id: 's2', setNumber: 2, targetWeightKg: 60, targetReps: 10, actualReps: 10, actualWeightKg: 60, isCompleted: true },
            { id: 's3', setNumber: 3, targetWeightKg: 60, targetReps: 10, actualReps: 10, actualWeightKg: 60, isCompleted: true },
          ],
        },
      ],
    },
    {
      id: 'w-dup',
      name: 'Watch Strength',
      startTime: '2026-12-10T10:05:00Z',
      endTime: '2026-12-10T11:00:00Z',
      durationSeconds: 3300,
      totalVolumeKg: 1800,
      linkedSessionId: 'w1',
      exercises: [],
    },
    {
      id: 'w-zero',
      name: 'Empty Watch Import',
      startTime: '2026-12-11T10:00:00Z',
      endTime: '2026-12-11T10:45:00Z',
      durationSeconds: 2700,
      totalVolumeKg: 0,
      exercises: [],
    },
  ];

  const { ranked, trendsByMuscle, contributionsByMuscle } = computeMuscleOutputAnalysis(
    workouts,
    exercises,
    [],
    80,
    'All'
  );

  assert.equal(ranked[0].muscle, 'Upper Pec');
  assert.equal(ranked[0].totalOutput, 810);
  assert.equal(ranked[1].muscle, 'Anterior Delts');
  assert.equal(ranked[1].totalOutput, 338);
  assert.equal(ranked[2].muscle, 'Triceps');
  assert.equal(ranked[2].totalOutput, 203);
  assert.equal(trendsByMuscle['Upper Pec']?.length, 1);
  assert.equal(contributionsByMuscle['Upper Pec']?.[0].exerciseName, 'Incline Chest Press');
  assert.equal(contributionsByMuscle['Upper Pec']?.[0].recruitmentPct, 60);
});
