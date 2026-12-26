import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMuscleOutputAnalysis, resolveMuscleRecruitment } from './muscleScore';
import { CompletedWorkout, ExerciseDefinition } from '../types';

test('resolveMuscleRecruitment maps legacy PPL exercises with exact weights summing to 1.0', () => {
  const incline = resolveMuscleRecruitment('Incline Chest Press');
  assert.equal(incline['Upper Pec'], 0.6);
  assert.equal(incline['Anterior Delts'], 0.25);
  assert.equal(incline.Triceps, 0.15);

  const legExt = resolveMuscleRecruitment('Leg Extension');
  assert.equal(legExt.Quadriceps, 1.0);

  const latPull = resolveMuscleRecruitment('Lat Pulldown');
  assert.equal(latPull['Latissimus Dorsi'], 0.6);
  assert.equal(latPull.Biceps, 0.2);

  // Unknown exercise falls back to muscleGroup
  const fallback = resolveMuscleRecruitment('Mystery Isolation Machine', 'Core');
  assert.equal(fallback['Rectus Abdominis'], 0.75);
  assert.equal(fallback.Obliques, 0.25);
});

test('computeMuscleOutputAnalysis computes RI-weighted scores and excludes 0-volume / linked workouts', () => {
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
    {
      id: 'ex-leg-ext',
      name: 'Leg Extension',
      muscleGroup: 'Legs',
      primaryMuscles: ['Quadriceps'],
      secondaryMuscles: [],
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
    // Linked duplicate should be skipped
    {
      id: 'w-dup',
      name: 'Watch Strength',
      startTime: '2026-12-10T10:05:00Z',
      endTime: '2026-12-10T11:00:00Z',
      durationSeconds: 3300,
      totalVolumeKg: 1800,
      linkedSessionId: 'w1',
      exercises: [
        {
          exerciseId: 'ex-incline',
          exerciseName: 'Incline Chest Press',
          sets: [
            { id: 'sd1', setNumber: 1, targetWeightKg: 60, targetReps: 10, actualReps: 10, actualWeightKg: 60, isCompleted: true },
          ],
        },
      ],
    },
    // Zero-volume wearable import should be skipped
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

  const { ranked, trendsByMuscle } = computeMuscleOutputAnalysis(workouts, exercises, [], 80, 'All');

  // e1RM = 60 * (1 + 10/30) = 80; avgWeight = 60; RI = 60/80 = 0.75; Volume = 1800; Output = 1350
  // Upper Pec = 1350 * 0.6 = 810, Anterior Delts = 337.5 -> 338, Triceps = 202.5 -> 203
  assert.equal(ranked[0].muscle, 'Upper Pec');
  assert.equal(ranked[0].totalOutput, 810);
  assert.equal(ranked[0].sessionCount, 1);
  assert.equal(ranked[1].muscle, 'Anterior Delts');
  assert.equal(ranked[1].totalOutput, 338);
  assert.equal(ranked[2].muscle, 'Triceps');
  assert.equal(ranked[2].totalOutput, 203);
  assert.equal(trendsByMuscle['Upper Pec']?.length, 1);
  assert.equal(trendsByMuscle['Upper Pec']?.[0].outputScore, 810);
});
