import { test } from 'node:test';
import assert from 'node:assert';
import {
  classifyHrZone,
  computeAerobicDecoupling,
  computeBestSustainedEffort,
  computeHeartRateRecovery,
  computeZoneBreakdown,
  defaultHrZoneBounds,
  estimateCardioThresholds,
  formatPaceSec,
  speedMpsToPaceSecPerKm,
  type TelemetrySample,
} from './cardioPhysiology.js';
import type { CardioSession } from '../types.js';

function makeRunSamples(params: {
  startMs?: number;
  durationSec: number;
  hrFn: (tSec: number) => number;
  speedFn: (tSec: number) => number;
  cadenceFn?: (tSec: number) => number;
  stepSec?: number;
}): TelemetrySample[] {
  const start = params.startMs ?? Date.parse('2026-12-20T10:00:00Z');
  const step = params.stepSec ?? 1;
  const out: TelemetrySample[] = [];
  for (let t = 0; t < params.durationSec; t += step) {
    out.push({
      timestampMs: start + t * 1000,
      heartRateBpm: params.hrFn(t),
      speedMps: params.speedFn(t),
      cadenceSpm: params.cadenceFn ? params.cadenceFn(t) : 168,
    });
  }
  return out;
}

test('defaultHrZoneBounds, classifyHrZone, and pace formatters handle edge cases safely', () => {
  const bounds = defaultHrZoneBounds(190);
  assert.strictEqual(bounds.length, 5);
  assert.strictEqual(classifyHrZone(120, bounds), 2);
  assert.strictEqual(classifyHrZone(165, bounds), 4);
  assert.strictEqual(classifyHrZone(195, bounds), 5);
  assert.strictEqual(classifyHrZone(30, bounds), null);

  assert.strictEqual(speedMpsToPaceSecPerKm(2.5), 400); // 6:40/km
  assert.strictEqual(speedMpsToPaceSecPerKm(0.2), undefined); // stopped
  assert.strictEqual(formatPaceSec(400), '6:40');
  assert.strictEqual(formatPaceSec(undefined), '--');
});

test('computeZoneBreakdown filters paused samples when computing pace at zone', () => {
  const bounds = defaultHrZoneBounds(185);
  const samples = makeRunSamples({
    durationSec: 600,
    hrFn: (t) => (t < 400 ? 125 : 160), // Z2 then Z4
    speedFn: (t) => (t < 60 ? 0 : t < 400 ? 2.5 : 3.33), // First 60s stopped at traffic light
  });

  const breakdown = computeZoneBreakdown(samples, bounds, { minMovingSpeedMps: 0.8 });
  const z2 = breakdown.find((z) => z.zone === 2);
  const z4 = breakdown.find((z) => z.zone === 4);

  assert.ok(z2, 'expected Z2 bucket');
  assert.strictEqual(z2.seconds, 400); // includes stopped HR time
  assert.strictEqual(z2.avgPaceSecPerKm, 400); // 2.5 m/s -> 6:40/km (excludes 0 m/s pause!)
  assert.ok(z4, 'expected Z4 bucket');
  assert.strictEqual(z4.avgPaceSecPerKm, 300); // 3.33 m/s -> 5:00/km
});

test('computeAerobicDecoupling detects coupled runs vs cardiac drift', () => {
  // Coupled steady 40-min run (HR flat at 140, speed flat at 2.6 m/s)
  const coupled = makeRunSamples({
    durationSec: 40 * 60,
    hrFn: () => 140,
    speedFn: () => 2.6,
  });
  const resCoupled = computeAerobicDecoupling(coupled);
  assert.ok(resCoupled.aerobicDecouplingPct !== undefined);
  assert.ok(Math.abs(resCoupled.aerobicDecouplingPct) <= 0.5);
  assert.ok(resCoupled.efficiencyFactor && resCoupled.efficiencyFactor > 1.0);

  // Drifting 40-min run (HR climbs from 136 -> 160 at constant pace)
  const drifting = makeRunSamples({
    durationSec: 40 * 60,
    hrFn: (t) => 136 + (t / (40 * 60)) * 24,
    speedFn: () => 2.6,
  });
  const resDrift = computeAerobicDecoupling(drifting);
  assert.ok(resDrift.aerobicDecouplingPct !== undefined);
  assert.ok(resDrift.aerobicDecouplingPct > 5, `expected drift > 5%, got ${resDrift.aerobicDecouplingPct}`);

  // Short 15-min run only returns efficiencyFactor (no decoupling)
  const shortRun = makeRunSamples({ durationSec: 15 * 60, hrFn: () => 140, speedFn: () => 2.6 });
  const resShort = computeAerobicDecoupling(shortRun);
  assert.strictEqual(resShort.aerobicDecouplingPct, undefined);
  assert.ok(resShort.efficiencyFactor !== undefined);
});

test('computeBestSustainedEffort finds fastest 20-min window', () => {
  const samples = makeRunSamples({
    durationSec: 35 * 60,
    hrFn: (t) => (t >= 300 && t < 1500 ? 168 : 138),
    speedFn: (t) => (t >= 300 && t < 1500 ? 3.2 : 2.2),
  });
  const best20 = computeBestSustainedEffort(samples, 20);
  assert.ok(best20);
  assert.ok(Math.abs(best20.avgPaceSecPerKm - 313) <= 5);
  assert.ok(best20.avgHrBpm !== undefined && best20.avgHrBpm >= 165);
});

test('computeHeartRateRecovery supports fit_event, fit_cooldown (tau & time-to-baseline), interval_rest, and daily_hr_stream', () => {
  const startMs = Date.parse('2026-12-20T10:00:00Z');
  // 1. fit_event
  const evSamples = makeRunSamples({
    startMs,
    durationSec: 180,
    hrFn: () => 170,
    speedFn: () => 3.0,
  });
  const hrrEvent = computeHeartRateRecovery({
    samples: evSamples,
    nativeRecoveryHrBpm: 132,
    baselineHrBpm: 54,
  });
  assert.strictEqual(hrrEvent?.source, 'fit_event');
  assert.strictEqual(hrrEvent?.confidence, 'high');
  assert.strictEqual(hrrEvent?.hrr120Bpm, 38);
  assert.strictEqual(hrrEvent?.recoveryRateBpmPerMin, 19);

  // 2. fit_cooldown with exponential decay: HR(t) = 55 + 115 * exp(-t / 150)
  const coolSamples = makeRunSamples({
    startMs,
    durationSec: 600,
    hrFn: (t) => (t < 240 ? 170 : 55 + 115 * Math.exp(-(t - 240) / 150)),
    speedFn: (t) => (t < 240 ? 3.2 : 0),
  });
  const hrrCool = computeHeartRateRecovery({
    samples: coolSamples,
    baselineHrBpm: 55,
    maxHrBpm: 188,
  });
  assert.strictEqual(hrrCool?.source, 'fit_cooldown');
  assert.strictEqual(hrrCool?.confidence, 'high');
  assert.ok(hrrCool?.hrr60Bpm && hrrCool.hrr60Bpm >= 35 && hrrCool.hrr60Bpm <= 42);
  assert.ok(hrrCool?.hrr120Bpm && hrrCool.hrr120Bpm >= 60 && hrrCool.hrr120Bpm <= 68);
  assert.ok(hrrCool?.tauSeconds && Math.abs(hrrCool.tauSeconds - 150) <= 20);
  assert.ok(hrrCool?.fitR2 && hrrCool.fitR2 > 0.95);
  assert.ok(hrrCool?.minutesToBaseline && hrrCool.minutesToBaseline > 4 && hrrCool.minutesToBaseline < 8);

  // 3. interval_rest
  const hrrRest = computeHeartRateRecovery({
    laps: [
      { index: 1, durationSeconds: 180, maxHrBpm: 174, avgHrBpm: 165, intensity: 'active' },
      { index: 2, durationSeconds: 120, avgHrBpm: 142, intensity: 'rest' },
    ],
  });
  assert.strictEqual(hrrRest?.source, 'interval_rest');
  assert.strictEqual(hrrRest?.confidence, 'medium');
  assert.strictEqual(hrrRest?.hrr120Bpm, 32);

  // 4. daily_hr_stream (~2 min epoch sampling after Stop)
  const endMs = startMs + 30 * 60_000;
  const dailyHrPoints: Array<[number, number]> = [
    [endMs - 120_000, 158],
    [endMs, 162],
    [endMs + 120_000, 126],
    [endMs + 240_000, 102],
    [endMs + 360_000, 86],
    [endMs + 480_000, 74],
    [endMs + 600_000, 62],
  ];
  const hrrStream = computeHeartRateRecovery({
    dailyHrPoints,
    endTimeMs: endMs,
    baselineHrBpm: 54,
  });
  assert.strictEqual(hrrStream?.source, 'daily_hr_stream');
  assert.strictEqual(hrrStream?.confidence, 'low');
  assert.strictEqual(hrrStream?.hrr120Bpm, 36);
  assert.strictEqual(hrrStream?.minutesToBaseline, 10);
});

test('estimateCardioThresholds aggregates Pace@Zone, LT1 (coupled run), LT2 (best 30m), and HRR summary', () => {
  const sessions: CardioSession[] = [
    {
      id: 'r1',
      type: 'running',
      date: '2026-12-01T10:00:00Z',
      durationMinutes: 40,
      distanceKm: 6.2,
      avgPaceSecPerKm: 387,
      avgHeartRateBpm: 141,
      caloriesBurned: 420,
      aerobicDecouplingPct: 2.1,
      zoneBreakdown: [
        { zone: 2, seconds: 1800, avgPaceSecPerKm: 390, avgHrBpm: 139, sampleCount: 1800 },
        { zone: 3, seconds: 600, avgPaceSecPerKm: 360, avgHrBpm: 150, sampleCount: 600 },
      ],
      hrr: {
        peakHrBpm: 158,
        hrr60Bpm: 28,
        hrr120Bpm: 44,
        recoveryRateBpmPerMin: 22,
        minutesToBaseline: 7.2,
        source: 'fit_cooldown',
        confidence: 'high',
      },
    },
    {
      id: 'r2',
      type: 'running',
      date: '2026-12-10T10:00:00Z',
      durationMinutes: 35,
      distanceKm: 6.5,
      avgPaceSecPerKm: 323,
      avgHeartRateBpm: 168,
      caloriesBurned: 460,
      best30MinPaceSecPerKm: 318,
      best30MinHrBpm: 171,
      zoneBreakdown: [
        { zone: 2, seconds: 600, avgPaceSecPerKm: 372, avgHrBpm: 138, sampleCount: 600 },
        { zone: 4, seconds: 1500, avgPaceSecPerKm: 315, avgHrBpm: 171, sampleCount: 1500 },
      ],
      hrr: {
        peakHrBpm: 178,
        hrr60Bpm: 34,
        hrr120Bpm: 50,
        recoveryRateBpmPerMin: 25,
        minutesToBaseline: 6.5,
        source: 'fit_event',
        confidence: 'high',
      },
    },
  ];

  const summary = estimateCardioThresholds(sessions, { modality: 'running' });
  assert.strictEqual(summary.totalZoneSeconds, 4500);
  const z2 = summary.zoneAggregates.find((z) => z.zone === 2)!;
  assert.strictEqual(z2.totalSeconds, 2400);
  assert.ok(z2.avgPaceSecPerKm && z2.avgPaceSecPerKm >= 384 && z2.avgPaceSecPerKm <= 387);
  assert.strictEqual(summary.lt1?.hrBpm, 141);
  assert.strictEqual(summary.lt2?.hrBpm, 171);
  assert.strictEqual(summary.lt2?.paceSecPerKm, 318);
  assert.strictEqual(summary.hrrSummary.avgHrr60Bpm, 31);
  assert.strictEqual(summary.hrrSummary.bestHrr60Bpm, 34);
  assert.strictEqual(summary.hrrSummary.highConfidenceCount, 2);
  assert.strictEqual(summary.z2PaceTrend.length, 2);
});
