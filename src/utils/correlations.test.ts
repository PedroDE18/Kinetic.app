import test from 'node:test';
import assert from 'node:assert/strict';
import {
  benjaminiHochberg,
  fitStandardizedRidge,
  missingnessEffectSize,
  runThreeLayerCorrelationAnalysis,
  spearmanCorrelation,
  DailyFeatureRow,
} from './correlations';

test('spearmanCorrelation and benjaminiHochberg detect monotonic signals and control FDR', () => {
  const x = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const y = x.map((v) => v * 2 + 1);
  const res = spearmanCorrelation(x, y);
  assert.equal(res.rho, 1);
  assert.equal(res.pValue, 0);

  const q = benjaminiHochberg([0.001, 0.02, 0.5, 0.8]);
  assert.ok(q[0] < 0.01);
  assert.ok(q[1] < 0.05);
  assert.ok(q[2] > 0.5);
  assert.ok(q[0] <= q[1] && q[1] <= q[2] && q[2] <= q[3]);
});

test('missingnessEffectSize detects real mean shift between logged and unlogged days', () => {
  const logged = [4.5, 4.6, 4.4, 4.7, 4.5, 4.8];
  const missing = [2.1, 2.2, 2.0, 2.3, 2.1, 2.4];
  const eff = missingnessEffectSize(logged, missing);
  assert.ok(eff.cohensD > 5);
  assert.ok(eff.pValue < 0.001);
});

test('fitStandardizedRidge isolates true predictor while suppressing uncorrelated noise', () => {
  const X: number[][] = [];
  const y: number[] = [];
  for (let i = 0; i < 60; i++) {
    const x1 = Math.sin(i * 0.3);
    const x2 = Math.cos(i * 1.7);
    X.push([x1, x2]);
    y.push(3.0 * x1 + 0.05 * x2);
  }
  const ridge = fitStandardizedRidge(['trueSignal', 'noise'], X, y, 1.0);
  assert.ok(ridge !== null);
  const bTrue = ridge!.coefficients.find((c) => c.name === 'trueSignal')!.beta;
  const bNoise = ridge!.coefficients.find((c) => c.name === 'noise')!.beta;
  assert.ok(bTrue > 0.85, `expected strong beta for trueSignal, got ${bTrue}`);
  assert.ok(Math.abs(bNoise) < 0.15, `expected near-zero beta for noise, got ${bNoise}`);
});

test('runThreeLayerCorrelationAnalysis runs all 3 layers (BH-FDR, Ridge, CART TS-CV) on synthetic data', () => {
  const rows: DailyFeatureRow[] = [];
  for (let day = 0; day < 60; day++) {
    const date = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
    const medLogged = day % 3 !== 0; // missingness pattern
    const sleepHours = medLogged ? 7.8 + (day % 2) * 0.4 : 5.6 + (day % 2) * 0.3;
    const mood = (medLogged ? 4.3 : 2.3) + (sleepHours - 7.0) * 0.5;
    rows.push({
      date,
      values: {
        sleepHours,
        medA: medLogged ? 1 : null,
        mood,
      },
    });
  }

  const insights = runThreeLayerCorrelationAnalysis(
    rows,
    [
      { key: 'sleepHours', label: 'Sleep Hours', category: 'biometrics' },
      { key: 'medA', label: 'Medication A', category: 'medications' },
    ],
    [{ key: 'mood', label: 'Mood Pleasantness', category: 'mood' }]
  );

  const layers = new Set(insights.map((i) => i.layer));
  assert.ok(layers.has('univariate'), 'expected Layer 1 Spearman insight');
  assert.ok(layers.has('missingness'), 'expected Layer 1 Missingness Cohen d insight');
  assert.ok(layers.has('multivariate_ridge'), 'expected Layer 2 Ridge Regression insight');
  assert.ok(layers.has('decision_tree'), 'expected Layer 3 CART CV insight');

  const treeInsight = insights.find((i) => i.layer === 'decision_tree')!;
  assert.ok((treeInsight.cvBalancedAccuracy || 0) > 0.7, 'expected strong CV balanced accuracy');
});
