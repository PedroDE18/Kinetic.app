import { test } from 'node:test';
import assert from 'node:assert';
import { Encoder, Profile } from '@garmin/fitsdk';
import { zipSync } from 'fflate';
import { parseGarminFitBuffer } from './garminFitParser.js';

function writeFitMesg(encoder: Encoder, mesgNum: number, mesg: Record<string, unknown>) {
  // @garmin/fitsdk's Mesg interface is an empty marker type; runtime accepts full FIT field objects
  encoder.onMesg(mesgNum, mesg as Parameters<Encoder['onMesg']>[1]);
}

function buildRunFitBytes(withRecoveryEvent: boolean): Uint8Array {
  const encoder = new Encoder();
  const baseDate = new Date('2026-12-20T10:00:00Z');
  const ts = (offsetSec: number) => new Date(baseDate.getTime() + offsetSec * 1000);

  writeFitMesg(encoder, Profile.MesgNum.FILE_ID, {
    type: 'activity',
    manufacturer: 'garmin',
    product: 1,
    timeCreated: ts(0),
    serialNumber: 1234,
  });

  // 32 min run @ 10s intervals (192 records): steady Z2 (140 bpm, 2.5 m/s) + 3 min cooldown drop
  const totalSec = 32 * 60;
  for (let t = 0; t <= totalSec; t += 10) {
    const inCooldown = t > 29 * 60;
    const hr = inCooldown
      ? Math.round(55 + 100 * Math.exp(-(t - 29 * 60) / 140))
      : 140;
    const speed = inCooldown ? 0 : 2.5;
    writeFitMesg(encoder, Profile.MesgNum.RECORD, {
      timestamp: ts(t),
      heartRate: hr,
      speed,
      cadence: inCooldown ? 0 : 85, // single-foot -> 170 spm
    });
  }

  if (withRecoveryEvent) {
    writeFitMesg(encoder, Profile.MesgNum.EVENT, {
      timestamp: ts(totalSec + 120),
      event: 'recoveryHr',
      eventType: 'marker',
      data: 112,
    });
  }

  writeFitMesg(encoder, Profile.MesgNum.LAP, {
    timestamp: ts(totalSec),
    startTime: ts(0),
    totalElapsedTime: totalSec,
    totalTimerTime: totalSec,
    totalDistance: 29 * 60 * 2.5,
    avgHeartRate: 140,
    maxHeartRate: 155,
    avgSpeed: 2.5,
    intensity: 'active',
  });

  writeFitMesg(encoder, Profile.MesgNum.SESSION, {
    timestamp: ts(totalSec),
    startTime: ts(0),
    totalElapsedTime: totalSec,
    totalTimerTime: totalSec,
    totalDistance: 29 * 60 * 2.5,
    avgHeartRate: 140,
    maxHeartRate: 155,
    avgCadence: 85,
    totalTrainingEffect: 3.1,
    totalAnaerobicTrainingEffect: 0.4,
    sport: 'running',
  });

  return encoder.close();
}

function buildStrengthFitBytes(): Uint8Array {
  const encoder = new Encoder();
  const baseDate = new Date('2026-12-21T11:00:00Z');
  const ts = (offsetSec: number) => new Date(baseDate.getTime() + offsetSec * 1000);

  writeFitMesg(encoder, Profile.MesgNum.FILE_ID, {
    type: 'activity',
    manufacturer: 'garmin',
    product: 1,
    timeCreated: ts(0),
    serialNumber: 5678,
  });

  for (let t = 0; t <= 180; t += 10) {
    writeFitMesg(encoder, Profile.MesgNum.RECORD, {
      timestamp: ts(t),
      heartRate: t < 40 ? 132 : t < 130 ? 105 : 138,
    });
  }

  writeFitMesg(encoder, Profile.MesgNum.SET, {
    timestamp: ts(40),
    startTime: ts(0),
    duration: 40,
    repetitions: 10,
    weight: 60,
    setType: 'active',
    category: [0],
  });
  writeFitMesg(encoder, Profile.MesgNum.SET, {
    timestamp: ts(130),
    startTime: ts(40),
    duration: 90,
    setType: 'rest',
  });
  writeFitMesg(encoder, Profile.MesgNum.SET, {
    timestamp: ts(170),
    startTime: ts(130),
    duration: 40,
    repetitions: 8,
    weight: 62.5,
    setType: 'active',
    category: [0],
  });

  writeFitMesg(encoder, Profile.MesgNum.SESSION, {
    timestamp: ts(180),
    startTime: ts(0),
    totalElapsedTime: 180,
    totalTimerTime: 180,
    maxHeartRate: 142,
    sport: 'training',
    subSport: 'strengthTraining',
  });

  return encoder.close();
}

test('parseGarminFitBuffer decodes zipped cardio .FIT into zones, decoupling, best 20m, laps, and HRR', () => {
  const fitBytes = buildRunFitBytes(false);
  const zipped = zipSync({ '12345.fit': fitBytes });

  const parsed = parseGarminFitBuffer(zipped, {
    kind: 'cardio',
    cardioType: 'running',
    baselineHrBpm: 55,
    maxHrBpm: 185,
  });

  assert.ok(parsed);
  assert.strictEqual(parsed.maxHeartRateBpm, 155);
  assert.strictEqual(parsed.avgCadenceSpm, 170);
  assert.strictEqual(parsed.trainingEffectAerobic, 3.1);
  assert.strictEqual(parsed.trainingEffectAnaerobic, 0.4);
  assert.ok(parsed.zoneBreakdown && parsed.zoneBreakdown.length > 0);
  const z3 = parsed.zoneBreakdown.find((z) => z.zone === 3);
  assert.ok(z3 && z3.avgPaceSecPerKm === 400); // 140 bpm = 75.6% of 185 -> Z3, 2.5 m/s -> 400 s/km
  assert.ok(parsed.aerobicDecouplingPct !== undefined && Math.abs(parsed.aerobicDecouplingPct) <= 1);
  assert.strictEqual(parsed.best20MinPaceSecPerKm, 400);
  assert.strictEqual(parsed.laps?.length, 1);
  assert.strictEqual(parsed.hrr?.source, 'fit_cooldown');
  assert.ok(parsed.hrr?.hrr60Bpm && parsed.hrr.hrr60Bpm > 20);
});

test('parseGarminFitBuffer decodes strength .FIT sets, weights, rest duration, and per-set HR', () => {
  const fitBytes = buildStrengthFitBytes();
  const parsed = parseGarminFitBuffer(fitBytes, { kind: 'strength' });

  assert.ok(parsed);
  assert.strictEqual(parsed.activeTimeSeconds, 80);
  assert.strictEqual(parsed.restTimeSeconds, 90);
  assert.strictEqual(parsed.avgRestSeconds, 90);
  assert.strictEqual(parsed.garminSetsSummary?.length, 3);
  assert.strictEqual(parsed.garminSetsSummary?.[0].setType, 'active');
  assert.strictEqual(parsed.garminSetsSummary?.[0].reps, 10);
  assert.strictEqual(parsed.garminSetsSummary?.[0].weightKg, 60);
  assert.strictEqual(parsed.garminSetsSummary?.[0].avgHrBpm, 132);
  assert.strictEqual(parsed.garminSetsSummary?.[1].setType, 'rest');
  assert.strictEqual(parsed.garminSetsSummary?.[1].avgHrBpm, 105);
});
