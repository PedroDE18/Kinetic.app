import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeFitnessStateFromFirestore,
  encodeFitnessStateForFirestore,
  GZIP_PAYLOAD_PREFIX,
  prepareFitnessStatePayload,
  utf8ByteLength,
} from './firebasePayload';

describe('firebasePayload - UTF-8 cap & newest-first pruning', () => {
  it('enforces <= 750,000 UTF-8 bytes even with multi-byte UTF-8 payloads', () => {
    const bigNote = '🔥'.repeat(800); // 4 UTF-8 bytes per char = 3,200 bytes per entry
    const oversizedState = {
      weights: Array.from({ length: 400 }, (_, i) => ({
        date: `2025-01-${String((i % 28) + 1).padStart(2, '0')}`,
        weightKg: 80 + i * 0.01,
        notes: bigNote,
      })),
      cardioSessions: Array.from({ length: 300 }, (_, i) => ({
        id: `c-${i}`,
        date: `2026-11-18T10:00:00Z`,
        type: 'running',
        name: i === 0 ? 'NEWEST_CARDIO' : `Cardio ${i}`,
        durationMinutes: 30,
        caloriesBurned: 300,
        notes: bigNote,
      })),
      completedWorkouts: Array.from({ length: 200 }, (_, i) => ({
        id: `w-${i}`,
        name: i === 0 ? 'NEWEST_WORKOUT' : `Workout ${i}`,
        startTime: '2026-11-18T10:00:00Z',
        endTime: '2026-11-18T11:00:00Z',
        durationSeconds: 3600,
        totalVolumeKg: 5000,
        exercises: [],
        notes: bigNote,
      })),
      loggedFoods: Array.from({ length: 400 }, (_, i) => ({
        id: `lf-${i}`,
        foodId: 'f-1',
        mealType: 'lunch',
        name: i === 0 ? 'NEWEST_FOOD' : `Food ${i}`,
        servingCount: 1,
        servingSize: 100,
        servingUnit: 'g',
        calories: 200,
        protein: 20,
        carbs: 20,
        fat: 5,
        loggedAt: '2026-11-18',
      })),
      sleepRecords: Array.from({ length: 200 }, (_, i) => ({
        id: `s-${i}`,
        date: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`,
        bedTime: '23:00',
        wakeTime: '07:00',
        durationMinutes: 480,
        qualityRating: 4,
        restfulness: 'good',
        notes: bigNote,
      })),
    };

    const payload = prepareFitnessStatePayload(oversizedState);
    const bytes = utf8ByteLength(payload);
    assert.ok(bytes <= 750_000, `Expected <= 750,000 UTF-8 bytes, got ${bytes}`);

    const parsed = JSON.parse(payload);
    // Newest-first arrays keep index 0 (newest)
    assert.equal(parsed.cardioSessions[0].name, 'NEWEST_CARDIO');
    assert.equal(parsed.completedWorkouts[0].name, 'NEWEST_WORKOUT');
    assert.equal(parsed.loggedFoods[0].name, 'NEWEST_FOOD');
    assert.equal(parsed.sleepRecords[0].id, 's-0');
    // Ascending weights keeps tail (newest)
    assert.equal(parsed.weights[parsed.weights.length - 1].weightKg, 80 + 399 * 0.01);
  });

  it('keeps small payloads unmodified', () => {
    const small = {
      weights: [{ date: '2026-11-18', weightKg: 78.5 }],
      cardioSessions: [],
      completedWorkouts: [],
      loggedFoods: [],
      sleepRecords: [],
    };
    const payload = prepareFitnessStatePayload(small);
    assert.deepEqual(JSON.parse(payload), small);
  });

  it('Scenario B: caps <= 750,000 UTF-8 bytes when retained Pass-4 entries have oversized multi-byte notes', () => {
    const bigNote = 'Reflexão 💪🔥 '.repeat(220); // ~3,300 UTF-8 bytes
    const oversizedNotesState = {
      profile: {
        name: 'Pedro',
        targets: { calories: 2200, proteinGrams: 170, carbsGrams: 220, fatGrams: 70, waterMl: 3000 },
      },
      weights: Array.from({ length: 200 }, (_, i) => ({
        date: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`,
        weightKg: 80 + i * 0.05,
        notes: bigNote,
      })),
      completedWorkouts: Array.from({ length: 50 }, (_, i) => ({
        id: `cw-${i}`,
        name: `Workout ${i}`,
        startTime: '2026-11-18T10:00:00Z',
        endTime: '2026-11-18T11:00:00Z',
        durationSeconds: 3600,
        totalVolumeKg: 4000,
        exercises: [],
        notes: bigNote,
      })),
      loggedFoods: Array.from({ length: 100 }, (_, i) => ({
        id: `lf-${i}`,
        foodId: 'f-1',
        mealType: 'lunch',
        name: `Refeição ${i} — ${bigNote}`,
        servingCount: 1,
        servingSize: 100,
        servingUnit: 'g',
        calories: 300,
        protein: 25,
        carbs: 30,
        fat: 8,
        loggedAt: '2026-11-18',
      })),
      cardioSessions: Array.from({ length: 60 }, (_, i) => ({
        id: `c-${i}`,
        date: '2026-11-18T08:00:00Z',
        type: 'running',
        durationMinutes: 30,
        caloriesBurned: 300,
        notes: bigNote,
      })),
      sleepRecords: Array.from({ length: 60 }, (_, i) => ({
        id: `sl-${i}`,
        date: '2026-11-18',
        bedTime: '23:00',
        wakeTime: '07:00',
        durationMinutes: 480,
        qualityRating: 4,
        restfulness: 'good',
        notes: bigNote,
      })),
      reflections: Array.from({ length: 100 }, (_, i) => ({
        id: `r-${i}`,
        date: '2026-11-18',
        type: 'evening',
        promptAnswers: { gratidão: bigNote },
        createdAt: '2026-11-18T21:00:00Z',
      })),
    };

    const payload = prepareFitnessStatePayload(oversizedNotesState);
    const bytes = utf8ByteLength(payload);
    assert.ok(bytes <= 750_000, `Scenario B exceeded 750,000 UTF-8 bytes: got ${bytes}`);

    const parsed = JSON.parse(payload);
    assert.equal(parsed.profile.name, 'Pedro');
    assert.ok(Array.isArray(parsed.weights));
  });

  it('Scenario C: caps <= 750,000 UTF-8 bytes when reflections alone exceed cap with multi-byte text', () => {
    const hugeReflection = 'Atenção plena e resiliência 🙏🔥 '.repeat(450); // ~17 KB UTF-8
    const reflectionHeavyState = {
      profile: { name: 'Pedro' },
      weights: [],
      cardioSessions: [],
      completedWorkouts: [],
      loggedFoods: [],
      sleepRecords: [],
      reflections: Array.from({ length: 60 }, (_, i) => ({
        id: `r-${i}`,
        date: '2026-11-18',
        type: 'freeform',
        promptAnswers: {},
        freeformContent: i === 0 ? `NEWEST_REFLECTION ${hugeReflection}` : hugeReflection,
        createdAt: '2026-11-18T21:00:00Z',
      })),
    };

    const payload = prepareFitnessStatePayload(reflectionHeavyState);
    const bytes = utf8ByteLength(payload);
    assert.ok(bytes <= 750_000, `Scenario C exceeded 750,000 UTF-8 bytes: got ${bytes}`);

    const parsed = JSON.parse(payload);
    assert.equal(parsed.profile.name, 'Pedro');
    assert.ok(Array.isArray(parsed.reflections));
    assert.ok(parsed.reflections[0].freeformContent.startsWith('NEWEST_REFLECTION'));
  });

  it('Scenario D: caps <= 750,000 UTF-8 bytes when custom foodLibrary (non-system IDs) exceeds cap', () => {
    const longDesc = 'Receita caseira com aveia, proteína e castanhas 🥣💪 '.repeat(110); // ~6 KB UTF-8
    const customFoodState = {
      profile: { name: 'Pedro' },
      weights: [],
      cardioSessions: [],
      completedWorkouts: [],
      loggedFoods: [],
      sleepRecords: [],
      foodLibrary: Array.from({ length: 150 }, (_, i) => ({
        id: `cf-${i}`,
        name: `Custom Food ${i} — ${longDesc}`,
        servingSize: 100,
        servingUnit: 'g',
        calories: 250,
        protein: 20,
        carbs: 25,
        fat: 8,
      })),
    };

    const payload = prepareFitnessStatePayload(customFoodState);
    const bytes = utf8ByteLength(payload);
    assert.ok(bytes <= 750_000, `Scenario D exceeded 750,000 UTF-8 bytes: got ${bytes}`);

    const parsed = JSON.parse(payload);
    assert.equal(parsed.profile.name, 'Pedro');
    assert.ok(Array.isArray(parsed.foodLibrary));
    assert.equal(parsed.foodLibrary[0].id, 'cf-0');
  });

  it('caps <= 750,000 UTF-8 bytes for 100 weights with 10 KB notes each and keeps newest tail', () => {
    const tenKbNote = 'A'.repeat(10_000);
    const state = {
      profile: { name: 'Pedro' },
      weights: Array.from({ length: 100 }, (_, i) => ({
        date: `2026-02-${String((i % 28) + 1).padStart(2, '0')}`,
        weightKg: 75 + i * 0.1,
        notes: tenKbNote,
      })),
    };

    const payload = prepareFitnessStatePayload(state);
    const bytes = utf8ByteLength(payload);
    assert.ok(bytes <= 750_000, `Expected <= 750,000 UTF-8 bytes, got ${bytes}`);

    const parsed = JSON.parse(payload);
    assert.equal(parsed.profile.name, 'Pedro');
    assert.ok(parsed.weights.length > 0);
    assert.equal(parsed.weights[parsed.weights.length - 1].weightKg, 75 + 99 * 0.1);
  });

  it('truncates a single 900 KB emoji note safely without lone UTF-16 surrogates', () => {
    const state = {
      profile: { name: 'Pedro' },
      reflections: [
        {
          id: 'r-single',
          date: '2026-11-18',
          type: 'freeform',
          promptAnswers: {},
          freeformContent: '🔥💪'.repeat(112_500), // 900,000 UTF-8 bytes
          createdAt: '2026-11-18T21:00:00Z',
        },
      ],
    };

    const payload = prepareFitnessStatePayload(state);
    const bytes = utf8ByteLength(payload);
    assert.ok(bytes <= 750_000, `Expected <= 750,000 UTF-8 bytes, got ${bytes}`);

    const parsed = JSON.parse(payload);
    assert.equal(parsed.profile.name, 'Pedro');
    const content = parsed.reflections[0].freeformContent as string;
    assert.ok(content.length > 0);
    const loneSurrogate = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
    assert.equal(loneSurrogate.test(content), false, 'Truncated string must not contain lone surrogates');
    assert.equal(loneSurrogate.test(payload), false, 'Serialized JSON must not contain lone surrogates');
  });

  it('handles undefined and null state inputs safely as valid JSON', () => {
    const fromUndefined = prepareFitnessStatePayload(undefined);
    assert.equal(fromUndefined, '{}');
    assert.deepEqual(JSON.parse(fromUndefined), {});

    const fromNull = prepareFitnessStatePayload(null);
    assert.equal(fromNull, '{}');
    assert.deepEqual(JSON.parse(fromNull), {});
  });

  it('respects explicit maxBytes argument even under extreme hydrationLogs or profile payloads', () => {
    const state = {
      profile: { name: 'Eunoia', dailyIntention: '🌱'.repeat(5000) },
      weights: Array.from({ length: 50 }, (_, i) => ({
        date: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`,
        weightKg: 78 + i * 0.1,
        notes: '🔥💪 '.repeat(300),
      })),
      hydrationLogs: Object.fromEntries(
        Array.from({ length: 1000 }, (_, i) => [`2026-01-${String(i).padStart(4, '0')}`, 2500])
      ),
    };
    const payload = prepareFitnessStatePayload(state, 10_000);
    const bytes = utf8ByteLength(payload);
    assert.ok(bytes <= 10_000, `Expected <= 10,000 UTF-8 bytes, got ${bytes}`);
    assert.doesNotThrow(() => JSON.parse(payload));
  });

  it('compresses large state losslessly with fflate gz:base64 and decodes both compressed and legacy plain JSON', () => {
    const richState = {
      profile: { name: 'Pedro', goal: 'fat_loss' },
      weights: Array.from({ length: 500 }, (_, i) => ({
        date: `2025-01-${String((i % 28) + 1).padStart(2, '0')}`,
        weightKg: 70 + (i % 5) * 0.2,
        notes: 'Morning scale weigh-in fasting',
      })),
    };
    const rawSize = utf8ByteLength(JSON.stringify(richState));
    const encoded = encodeFitnessStateForFirestore(richState);
    assert.ok(encoded.startsWith(GZIP_PAYLOAD_PREFIX));
    assert.ok(utf8ByteLength(encoded) < rawSize * 0.35, `Expected >65% compression, raw=${rawSize}, encoded=${utf8ByteLength(encoded)}`);
    const decoded = decodeFitnessStateFromFirestore(encoded);
    assert.deepEqual(decoded, richState);

    const legacyDecoded = decodeFitnessStateFromFirestore(JSON.stringify({ profile: { name: 'Legacy' } }));
    assert.equal(legacyDecoded.profile.name, 'Legacy');
  });
});
