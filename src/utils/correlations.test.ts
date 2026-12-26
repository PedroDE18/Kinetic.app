import test from 'node:test';
import assert from 'node:assert/strict';
import {
  benjaminiHochberg,
  buildDailyFeatureMatrixFromState,
  buildTargetTransforms,
  clusterCollinearFlags,
  fitStandardizedRidge,
  getActiveOverlapWindow,
  missingnessEffectSize,
  partitionActiveMissingness,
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

test('getActiveOverlapWindow and partitionActiveMissingness exclude pre-onboarding and >7d downtime gaps', () => {
  const rows: DailyFeatureRow[] = [];
  for (let d = 0; d < 60; d++) {
    const date = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
    // Target exists across all 60 days; feature starts at day 20, has a 14-day downtime (30..43), and sporadic 2-day lapse (50..51)
    let feat: number | null = null;
    if (d >= 20 && !(d >= 30 && d <= 43) && !(d === 50 || d === 51)) {
      feat = 1;
    }
    rows.push({ date, values: { feat, target: 70 + d * 0.1 } });
  }

  const overlap = getActiveOverlapWindow(rows, 'feat', 'target');
  assert.ok(overlap !== null);
  assert.equal(overlap!.startDate, '2026-01-21');
  assert.equal(overlap!.endDate, '2026-03-01');

  const part = partitionActiveMissingness(overlap!.rows, 'feat', 7);
  assert.equal(part.sporadicUnloggedDates.size, 2, 'only 2-day sporadic lapse should be kept');
  assert.equal(part.downtimeDaysExcluded, 14, '14-day downtime gap must be excluded');
});

test('buildTargetTransforms removes pure monotonic time drift from detrended residuals', () => {
  const rows: DailyFeatureRow[] = [];
  for (let d = 0; d < 50; d++) {
    const date = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
    rows.push({ date, values: { weightKg: 70 + d * 0.1 } }); // pure linear trend
  }
  const transforms = buildTargetTransforms(rows, 'weightKg', 14);
  for (let d = 14; d <= 35; d++) {
    const date = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
    assert.ok(Math.abs(transforms.detrended.get(date) || 0) < 1e-6, 'detrended interior of linear drift should be ~0');
  }
  assert.ok(transforms.delta1d.size >= 45);
  assert.ok(transforms.delta7d.size >= 30);
});

test('clusterCollinearFlags collapses perfectly collinear is_logged flags (|r| > 0.90) into a single bundle', () => {
  const pattern = [1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0];
  const indep = [0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1];
  const bundles = clusterCollinearFlags([
    { label: 'Logged: Duolingo', values: pattern, category: 'habits' },
    { label: 'Logged: Focused Movement', values: pattern, category: 'habits' },
    { label: 'Logged: Sleep', values: indep, category: 'biometrics' },
  ], 0.9);
  assert.equal(bundles.length, 2);
  const grouped = bundles.find((b) => b.members.length === 2);
  assert.ok(grouped !== undefined);
  assert.deepEqual(grouped!.members, ['Logged: Duolingo', 'Logged: Focused Movement']);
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

test('runThreeLayerCorrelationAnalysis v2 emits metadata, detects real local missingness, and flags extreme |d| > 2.5 artifacts', () => {
  const rows: DailyFeatureRow[] = [];
  for (let day = 0; day < 60; day++) {
    const date = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
    // Sporadic 1-day lapses inside active window (never >7d downtime)
    const medLogged = day % 3 !== 0;
    const sleepHours = medLogged ? 7.8 + (day % 2) * 0.3 : 5.6 + (day % 2) * 0.25;
    const mood = (medLogged ? 4.4 : 2.2) + (sleepHours - 7.0) * 0.4;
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
      { key: 'sleepHours', label: 'Sleep Hours', category: 'biometrics', isContinuous: true },
      { key: 'medA', label: 'Medication A', category: 'medications' },
    ],
    [{ key: 'mood', label: 'Mood Pleasantness', category: 'mood', isContinuous: true }]
  );

  assert.ok(insights.length > 0);
  for (const ins of insights) {
    assert.equal(ins.timeAdjusted, true);
    assert.ok(ins.activeWindowStart && ins.activeWindowEnd);
    assert.ok(ins.transform);
  }

  const miss = insights.find((i) => i.layer === 'missingness');
  assert.ok(miss, 'expected local missingness insight to be retained');
  assert.equal(miss!.possibleArtifact, true, 'extreme |d| > 2.5 must be flagged possibleArtifact');
  assert.equal(miss!.downtimeDaysExcluded, 0);

  const layers = new Set(insights.map((i) => i.layer));
  assert.ok(layers.has('univariate'));
  assert.ok(layers.has('multivariate_ridge'));
  assert.ok(layers.has('decision_tree'));
});

test('buildDailyFeatureMatrixFromState ingests lab biomarkers with >= 10 panels without zero-coercion', () => {
  const labPanels = Array.from({ length: 12 }, (_, i) => ({
    id: `p-${i}`,
    date: `202${Math.floor(i / 4)}-${String((i % 4) * 3 + 1).padStart(2, '0')}-15`,
    markers: { glucose: 85 + i, rareMarker: i === 0 ? 42 : NaN },
  }));
  const { features, targets, rows } = buildDailyFeatureMatrixFromState({}, labPanels);
  assert.ok(features.some((f) => f.key === 'lab_glucose' && f.category === 'labs'));
  assert.ok(targets.some((t) => t.key === 'lab_glucose' && t.category === 'labs'));
  assert.ok(!features.some((f) => f.key === 'lab_rareMarker'), 'sparse marker (<10) excluded from correlations');
  assert.equal(rows[1].values.lab_rareMarker, undefined, 'missing lab marker must never be coerced to 0');
});
