import { test } from 'node:test';
import assert from 'node:assert';
import {
  computeDateRange,
  exchangeGarminApiKey,
  normalizeGarminPayloads,
  parseGarminHrZoneBounds,
  syncFromGarminPersonalApi,
} from './garminSync.js';

test('computeDateRange returns inclusive YYYY-MM-DD bounds', () => {
  const range = computeDateRange(14, new Date('2026-11-14T12:00:00Z'));
  assert.deepStrictEqual(range, {
    startDate: '2026-11-01',
    endDate: '2026-11-14',
  });
});

test('exchangeGarminApiKey parses both JSON access_token and plain-text JWT', async () => {
  const jsonFetch = (async () =>
    new Response(JSON.stringify({ access_token: 'jwt-from-json' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as unknown as typeof fetch;

  const t1 = await exchangeGarminApiKey('my-key', 'https://personal.connectapi.garmin.com', jsonFetch);
  assert.strictEqual(t1, 'jwt-from-json');

  const textFetch = (async () =>
    new Response('eyJhbGciOiJIUzI1NiJ9.payload.sig', {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    })) as unknown as typeof fetch;

  const t2 = await exchangeGarminApiKey('my-key', 'https://personal.connectapi.garmin.com', textFetch);
  assert.strictEqual(t2, 'eyJhbGciOiJIUzI1NiJ9.payload.sig');
});

test('normalizeGarminPayloads maps activities, weights (grams->kg), sleep, daily summaries, and HRV deterministically', () => {
  const payload = normalizeGarminPayloads(
    {
      activities: [
        {
          activityId: 9001,
          activityName: 'Morning Tempo Run',
          startTimeGMT: '2026-11-13T10:30:00.0',
          startTimeLocal: '2026-11-13T07:30:00.0',
          activityType: { typeKey: 'running' },
          distance: 10000,
          duration: 3000,
          elevationGain: 62.4,
          averageHR: 158,
          calories: 690,
        },
        {
          activityId: 9002,
          activityName: 'Upper Body Strength',
          startTimeGMT: '2026-11-14T11:00:00.0',
          activityType: { typeKey: 'strength_training' },
          duration: 2700,
          averageHR: 121,
          calories: 310,
        },
      ],
      weights: {
        dailyWeightSummaries: [
          {
            summaryDate: '2026-11-14',
            latestWeight: {
              samplePk: 1,
              calendarDate: '2026-11-14',
              weight: 78450,
              bodyFat: 14.8,
              sourceType: 'INDEX_S2_SMART_SCALE',
            },
          },
          {
            summaryDate: '2026-11-13',
            latestWeight: {
              samplePk: 2,
              calendarDate: '2026-11-13',
              weight: 999000, // absurd >350kg sensor noise must be dropped
            },
          },
        ],
      },
      sleep: [
        {
          dailySleepDTO: {
            calendarDate: '2026-11-14',
            sleepTimeSeconds: 27900,
            deepSleepSeconds: 5400,
            remSleepSeconds: 5400,
            sleepStartTimestampLocal: '2026-11-13T23:15:00.0',
            sleepEndTimestampLocal: '2026-11-14T07:00:00.0',
          },
          sleepScores: { overall: { value: 88 } },
        },
      ],
      dailySummaries: [
        {
          calendarDate: '2026-11-14',
          totalSteps: 11240,
          totalDistanceMeters: 8650,
          activeKilocalories: 620,
          bmrKilocalories: 1780,
          moderateIntensityDurationInSeconds: 1800,
          vigorousIntensityDurationInSeconds: 1200,
          restingHeartRate: 51,
        },
      ],
      hrv: {
        hrvSummaries: [{ calendarDate: '2026-11-14', lastNightAvg: 68 }],
      },
    },
    { startDate: '2026-11-01', endDate: '2026-11-14' },
    new Date('2026-11-14T15:00:00Z')
  );

  assert.strictEqual(payload.cardio.length, 1);
  assert.strictEqual(payload.cardio[0].id, 'garmin-cardio-9001');
  assert.strictEqual(payload.cardio[0].type, 'running');
  assert.strictEqual(payload.cardio[0].distanceKm, 10);
  assert.strictEqual(payload.cardio[0].durationMinutes, 50);
  assert.strictEqual(payload.cardio[0].avgPaceMinPerKm, '5:00');
  assert.strictEqual(payload.cardio[0].avgHeartRateBpm, 158);

  assert.strictEqual(payload.workouts.length, 1);
  assert.strictEqual(payload.workouts[0].id, 'garmin-workout-9002');
  assert.strictEqual(payload.workouts[0].durationSeconds, 2700);

  assert.strictEqual(payload.weights.length, 1);
  assert.strictEqual(payload.weights[0].weightKg, 78.45);
  assert.strictEqual(payload.weights[0].bodyFatPct, 14.8);

  assert.strictEqual(payload.sleep.length, 1);
  assert.strictEqual(payload.sleep[0].id, 'garmin-sleep-2026-11-14');
  assert.strictEqual(payload.sleep[0].bedTime, '23:15');
  assert.strictEqual(payload.sleep[0].wakeTime, '07:00');
  assert.strictEqual(payload.sleep[0].durationMinutes, 465);
  assert.strictEqual(payload.sleep[0].qualityRating, 5);
  assert.strictEqual(payload.sleep[0].restfulness, 'optimal');

  assert.strictEqual(payload.dailyMetrics.length, 1);
  assert.strictEqual(payload.dailyMetrics[0].steps, 11240);
  assert.strictEqual(payload.dailyMetrics[0].restingHeartRateBpm, 51);
  assert.strictEqual(payload.dailyMetrics[0].hrvSdnnMs, 68);
  assert.strictEqual(payload.dailyMetrics[0].exerciseMinutes, 50);
});

test('syncFromGarminPersonalApi falls back to dailySleep and tolerates missing HRV', async () => {
  const requestedUrls: string[] = [];
  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    requestedUrls.push(url);
    if (url.endsWith('/personalapitoken-service/personal-api/personal-api-key/token')) {
      assert.strictEqual(init?.headers && (init.headers as Record<string, string>).Authorization, 'ApiKey test-key');
      return new Response(JSON.stringify({ token: 'bearer-123' }), { status: 200 });
    }
    if (url.includes('/activitylist-service/activities/search/activities')) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (url.includes('/weight-service/weight/range/')) {
      return new Response(JSON.stringify({ dailyWeightSummaries: [] }), { status: 200 });
    }
    if (url.includes('/usersummary-service/v2/dailysummaries')) {
      return new Response(
        JSON.stringify({
          data: [
            {
              calendarDate: '2026-11-14',
              movement: { steps: { value: 7400, distanceInMeters: 5200 } },
              calories: { burnedActive: 320, burnedResting: 1850 },
              heartRate: { restingValue: 53 },
              intensityMinutes: { moderate: 22, vigorous: 8 },
            },
          ],
        }),
        { status: 200 }
      );
    }
    if (url.includes('/sleep-service/sleep/dailySleepSummariesByDate')) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (url.includes('/sleep-service/sleep/dailySleep?date=2026-11-14')) {
      return new Response(
        JSON.stringify({
          dailySleepDTO: {
            calendarDate: '2026-11-14',
            sleepTimeSeconds: 25200,
            sleepStartTimestampLocal: '2026-11-13T23:30:00.0',
            sleepEndTimestampLocal: '2026-11-14T06:30:00.0',
          },
        }),
        { status: 200 }
      );
    }
    if (url.includes('/hrv-service/hrv/daily/')) {
      return new Response('Not Found', { status: 404 });
    }
    return new Response(null, { status: 204 });
  }) as unknown as typeof fetch;

  const result = await syncFromGarminPersonalApi({
    apiKey: 'test-key',
    startDate: '2026-11-13',
    endDate: '2026-11-14',
    fetchFn: mockFetch,
  });

  assert.strictEqual(result.sleep.length, 1);
  assert.strictEqual(result.sleep[0].durationMinutes, 420);
  assert.strictEqual(result.dailyMetrics[0].steps, 7400);
  assert.strictEqual(result.dailyMetrics[0].restingHeartRateBpm, 53);
  assert.strictEqual(result.dailyMetrics[0].exerciseMinutes, 30);
  assert.ok(requestedUrls.some((u) => u.includes('/sleep-service/sleep/dailySleep?date=2026-11-14')));
});

test('syncFromGarminPersonalApi surfaces 401 authorization errors cleanly', async () => {
  const unauthFetch = (async () =>
    new Response(JSON.stringify({ error: 'Invalid API key' }), { status: 401 })) as unknown as typeof fetch;

  await assert.rejects(
    () =>
      syncFromGarminPersonalApi({
        apiKey: 'bad-key',
        startDate: '2026-11-13',
        endDate: '2026-11-14',
        fetchFn: unauthFetch,
      }),
    /Garmin token exchange failed \(401\)/
  );
});

test('parseGarminHrZoneBounds prefers RUNNING zones and computes Z1-Z5 ranges', () => {
  const bounds = parseGarminHrZoneBounds([
    { sport: 'DEFAULT', maxHeartRateUsed: 185, zone1Floor: 93, zone2Floor: 111, zone3Floor: 130, zone4Floor: 148, zone5Floor: 167 },
    { sport: 'RUNNING', maxHeartRateUsed: 190, zone1Floor: 100, zone2Floor: 120, zone3Floor: 145, zone4Floor: 162, zone5Floor: 176 },
  ]);
  assert.ok(bounds);
  assert.strictEqual(bounds.length, 5);
  assert.deepStrictEqual(bounds[1], { zone: 2, minBpm: 120, maxBpm: 144 });
  assert.deepStrictEqual(bounds[4], { zone: 5, minBpm: 176, maxBpm: 190 });
});

test('normalizeGarminPayloads extracts VO2max, Body Battery, Stress, Fitness Age, and daily_hr_stream HRR fallback', () => {
  const startMs = Date.parse('2026-11-14T10:00:00Z');
  const endMs = startMs + 30 * 60_000;
  const payload = normalizeGarminPayloads(
    {
      activities: [
        {
          activityId: 9101,
          activityName: 'Easy Z2 Run',
          startTimeGMT: '2026-11-14T10:00:00.0',
          activityType: { typeKey: 'running' },
          distance: 4500,
          duration: 1800,
          averageHR: 138,
          maxHR: 152,
          calories: 380,
        },
      ],
      dailySummaries: [{ calendarDate: '2026-11-14', restingHeartRate: 52 }],
      hrZones: [
        { sport: 'RUNNING', maxHeartRateUsed: 187, zone1Floor: 100, zone2Floor: 122, zone3Floor: 145, zone4Floor: 162, zone5Floor: 175 },
      ],
      vo2Max: [{ generic: { calendarDate: '2026-11-14', vo2MaxPreciseValue: 48.3 } }],
      bodyBattery: [{ date: '2026-11-14', bodyBatteryValuesArray: [[startMs, 82], [endMs, 41]] }],
      stress: [{ calendarDate: '2026-11-14', overallStressLevel: 29, maxStressLevel: 76 }],
      fitnessAge: { calendarDate: '2026-11-14', fitnessAge: 24.5 },
      dailyHeartRates: {
        '2026-11-14': {
          heartRateValues: [
            [endMs - 60_000, 149],
            [endMs, 151],
            [endMs + 120_000, 118],
            [endMs + 240_000, 96],
            [endMs + 360_000, 76],
            [endMs + 480_000, 61],
          ],
        },
      },
    },
    { startDate: '2026-11-14', endDate: '2026-11-14' },
    new Date('2026-11-14T15:00:00Z')
  );

  assert.strictEqual(payload.hrZoneBounds?.length, 5);
  assert.strictEqual(payload.cardio[0].hrr?.source, 'daily_hr_stream');
  assert.strictEqual(payload.cardio[0].hrr?.hrr120Bpm, 33);
  assert.strictEqual(payload.cardio[0].hrr?.minutesToBaseline, 8);
  assert.strictEqual(payload.dailyMetrics[0].vo2Max, 48.3);
  assert.strictEqual(payload.dailyMetrics[0].bodyBatteryMin, 41);
  assert.strictEqual(payload.dailyMetrics[0].bodyBatteryMax, 82);
  assert.strictEqual(payload.dailyMetrics[0].avgStressLevel, 29);
  assert.strictEqual(payload.dailyMetrics[0].maxStressLevel, 76);
  assert.strictEqual(payload.dailyMetrics[0].fitnessAge, 24.5);
});
