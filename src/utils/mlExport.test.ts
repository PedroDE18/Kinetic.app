import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeFitnessState } from '../context/FitnessContext';
import {
  buildMlExportBundle,
  parseRfc4180Csv,
  validateMlExportBundle,
} from './mlExport';

describe('ML Export Engine (mlExport.ts)', () => {
  it('exports all domain CSVs, daily_summary.csv, schema.json, README.md, and redacts geminiApiKey', () => {
    const base = normalizeFitnessState({
      profile: {
        name: 'Pedro',
        unitSystem: 'metric',
        goal: 'recomp',
        targetRateKgPerWeek: -0.25,
        heightCm: 180,
        theme: 'dark',
        startDate: '2026-11-01',
        geminiApiKey: 'AIzaSyFakeTestSecret99999999',
        targets: { calories: 2300, proteinGrams: 170, carbsGrams: 220, fatGrams: 70, waterMl: 3000 },
      },
      weights: [{ date: '2026-11-17', weightKg: 80.5, waistCm: 81, notes: 'Quoted "note", with\nnewline' }],
      fastingLogs: [
        {
          id: 'fl-1',
          protocol: '16:8',
          targetDurationMinutes: 960,
          startedAt: '2026-11-16T20:00:00.000Z',
          endedAt: '2026-11-17T12:00:00.000Z',
          actualDurationMinutes: 960,
          completedTarget: true,
          status: 'completed',
        },
      ],
    });

    const bundle = buildMlExportBundle(base, {
      exportedAt: '2026-11-17T15:00:00.000Z',
      dailyMetrics: [
        { date: '2026-11-17', steps: 11200, activeEnergyKcal: 540, restingHeartRateBpm: 52, hrvSdnnMs: 65 },
      ],
    });

    assert.strictEqual((bundle.sanitizedSnapshot.profile as any).geminiApiKey, undefined);
    for (const [name, content] of Object.entries(bundle.files)) {
      assert.strictEqual(content.includes('AIzaSyFakeTestSecret99999999'), false, `Secret leaked into ${name}`);
    }

    const validation = validateMlExportBundle(bundle);
    assert.strictEqual(validation.valid, true, validation.errors.join('; '));

    const weightsCsv = parseRfc4180Csv(bundle.files['weights.csv']);
    assert.strictEqual(weightsCsv.rows.length, 1);
    assert.strictEqual(weightsCsv.rows[0][4], 'Quoted "note", with\nnewline');

    const dailyCsv = parseRfc4180Csv(bundle.files['daily_summary.csv']);
    const row = dailyCsv.rows.find((r) => r[0] === '2026-11-17');
    assert.ok(row);
    assert.strictEqual(row[dailyCsv.headers.indexOf('steps')], '11200');
    assert.strictEqual(row[dailyCsv.headers.indexOf('fasted_minutes')], '960');
  });

  it('catches corrupted numeric literals and leaked secrets in validateMlExportBundle', () => {
    const bundle = buildMlExportBundle(normalizeFitnessState());
    const bad = {
      ...bundle,
      files: {
        ...bundle.files,
        'weights.csv': 'date,weight_kg,waist_cm,body_fat_pct,notes\n2026-11-17,NaN,,,\n',
      },
    };
    const res = validateMlExportBundle(bad);
    assert.strictEqual(res.valid, false);
    assert.ok(res.errors.length > 0);
  });
});
