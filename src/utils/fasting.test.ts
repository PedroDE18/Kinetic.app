import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FASTING_PROTOCOLS,
  DEFAULT_FASTING_CONFIG,
  sanitizeFastingConfig,
  sanitizeActiveFast,
  computeFastMetrics,
  completeFastSession,
  computeEatingWindow,
  formatFastDuration,
  computeFastingStats,
  computeFastingMetabolicState,
} from './fasting';

describe('Intermittent Fasting Engine (fasting.ts)', () => {
  it('exposes standard presets 12:12, 14:10, 16:8, 18:6, 20:4, and custom', () => {
    const ids = FASTING_PROTOCOLS.map((p) => p.id);
    assert.deepStrictEqual(ids, ['12:12', '14:10', '16:8', '18:6', '20:4', 'custom']);
  });

  it('sanitizes config and clamps extreme custom hours safely', () => {
    assert.deepStrictEqual(sanitizeFastingConfig(null), DEFAULT_FASTING_CONFIG);
    const custom = sanitizeFastingConfig({ protocol: 'custom', fastingHours: 19, eatingHours: 5 });
    assert.strictEqual(custom.protocol, 'custom');
    assert.strictEqual(custom.fastingHours, 19);
    assert.strictEqual(custom.eatingHours, 5);

    const clamped = sanitizeFastingConfig({ protocol: 'custom', fastingHours: 999, eatingHours: -4 });
    assert.strictEqual(clamped.fastingHours, 72);
    assert.strictEqual(clamped.eatingHours, 1);
  });

  it('computes reload-proof elapsedMs, remainingMs, overtimeMs, and progressPct', () => {
    const startMs = Date.parse('2026-11-17T00:00:00.000Z');
    const session = {
      id: 'af-1',
      protocol: '16:8' as const,
      targetDurationMinutes: 960,
      eatingWindowMinutes: 480,
      startedAt: new Date(startMs).toISOString(),
    };

    const half = computeFastMetrics(session, startMs + 8 * 3600_000)!;
    assert.strictEqual(half.elapsedMs, 8 * 3600_000);
    assert.strictEqual(half.remainingMs, 8 * 3600_000);
    assert.strictEqual(half.overtimeMs, 0);
    assert.strictEqual(half.progressPct, 50);
    assert.strictEqual(half.isTargetReached, false);

    const over = computeFastMetrics(session, startMs + 18 * 3600_000)!;
    assert.strictEqual(over.elapsedMs, 18 * 3600_000);
    assert.strictEqual(over.remainingMs, 0);
    assert.strictEqual(over.overtimeMs, 2 * 3600_000);
    assert.strictEqual(over.progressPct, 100);
    assert.strictEqual(over.isTargetReached, true);

    // Clock skew (now < startedAt) clamps elapsed to 0 cleanly
    const skewed = computeFastMetrics(session, startMs - 60_000)!;
    assert.strictEqual(skewed.elapsedMs, 0);
    assert.strictEqual(skewed.remainingMs, 16 * 3600_000);
    assert.strictEqual(computeFastMetrics(null), null);
  });

  it('completes fast as completed or ended_early accurately', () => {
    const session = {
      id: 'af-2',
      protocol: '16:8' as const,
      targetDurationMinutes: 960,
      eatingWindowMinutes: 480,
      startedAt: '2026-11-16T20:00:00.000Z',
    };

    const completed = completeFastSession(session, '2026-11-17T12:30:00.000Z');
    assert.strictEqual(completed.actualDurationMinutes, 990);
    assert.strictEqual(completed.completedTarget, true);
    assert.strictEqual(completed.status, 'completed');

    const early = completeFastSession(session, '2026-11-17T06:00:00.000Z');
    assert.strictEqual(early.actualDurationMinutes, 600);
    assert.strictEqual(early.completedTarget, false);
    assert.strictEqual(early.status, 'ended_early');
  });

  it('computes open and closed eating windows from latest fast', () => {
    const endedAt = '2026-11-17T12:00:00.000Z';
    const logs = [
      {
        id: 'fl-1',
        protocol: '16:8' as const,
        targetDurationMinutes: 960,
        startedAt: '2026-11-16T20:00:00.000Z',
        endedAt,
        actualDurationMinutes: 960,
        completedTarget: true,
        status: 'completed' as const,
      },
    ];
    const open = computeEatingWindow(DEFAULT_FASTING_CONFIG, logs, Date.parse(endedAt) + 2 * 3600_000);
    assert.strictEqual(open.isEatingWindowOpen, true);
    assert.strictEqual(open.remainingMs, 6 * 3600_000);

    const closed = computeEatingWindow(DEFAULT_FASTING_CONFIG, logs, Date.parse(endedAt) + 9 * 3600_000);
    assert.strictEqual(closed.isEatingWindowOpen, false);
    assert.strictEqual(closed.remainingMs, 0);
  });

  it('rejects corrupted, future, or stale activeFast payloads', () => {
    const now = Date.parse('2026-11-17T12:00:00.000Z');
    assert.strictEqual(sanitizeActiveFast(null, now), null);
    assert.strictEqual(sanitizeActiveFast({ startedAt: 'not-a-date', targetDurationMinutes: 960 }, now), null);
    assert.strictEqual(
      sanitizeActiveFast({ startedAt: '2026-11-18T12:00:00.000Z', targetDurationMinutes: 960 }, now),
      null
    );
    assert.strictEqual(
      sanitizeActiveFast({ startedAt: '2026-10-01T12:00:00.000Z', targetDurationMinutes: 960 }, now),
      null
    );
    const valid = sanitizeActiveFast(
      { id: 'af-ok', protocol: '18:6', startedAt: '2026-11-17T08:00:00.000Z', targetDurationMinutes: 1080, eatingWindowMinutes: 360 },
      now
    );
    assert.ok(valid);
    assert.strictEqual(valid.protocol, '18:6');
  });

  it('formats durations as HH:MM:SS and aggregates fasting stats', () => {
    assert.strictEqual(formatFastDuration(0), '00:00:00');
    assert.strictEqual(formatFastDuration(3661_000), '01:01:01');
    assert.strictEqual(formatFastDuration(-5000), '00:00:00');

    const stats = computeFastingStats([
      {
        id: '1',
        protocol: '16:8',
        targetDurationMinutes: 960,
        startedAt: '2026-11-15T20:00:00.000Z',
        endedAt: '2026-11-16T12:00:00.000Z',
        actualDurationMinutes: 960,
        completedTarget: true,
        status: 'completed',
      },
      {
        id: '2',
        protocol: '16:8',
        targetDurationMinutes: 960,
        startedAt: '2026-11-16T20:00:00.000Z',
        endedAt: '2026-11-17T08:00:00.000Z',
        actualDurationMinutes: 720,
        completedTarget: false,
        status: 'ended_early',
      },
    ]);
    assert.strictEqual(stats.totalFasts, 2);
    assert.strictEqual(stats.completedFasts, 1);
    assert.strictEqual(stats.completionRatePct, 50);
    assert.strictEqual(stats.avgDurationMinutes, 840);
    assert.strictEqual(stats.longestFastMinutes, 960);
  });

  it('computeFastingMetabolicState maps elapsed fasting hours across Cahill stages I..V', () => {
    const s1 = computeFastingMetabolicState(1.5 * 3600_000);
    assert.strictEqual(s1.stage, 'I');
    assert.ok(s1.exogenousGph > 0);

    const s2 = computeFastingMetabolicState(10 * 3600_000);
    assert.strictEqual(s2.stage, 'II');
    assert.ok(s2.glycogenGph > s2.gluconeogenesisGph);

    const s3 = computeFastingMetabolicState(22 * 3600_000);
    assert.strictEqual(s3.stage, 'III');
    assert.ok(s3.gluconeogenesisGph > s3.glycogenGph);

    const s4 = computeFastingMetabolicState(38 * 3600_000);
    assert.strictEqual(s4.stage, 'IV');

    const s5 = computeFastingMetabolicState(54 * 3600_000);
    assert.strictEqual(s5.stage, 'V');
    assert.ok(s5.markerXRatio > s4.markerXRatio);
  });
});
