import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  mergeLibraries,
  mergeHealthBatchIntoState,
  mergeCloudFitnessState,
  normalizeFitnessState,
  FitnessState,
} from './FitnessContext';
import { FoodItem, ExerciseDefinition } from '../types';

describe('Data Persistence & Library Merging', () => {
  it('merges new system default foods without overwriting user custom foods', () => {
    const userCustomFoods: FoodItem[] = [
      {
        id: 'cf-user-1',
        name: "Grandma's Chicken Broth",
        brand: 'Home Recipe',
        category: 'Protein',
        servingSize: 250,
        servingUnit: 'ml',
        calories: 85,
        protein: 12,
        carbs: 2,
        fat: 3,
        source: 'User Custom',
        isFavorite: true,
      },
      {
        id: 'f-1',
        name: 'Rolled Oats (User Custom Brand)',
        brand: 'Organic Farm',
        category: 'Carbohydrates',
        servingSize: 40,
        servingUnit: 'g',
        calories: 150,
        protein: 5,
        carbs: 27,
        fat: 2.5,
      },
    ];

    const systemDefaults: FoodItem[] = [
      {
        id: 'f-1',
        name: 'Rolled Oats',
        brand: 'Quaker',
        category: 'Carbohydrates',
        servingSize: 50,
        servingUnit: 'g',
        calories: 190,
        protein: 7,
        carbs: 32,
        fat: 3.5,
      },
      {
        id: 'f-2',
        name: 'Whey Protein Isolate',
        brand: 'Optimum Nutrition',
        category: 'Protein',
        servingSize: 31,
        servingUnit: 'g',
        calories: 120,
        protein: 24,
        carbs: 2,
        fat: 1,
      },
      {
        id: 'f-new-salmon',
        name: 'Wild Alaskan Salmon',
        brand: 'Fresh Catch',
        category: 'Protein',
        servingSize: 150,
        servingUnit: 'g',
        calories: 210,
        protein: 34,
        carbs: 0,
        fat: 8,
      },
    ];

    const merged = mergeLibraries(userCustomFoods, systemDefaults);

    // Assert user's custom food is preserved intact
    const userCustom = merged.find((f) => f.id === 'cf-user-1');
    assert.ok(userCustom, 'User custom food should be present');
    assert.strictEqual(userCustom.name, "Grandma's Chicken Broth");

    // Assert user's customized 'f-1' is kept, not overwritten by default
    const oats = merged.find((f) => f.id === 'f-1');
    assert.ok(oats);
    assert.strictEqual(oats.brand, 'Organic Farm', 'User custom brand must take precedence over system default');

    // Assert new default 'f-new-salmon' was appended
    const salmon = merged.find((f) => f.id === 'f-new-salmon');
    assert.ok(salmon, 'New system default food should be added');
    assert.strictEqual(salmon.protein, 34);

    // Total length should be: 2 user items + 2 new system defaults (f-2 and f-new-salmon) = 4
    assert.strictEqual(merged.length, 4);
  });

  it('merges new exercises into exercise atlas without duplicating existing exercises', () => {
    const userExercises: ExerciseDefinition[] = [
      {
        id: 'ex-1',
        name: 'Barbell Bench Press',
        muscleGroup: 'Chest',
        primaryMuscles: ['Pectoralis Major'],
        secondaryMuscles: ['Triceps', 'Anterior Deltoid'],
        equipment: 'Barbell',
        defaultRestSeconds: 180,
      },
      {
        id: 'ex-custom-dip',
        name: 'Gymnastic Ring Dips',
        muscleGroup: 'Chest',
        primaryMuscles: ['Pectoralis Major'],
        secondaryMuscles: ['Triceps'],
        equipment: 'Bodyweight',
        defaultRestSeconds: 120,
      },
    ];

    const systemDefaults: ExerciseDefinition[] = [
      {
        id: 'ex-1',
        name: 'Barbell Bench Press',
        muscleGroup: 'Chest',
        primaryMuscles: ['Pectoralis Major'],
        secondaryMuscles: ['Triceps', 'Anterior Deltoid'],
        equipment: 'Barbell',
        defaultRestSeconds: 180,
      },
      {
        id: 'ex-2',
        name: 'Barbell Back Squat',
        muscleGroup: 'Legs',
        primaryMuscles: ['Quadriceps', 'Glutes'],
        secondaryMuscles: ['Hamstrings', 'Lower Back'],
        equipment: 'Barbell',
        defaultRestSeconds: 180,
      },
      {
        id: 'ex-3',
        name: 'Barbell Deadlift',
        muscleGroup: 'Back',
        primaryMuscles: ['Hamstrings', 'Glutes', 'Erector Spinae'],
        secondaryMuscles: ['Lats', 'Trapezius', 'Forearms'],
        equipment: 'Barbell',
        defaultRestSeconds: 180,
      },
    ];

    const merged = mergeLibraries(userExercises, systemDefaults);

    // Assert custom ring dips are preserved
    assert.ok(merged.find((e) => e.id === 'ex-custom-dip'));

    // Assert new exercises are merged
    assert.ok(merged.find((e) => e.id === 'ex-2'));
    assert.ok(merged.find((e) => e.id === 'ex-3'));

    // No duplicate Barbell Bench Press
    const benchCount = merged.filter((e) => e.id === 'ex-1').length;
    assert.strictEqual(benchCount, 1, 'Should not duplicate exercise with identical id');
    assert.strictEqual(merged.length, 4);
  });

  it('handles empty or undefined user library gracefully by returning full defaults', () => {
    const defaults = [{ id: '1', name: 'Item 1' }, { id: '2', name: 'Item 2' }];
    const fromUndefined = mergeLibraries(undefined, defaults);
    const fromEmpty = mergeLibraries([], defaults);

    assert.deepStrictEqual(fromUndefined, defaults);
    assert.deepStrictEqual(fromEmpty, defaults);
  });

  it('merges health batches idempotently, preserves waistCm, and avoids no-op state churn', () => {
    const baseState = {
      weights: [{ date: '2026-11-13', weightKg: 80.1, waistCm: 84 }],
      cardioSessions: [
        {
          id: 'garmin-cardio-1',
          type: 'running',
          activity: 'running',
          name: 'Older Run',
          date: '2026-11-12T08:00:00Z',
          durationMinutes: 30,
          caloriesBurned: 350,
        },
      ],
      completedWorkouts: [],
      sleepRecords: [],
    } as unknown as FitnessState;

    const first = mergeHealthBatchIntoState(baseState, {
      cardio: [
        {
          id: 'garmin-cardio-2',
          type: 'cycling',
          activity: 'cycling',
          name: 'Newer Ride',
          date: '2026-11-14T09:00:00Z',
          durationMinutes: 45,
          caloriesBurned: 500,
        },
      ],
      weights: [{ date: '2026-11-13', weightKg: 80.1, bodyFatPct: 15.2 }],
      sleep: [
        {
          id: 'garmin-sleep-2026-11-14',
          date: '2026-11-14',
          bedTime: '23:00',
          wakeTime: '06:45',
          durationMinutes: 465,
          qualityRating: 4,
          restfulness: 'good',
        },
      ],
    });

    assert.strictEqual(first.addedCardio, 1);
    assert.strictEqual(first.addedWeights, 1);
    assert.strictEqual(first.addedSleep, 1);
    assert.strictEqual(first.nextState.cardioSessions[0].id, 'garmin-cardio-2');
    assert.strictEqual(first.nextState.weights[0].waistCm, 84);
    assert.strictEqual(first.nextState.weights[0].bodyFatPct, 15.2);

    // Repeating exact same batch must be a zero-change no-op
    const repeat = mergeHealthBatchIntoState(first.nextState, {
      cardio: first.nextState.cardioSessions,
      weights: [{ date: '2026-11-13', weightKg: 80.1, bodyFatPct: 15.2 }],
      sleep: first.nextState.sleepRecords,
    });
    assert.strictEqual(repeat.addedCardio, 0);
    assert.strictEqual(repeat.addedWeights, 0);
    assert.strictEqual(repeat.addedSleep, 0);
    assert.strictEqual(repeat.nextState, first.nextState);
  });

  it('normalizeFitnessState initializes fresh first-run defaults cleanly', () => {
    const fresh = normalizeFitnessState();
    assert.strictEqual(fresh.weights.length, 0);
    assert.strictEqual(fresh.loggedFoods.length, 0);
    assert.strictEqual(fresh.completedWorkouts.length, 0);
    assert.strictEqual(fresh.cardioSessions.length, 0);
    assert.ok(fresh.profile.targets.calories > 0);
    assert.ok(fresh.goals.length > 0);
    assert.ok(fresh.habits.length > 0);
    assert.ok(fresh.templates.length > 0);
  });

  it('normalizeFitnessState backfills missing Eunoia arrays on legacy state while keeping custom items', () => {
    const legacy = normalizeFitnessState({
      weights: [{ date: '2026-11-10', weightKg: 81.2 }],
      foodLibrary: [
        {
          id: 'cf-legacy-1',
          name: 'Legacy Oatmeal',
          servingSize: 50,
          servingUnit: 'g',
          calories: 180,
          protein: 6,
          carbs: 30,
          fat: 3,
        },
      ],
    });
    assert.strictEqual(legacy.weights.length, 1);
    assert.ok(legacy.foodLibrary.some((f) => f.id === 'cf-legacy-1'));
    assert.ok(legacy.goals.length > 0);
    assert.ok(legacy.projects.length > 0);
    assert.ok(legacy.tasks.length > 0);
    assert.ok(legacy.habits.length > 0);
    assert.ok(legacy.frictionInterventions.length > 0);
  });

  it('normalizeFitnessState preserves empty arrays without resurrecting starter defaults', () => {
    const cleared = normalizeFitnessState({
      goals: [],
      projects: [],
      tasks: [],
      habits: [],
      frictionInterventions: [],
      relationships: [],
      learningItems: [],
      templates: [],
    });
    assert.deepStrictEqual(cleared.goals, []);
    assert.deepStrictEqual(cleared.projects, []);
    assert.deepStrictEqual(cleared.tasks, []);
    assert.deepStrictEqual(cleared.habits, []);
    assert.deepStrictEqual(cleared.frictionInterventions, []);
    assert.deepStrictEqual(cleared.relationships, []);
    assert.deepStrictEqual(cleared.learningItems, []);
    assert.deepStrictEqual(cleared.templates, []);
  });

  it('mergeCloudFitnessState preserves local weigh-ins and completed workouts when cloud has newer sleep/cardio', () => {
    const localState = normalizeFitnessState({
      weights: [
        { date: '2026-12-01', weightKg: 75.0 },
        { date: '2026-12-16', weightKg: 74.6, notes: 'Morning fasted' },
      ],
      completedWorkouts: [
        {
          id: 'cw-local-1',
          name: 'Upper Push',
          startTime: '2026-12-16T10:00:00.000Z',
          endTime: '2026-12-16T11:00:00.000Z',
          durationSeconds: 3600,
          exercises: [],
          totalVolumeKg: 4200,
        },
      ],
      sleepRecords: [],
    });

    const cloudState = normalizeFitnessState({
      weights: [
        { date: '2026-12-01', weightKg: 75.0 },
        { date: '2026-12-10', weightKg: 74.9 },
      ],
      completedWorkouts: [
        {
          id: 'cw-cloud-1',
          name: 'Legs',
          startTime: '2026-12-14T10:00:00.000Z',
          endTime: '2026-12-14T11:00:00.000Z',
          durationSeconds: 3600,
          exercises: [],
          totalVolumeKg: 6000,
        },
      ],
      sleepRecords: [
        {
          id: 'sl-cloud-1',
          date: '2026-12-15',
          bedTime: '23:00',
          wakeTime: '07:00',
          durationMinutes: 480,
          qualityRating: 4,
          restfulness: 'optimal',
        },
      ],
    });

    const merged = mergeCloudFitnessState(localState, cloudState);
    assert.strictEqual(merged.weights.length, 3);
    assert.ok(merged.weights.some((w) => w.date === '2026-12-16' && w.weightKg === 74.6));
    assert.ok(merged.weights.some((w) => w.date === '2026-12-10' && w.weightKg === 74.9));
    assert.strictEqual(merged.completedWorkouts.length, 2);
    assert.ok(merged.completedWorkouts.some((w) => w.id === 'cw-local-1'));
    assert.ok(merged.completedWorkouts.some((w) => w.id === 'cw-cloud-1'));
    assert.strictEqual(merged.sleepRecords.length, 1);
  });

  it('mergeHealthBatchIntoState does not overwrite a manual weigh-in with an imported wearable weight on the same day', () => {
    const base = normalizeFitnessState({
      weights: [{ date: '2026-12-16', weightKg: 74.6, notes: 'Manual scale' }],
    });
    const res = mergeHealthBatchIntoState(base, {
      weights: [{ date: '2026-12-16', weightKg: 75.9, notes: 'Garmin Personal API' }],
    });
    assert.strictEqual(res.addedWeights, 0);
    assert.strictEqual(res.nextState.weights[0].weightKg, 74.6);
  });
});
