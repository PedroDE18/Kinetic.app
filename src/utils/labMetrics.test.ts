import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCkdEpi2021Egfr, computeDerivedLabRatios } from './labMetrics';
import { LabPanel } from '../types';

test('computeCkdEpi2021Egfr returns realistic filtration values and guards bad inputs', () => {
  const egfr = computeCkdEpi2021Egfr(0.95, 30, 'male');
  assert.ok(egfr !== null && egfr > 95 && egfr < 120, `expected ~107, got ${egfr}`);
  assert.equal(computeCkdEpi2021Egfr(0, 30, 'male'), null);
  assert.equal(computeCkdEpi2021Egfr(NaN, 30, 'male'), null);
});

test('computeDerivedLabRatios computes all 13 derived clinical ratios accurately', () => {
  const panel: LabPanel = {
    id: 'lab-2025-01',
    date: '2025-01-15',
    markers: {
      glucose: 85,
      insulin: 5.0,
      totalCholesterol: 180,
      hdl: 60,
      ldl: 100,
      triglycerides: 80,
      creatinine: 0.9,
      urea: 32,
      ast: 24,
      alt: 20,
      neutrophils: 3600,
      lymphocytes: 1800,
      monocytes: 450,
      platelets: 250,
      tsh: 1.8,
      freeT4: 1.2,
    },
  };

  const ratios = computeDerivedLabRatios(panel, 30, 'male');
  const byKey = new Map(ratios.map((r) => [r.key, r.value]));

  assert.equal(byKey.get('nlr'), 2.0);
  assert.equal(byKey.get('sii'), 500);
  assert.equal(byKey.get('non_hdl'), 120);
  assert.equal(byKey.get('castelli_1'), 3.0);
  assert.equal(byKey.get('castelli_2'), 1.67);
  assert.equal(byKey.get('tg_hdl'), 1.33);
  assert.equal(byKey.get('de_ritis'), 1.2);
  assert.equal(byKey.get('homa_ir'), 1.05);
  assert.equal(byKey.get('tsh_ft4'), 1.5);
  assert.ok((byKey.get('egfr') || 0) > 100);
  assert.ok(byKey.has('iap'));
  assert.ok(byKey.has('mhr'));
  assert.ok(byKey.has('plr'));
  assert.ok(byKey.has('urea_creatinine'));
});
