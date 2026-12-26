import type { FitnessState } from '../context/FitnessContext';
import { LabPanel, VerifiedCorrelationInsight } from '../types';
import { resolveMoodCoordinates } from './moodTaxonomy';
import { getBiomarkerLabel } from './labMetrics';

export type InsightTransform = 'raw' | 'detrended' | 'delta_1d' | 'delta_7d';

export interface DailyFeatureRow {
  date: string; // YYYY-MM-DD
  values: Record<string, number | null | undefined>;
}

export interface FeatureSpec {
  key: string;
  label: string;
  category: VerifiedCorrelationInsight['category'];
  isContinuous?: boolean;
}

export interface CorrelationAnalysisConfig {
  fdrAlpha?: number; // default 0.10
  minUnivariateN?: number; // default 10
  minMissingGroupN?: number; // default 4
  maxSporadicGapDays?: number; // default 7 (longer runs treated as downtime, excluded)
  detrendWindowDays?: number; // default 14 (+/- 14d rolling baseline)
  minRidgeN?: number; // default 30
  ridgeLambda?: number; // default 1.5
  minRidgeAbsBeta?: number; // default 0.18
  collinearityThreshold?: number; // default 0.90
  artifactCohensDThreshold?: number; // default 2.5
  artifactBetaThreshold?: number; // default 1.5
  minTreeN?: number; // default 40
  treeMaxDepth?: number; // default 3
  treeMinLeaf?: number; // default 7
  treeMinLiftOverBaseline?: number; // default 0.03
}

const DEFAULT_CONFIG: Required<CorrelationAnalysisConfig> = {
  fdrAlpha: 0.1,
  minUnivariateN: 10,
  minMissingGroupN: 4,
  maxSporadicGapDays: 7,
  detrendWindowDays: 14,
  minRidgeN: 30,
  ridgeLambda: 1.5,
  minRidgeAbsBeta: 0.18,
  collinearityThreshold: 0.9,
  artifactCohensDThreshold: 2.5,
  artifactBetaThreshold: 1.5,
  minTreeN: 40,
  treeMaxDepth: 3,
  treeMinLeaf: 7,
  treeMinLiftOverBaseline: 0.03,
};

/* =========================================================================
   NUMERICAL & CALENDAR HELPERS (ZERO EXTERNAL DEPENDENCIES)
   ========================================================================= */

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

export function twoTailedNormalPValue(z: number): number {
  if (!Number.isFinite(z)) return 1;
  const p = 1 - erf(Math.abs(z) / Math.SQRT2);
  return Math.max(0, Math.min(1, p));
}

function dateToDayNumber(dateStr: string): number {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000);
}

function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < xs.length; i++) s += xs[i];
  return s / xs.length;
}

function sampleVariance(xs: number[], m = mean(xs)): number {
  if (xs.length < 2) return 0;
  let ss = 0;
  for (let i = 0; i < xs.length; i++) {
    const d = xs[i] - m;
    ss += d * d;
  }
  return ss / (xs.length - 1);
}

function fractionalRanks(values: number[]): number[] {
  const indexed = values.map((v, idx) => ({ v, idx })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(values.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) {
      j++;
    }
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[indexed[k].idx] = avgRank;
    i = j + 1;
  }
  return ranks;
}

export function pearsonCorrelation(x: number[], y: number[]): number {
  const n = x.length;
  if (n < 3) return 0;
  const mx = mean(x);
  const my = mean(y);
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  if (denom <= 1e-12) return 0;
  return Math.max(-1, Math.min(1, num / denom));
}

export function spearmanCorrelation(x: number[], y: number[]): { rho: number; pValue: number } {
  const n = x.length;
  if (n < 5) return { rho: 0, pValue: 1 };
  const rx = fractionalRanks(x);
  const ry = fractionalRanks(y);
  const rho = pearsonCorrelation(rx, ry);
  if (Math.abs(rho) >= 0.999999) return { rho: Math.sign(rho), pValue: 0 };
  const tStat = rho * Math.sqrt((n - 2) / Math.max(1e-12, 1 - rho * rho));
  const df = Math.max(1, n - 2);
  const zApprox = tStat * Math.sqrt(df / (df + (tStat * tStat) / 4));
  return { rho, pValue: twoTailedNormalPValue(zApprox) };
}

export function missingnessEffectSize(
  loggedY: number[],
  missingY: number[]
): { cohensD: number; pValue: number; diffMean: number } {
  const n1 = loggedY.length;
  const n2 = missingY.length;
  if (n1 < 3 || n2 < 3) return { cohensD: 0, pValue: 1, diffMean: 0 };
  const m1 = mean(loggedY);
  const m2 = mean(missingY);
  const v1 = sampleVariance(loggedY, m1);
  const v2 = sampleVariance(missingY, m2);
  const pooledVar = ((n1 - 1) * v1 + (n2 - 1) * v2) / Math.max(1, n1 + n2 - 2);
  const pooledSd = Math.sqrt(pooledVar);
  const diffMean = m1 - m2;
  if (pooledSd <= 1e-12) return { cohensD: 0, pValue: 1, diffMean };
  const cohensD = diffMean / pooledSd;
  const se = Math.sqrt(v1 / n1 + v2 / n2);
  const tStat = se > 1e-12 ? diffMean / se : 0;
  return { cohensD, pValue: twoTailedNormalPValue(tStat), diffMean };
}

export function benjaminiHochberg(pValues: number[]): number[] {
  const m = pValues.length;
  if (m === 0) return [];
  const indexed = pValues
    .map((p, idx) => ({ p: Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 1, idx }))
    .sort((a, b) => a.p - b.p);
  const qRaw = new Array<number>(m);
  for (let i = 0; i < m; i++) qRaw[i] = (indexed[i].p * m) / (i + 1);
  for (let i = m - 2; i >= 0; i--) qRaw[i] = Math.min(qRaw[i], qRaw[i + 1]);
  const result = new Array<number>(m);
  for (let i = 0; i < m; i++) result[indexed[i].idx] = Math.min(1, qRaw[i]);
  return result;
}

/* =========================================================================
   ACTIVE-WINDOW SCOPING & LOCAL MISSINGNESS BASELINE (v2)
   ========================================================================= */

export interface ActiveOverlapWindow {
  startDate: string;
  endDate: string;
  rows: DailyFeatureRow[];
}

function isObserved(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Restricts (feature, target) strictly to the overlapping date interval where
 * BOTH trackers have started and not yet been formally discontinued.
 */
export function getActiveOverlapWindow(
  sortedRows: DailyFeatureRow[],
  featureKey: string,
  targetKey: string
): ActiveOverlapWindow | null {
  let featFirst = '';
  let featLast = '';
  let targFirst = '';
  let targLast = '';

  for (const r of sortedRows) {
    if (isObserved(r.values[featureKey])) {
      if (!featFirst) featFirst = r.date;
      featLast = r.date;
    }
    if (isObserved(r.values[targetKey])) {
      if (!targFirst) targFirst = r.date;
      targLast = r.date;
    }
  }

  if (!featFirst || !targFirst) return null;
  const startDate = featFirst > targFirst ? featFirst : targFirst;
  const endDate = featLast < targLast ? featLast : targLast;
  if (startDate > endDate) return null;

  const rows = sortedRows.filter((r) => r.date >= startDate && r.date <= endDate);
  return { startDate, endDate, rows };
}

/**
 * Distinguishes sporadic lapses (<= maxSporadicGapDays consecutive unlogged days)
 * from long multi-week tracker/app downtime gaps (> maxSporadicGapDays), which are excluded.
 */
export function partitionActiveMissingness(
  overlapRows: DailyFeatureRow[],
  featureKey: string,
  maxSporadicGapDays: number = 7
): {
  loggedDates: Set<string>;
  sporadicUnloggedDates: Set<string>;
  downtimeDaysExcluded: number;
} {
  const loggedDates = new Set<string>();
  const sporadicUnloggedDates = new Set<string>();
  let downtimeDaysExcluded = 0;

  let lastLoggedDayNum: number | null = null;
  const observedDayNums: number[] = [];
  for (const r of overlapRows) {
    if (isObserved(r.values[featureKey])) {
      loggedDates.add(r.date);
      observedDayNums.push(dateToDayNumber(r.date));
    }
  }

  // Build quick nearest-logged lookup inside the overlap window
  let obsIdx = 0;
  for (const r of overlapRows) {
    if (isObserved(r.values[featureKey])) {
      lastLoggedDayNum = dateToDayNumber(r.date);
      while (obsIdx < observedDayNums.length && observedDayNums[obsIdx] <= lastLoggedDayNum) {
        obsIdx++;
      }
      continue;
    }
    const dayNum = dateToDayNumber(r.date);
    const prevGap = lastLoggedDayNum !== null ? dayNum - lastLoggedDayNum : Infinity;
    const nextLoggedDayNum = obsIdx < observedDayNums.length ? observedDayNums[obsIdx] : Infinity;
    const nextGap = nextLoggedDayNum - dayNum;

    // Total uninterrupted span between surrounding logged dates
    const spanGap =
      Number.isFinite(prevGap) && Number.isFinite(nextGap) ? prevGap + nextGap - 1 : Infinity;

    if (spanGap <= maxSporadicGapDays) {
      sporadicUnloggedDates.add(r.date);
    } else {
      downtimeDaysExcluded++;
    }
  }

  return { loggedDates, sporadicUnloggedDates, downtimeDaysExcluded };
}

/* =========================================================================
   DETRENDING & DELTA TRANSFORMS (v2)
   ========================================================================= */

/** Linear OLS residualization: removes monotonic background drift from sparse series. */
function olsLinearResiduals(dates: number[], values: number[]): number[] {
  const n = values.length;
  if (n < 3) return values.map(() => 0);
  const mx = mean(dates);
  const my = mean(values);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = dates[i] - mx;
    num += dx * (values[i] - my);
    den += dx * dx;
  }
  const slope = den > 1e-12 ? num / den : 0;
  return values.map((y, i) => y - (my + slope * (dates[i] - mx)));
}

export interface TargetTransformSeries {
  detrended: Map<string, number>;
  delta1d: Map<string, number>;
  delta7d: Map<string, number>;
}

/**
 * Produces detrended rolling-residual, delta_1d, and delta_7d target series.
 * Missing observations are kept absent (never coerced to 0).
 */
export function buildTargetTransforms(
  sortedRows: DailyFeatureRow[],
  targetKey: string,
  detrendWindowDays: number = 14
): TargetTransformSeries {
  const obs: Array<{ date: string; dayNum: number; value: number }> = [];
  for (const r of sortedRows) {
    const v = r.values[targetKey];
    if (isObserved(v)) {
      obs.push({ date: r.date, dayNum: dateToDayNumber(r.date), value: v });
    }
  }

  const detrended = new Map<string, number>();
  const delta1d = new Map<string, number>();
  const delta7d = new Map<string, number>();
  if (obs.length < 3) return { detrended, delta1d, delta7d };

  const linearResids = olsLinearResiduals(
    obs.map((o) => o.dayNum),
    obs.map((o) => o.value)
  );

  // 1. Detrended rolling residual (subtract centered +/- windowDays rolling mean, fallback linear OLS)
  for (let i = 0; i < obs.length; i++) {
    const t = obs[i].dayNum;
    const neighbors: number[] = [];
    for (let j = 0; j < obs.length; j++) {
      if (Math.abs(obs[j].dayNum - t) <= detrendWindowDays) {
        neighbors.push(obs[j].value);
      }
    }
    if (neighbors.length >= 3) {
      detrended.set(obs[i].date, obs[i].value - mean(neighbors));
    } else {
      detrended.set(obs[i].date, linearResids[i]);
    }
  }

  // 2. 1-day delta (only when calendar gap <= 2 days)
  for (let i = 1; i < obs.length; i++) {
    if (obs[i].dayNum - obs[i - 1].dayNum <= 2) {
      delta1d.set(obs[i].date, obs[i].value - obs[i - 1].value);
    }
  }

  // 3. 7-day rolling delta: mean(t..t+6) - mean(t-7..t-1)
  for (let i = 0; i < obs.length; i++) {
    const t = obs[i].dayNum;
    const prevVals: number[] = [];
    const currVals: number[] = [];
    for (let j = 0; j < obs.length; j++) {
      const d = obs[j].dayNum - t;
      if (d >= -7 && d <= -1) prevVals.push(obs[j].value);
      else if (d >= 0 && d <= 6) currVals.push(obs[j].value);
    }
    if (prevVals.length >= 2 && currVals.length >= 2) {
      delta7d.set(obs[i].date, mean(currVals) - mean(prevVals));
    }
  }

  return { detrended, delta1d, delta7d };
}

/* =========================================================================
   COLLINEARITY CLUSTERING FOR BINARY `is_logged` FLAGS (v2)
   ========================================================================= */

export interface CollinearityBundle {
  label: string;
  members: string[];
  values: number[];
  category: VerifiedCorrelationInsight['category'];
}

export function clusterCollinearFlags(
  flags: Array<{ label: string; values: number[]; category: VerifiedCorrelationInsight['category'] }>,
  threshold: number = 0.9
): CollinearityBundle[] {
  const m = flags.length;
  if (m === 0) return [];

  const parent = Array.from({ length: m }, (_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  for (let i = 0; i < m; i++) {
    for (let j = i + 1; j < m; j++) {
      const r = Math.abs(pearsonCorrelation(flags[i].values, flags[j].values));
      if (r >= threshold) union(i, j);
    }
  }

  const groups = new Map<number, number[]>();
  for (let i = 0; i < m; i++) {
    const r = find(i);
    const list = groups.get(r) || [];
    list.push(i);
    groups.set(r, list);
  }

  const bundles: CollinearityBundle[] = [];
  for (const idxs of groups.values()) {
    if (idxs.length === 1) {
      const f = flags[idxs[0]];
      bundles.push({
        label: f.label,
        members: [f.label],
        values: f.values,
        category: f.category,
      });
    } else {
      const members = idxs.map((i) => flags[i].label);
      const n = flags[idxs[0]].values.length;
      const avgVals = new Array<number>(n);
      for (let row = 0; row < n; row++) {
        let sum = 0;
        for (const i of idxs) sum += flags[i].values[row];
        avgVals[row] = sum / idxs.length;
      }
      bundles.push({
        label: `Adherence bundle (${members.length} flags)`,
        members,
        values: avgVals,
        category: flags[idxs[0]].category,
      });
    }
  }

  return bundles;
}

/* =========================================================================
   LAYER 2: TIME- & PERIOD-CONTROLLED MULTIVARIATE RIDGE REGRESSION (v2)
   ========================================================================= */

function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(M[r][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = r;
      }
    }
    if (maxVal < 1e-10) return null;
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const pivot = M[col][col];
    for (let j = col; j <= n; j++) M[col][j] /= pivot;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      if (factor === 0) continue;
      for (let j = col; j <= n; j++) M[r][j] -= factor * M[col][j];
    }
  }
  return M.map((row) => row[n]);
}

export interface RidgeResult {
  coefficients: Array<{ name: string; beta: number }>;
  r2: number;
  n: number;
}

export function fitStandardizedRidge(
  featureNames: string[],
  XRaw: number[][],
  yRaw: number[],
  lambda: number = 1.5
): RidgeResult | null {
  const n = yRaw.length;
  const p = featureNames.length;
  if (n < 10 || p === 0) return null;

  const yMean = mean(yRaw);
  const ySd = Math.sqrt(sampleVariance(yRaw, yMean));
  if (ySd < 1e-9) return null;
  const y = yRaw.map((v) => (v - yMean) / ySd);

  const activeCols: number[] = [];
  const XStdCols: number[][] = [];
  for (let j = 0; j < p; j++) {
    const col = XRaw.map((row) => row[j]);
    const cm = mean(col);
    const csd = Math.sqrt(sampleVariance(col, cm));
    if (csd < 1e-9) continue;
    activeCols.push(j);
    XStdCols.push(col.map((v) => (v - cm) / csd));
  }

  const k = activeCols.length;
  if (k === 0) return null;

  const XtX: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const Xty: number[] = new Array<number>(k).fill(0);

  for (let a = 0; a < k; a++) {
    for (let b = a; b < k; b++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += XStdCols[a][i] * XStdCols[b][i];
      XtX[a][b] = s + (a === b ? lambda : 0);
      XtX[b][a] = XtX[a][b];
    }
    let sy = 0;
    for (let i = 0; i < n; i++) sy += XStdCols[a][i] * y[i];
    Xty[a] = sy;
  }

  const betas = solveLinearSystem(XtX, Xty);
  if (!betas) return null;

  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    let pred = 0;
    for (let a = 0; a < k; a++) pred += XStdCols[a][i] * betas[a];
    ssRes += (y[i] - pred) ** 2;
    ssTot += y[i] * y[i];
  }
  const r2 = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 0;

  return {
    coefficients: activeCols.map((origIdx, a) => ({
      name: featureNames[origIdx],
      beta: betas[a],
    })),
    r2,
    n,
  };
}

/* =========================================================================
   LAYER 3: SHALLOW CART DECISION TREE CLASSIFIER (NATIVE MISSINGNESS + TS-CV)
   ========================================================================= */

interface TreeNode {
  isLeaf: boolean;
  prediction: 0 | 1;
  positiveRate: number;
  count: number;
  featureIndex?: number;
  featureName?: string;
  splitKind?: 'missing' | 'threshold';
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
}

function giniImpurity(labels: Array<0 | 1>): number {
  const n = labels.length;
  if (n === 0) return 0;
  let pos = 0;
  for (let i = 0; i < n; i++) pos += labels[i];
  const p = pos / n;
  return 1 - p * p - (1 - p) * (1 - p);
}

function buildCartTree(
  X: Array<Array<number | null>>,
  y: Array<0 | 1>,
  featureNames: string[],
  depth: number,
  maxDepth: number,
  minLeaf: number
): TreeNode {
  const n = y.length;
  const posCount = y.reduce<number>((s, v) => s + v, 0);
  const positiveRate = n > 0 ? posCount / n : 0;
  const prediction: 0 | 1 = positiveRate >= 0.5 ? 1 : 0;

  if (depth >= maxDepth || n < minLeaf * 2 || posCount === 0 || posCount === n) {
    return { isLeaf: true, prediction, positiveRate, count: n };
  }

  const parentGini = giniImpurity(y);
  let bestGain = 1e-4;
  let bestSplit: {
    featureIndex: number;
    splitKind: 'missing' | 'threshold';
    threshold?: number;
    leftIdx: number[];
    rightIdx: number[];
  } | null = null;

  for (let f = 0; f < featureNames.length; f++) {
    const missLeft: number[] = [];
    const missRight: number[] = [];
    const nonNullValues: number[] = [];

    for (let i = 0; i < n; i++) {
      const val = X[i][f];
      if (!isObserved(val)) missLeft.push(i);
      else {
        missRight.push(i);
        nonNullValues.push(val);
      }
    }

    if (missLeft.length >= minLeaf && missRight.length >= minLeaf) {
      const gLeft = giniImpurity(missLeft.map((i) => y[i]));
      const gRight = giniImpurity(missRight.map((i) => y[i]));
      const gain = parentGini - (missLeft.length / n) * gLeft - (missRight.length / n) * gRight;
      if (gain > bestGain) {
        bestGain = gain;
        bestSplit = { featureIndex: f, splitKind: 'missing', leftIdx: missLeft, rightIdx: missRight };
      }
    }

    if (nonNullValues.length >= minLeaf * 2) {
      const sorted = [...nonNullValues].sort((a, b) => a - b);
      const uniqueThresholds = new Set<number>();
      for (const q of [0.25, 0.5, 0.75]) uniqueThresholds.add(sorted[Math.floor(q * (sorted.length - 1))]);

      for (const thr of uniqueThresholds) {
        const lIdx: number[] = [];
        const rIdx: number[] = [];
        for (let i = 0; i < n; i++) {
          const val = X[i][f];
          if (isObserved(val) && val <= thr) lIdx.push(i);
          else rIdx.push(i);
        }
        if (lIdx.length < minLeaf || rIdx.length < minLeaf) continue;
        const gLeft = giniImpurity(lIdx.map((i) => y[i]));
        const gRight = giniImpurity(rIdx.map((i) => y[i]));
        const gain = parentGini - (lIdx.length / n) * gLeft - (rIdx.length / n) * gRight;
        if (gain > bestGain) {
          bestGain = gain;
          bestSplit = { featureIndex: f, splitKind: 'threshold', threshold: thr, leftIdx: lIdx, rightIdx: rIdx };
        }
      }
    }
  }

  if (!bestSplit) return { isLeaf: true, prediction, positiveRate, count: n };

  return {
    isLeaf: false,
    prediction,
    positiveRate,
    count: n,
    featureIndex: bestSplit.featureIndex,
    featureName: featureNames[bestSplit.featureIndex],
    splitKind: bestSplit.splitKind,
    threshold: bestSplit.threshold,
    left: buildCartTree(
      bestSplit.leftIdx.map((i) => X[i]),
      bestSplit.leftIdx.map((i) => y[i]),
      featureNames,
      depth + 1,
      maxDepth,
      minLeaf
    ),
    right: buildCartTree(
      bestSplit.rightIdx.map((i) => X[i]),
      bestSplit.rightIdx.map((i) => y[i]),
      featureNames,
      depth + 1,
      maxDepth,
      minLeaf
    ),
  };
}

function predictCart(node: TreeNode, row: Array<number | null>): 0 | 1 {
  let cur = node;
  while (!cur.isLeaf && cur.featureIndex !== undefined && cur.left && cur.right) {
    const val = row[cur.featureIndex];
    if (cur.splitKind === 'missing') {
      cur = !isObserved(val) ? cur.left : cur.right;
    } else {
      cur = isObserved(val) && cur.threshold !== undefined && val <= cur.threshold ? cur.left : cur.right;
    }
  }
  return cur.prediction;
}

function extractTopRule(node: TreeNode): { conditions: string[]; positiveRate: number; count: number; prediction: 0 | 1 } | null {
  const leaves: Array<{ conditions: string[]; positiveRate: number; count: number; prediction: 0 | 1 }> = [];
  const walk = (n: TreeNode, conds: string[]) => {
    if (n.isLeaf || !n.left || !n.right || !n.featureName) {
      if (conds.length > 0) leaves.push({ conditions: conds, positiveRate: n.positiveRate, count: n.count, prediction: n.prediction });
      return;
    }
    if (n.splitKind === 'missing') {
      walk(n.left, [...conds, `${n.featureName} is unlogged`]);
      walk(n.right, [...conds, `${n.featureName} is logged`]);
    } else {
      const t = Number((n.threshold ?? 0).toFixed(2));
      walk(n.left, [...conds, `${n.featureName} ≤ ${t}`]);
      walk(n.right, [...conds, `${n.featureName} > ${t}`]);
    }
  };
  walk(node, []);
  if (leaves.length === 0) return null;
  leaves.sort(
    (a, b) =>
      Math.abs(b.positiveRate - 0.5) * Math.sqrt(b.count) -
      Math.abs(a.positiveRate - 0.5) * Math.sqrt(a.count)
  );
  return leaves[0];
}

export function evaluateCartTimeSeriesCV(
  X: Array<Array<number | null>>,
  y: Array<0 | 1>,
  featureNames: string[],
  maxDepth: number = 3,
  minLeaf: number = 7
): {
  cvBalancedAccuracy: number;
  baselineBalancedAccuracy: number;
  fullTree: TreeNode;
  testCount: number;
} {
  const n = y.length;
  const folds = 4;
  const minTrain = Math.max(minLeaf * 3, Math.floor(n * 0.5));
  const step = Math.max(1, Math.floor((n - minTrain) / folds));

  let tp = 0;
  let tn = 0;
  let fp = 0;
  let fn = 0;
  let testCount = 0;

  for (let start = minTrain; start < n; start += step) {
    const end = Math.min(n, start + step);
    const tree = buildCartTree(X.slice(0, start), y.slice(0, start), featureNames, 0, maxDepth, minLeaf);
    for (let i = start; i < end; i++) {
      const pred = predictCart(tree, X[i]);
      const actual = y[i];
      if (pred === 1 && actual === 1) tp++;
      else if (pred === 0 && actual === 0) tn++;
      else if (pred === 1 && actual === 0) fp++;
      else fn++;
      testCount++;
    }
  }

  const tpr = tp + fn > 0 ? tp / (tp + fn) : 0.5;
  const tnr = tn + fp > 0 ? tn / (tn + fp) : 0.5;
  return {
    cvBalancedAccuracy: (tpr + tnr) / 2,
    baselineBalancedAccuracy: 0.5,
    fullTree: buildCartTree(X, y, featureNames, 0, maxDepth, minLeaf),
    testCount,
  };
}

/* =========================================================================
   UNIFIED eunoia-insights-v2 PIPELINE ORCHESTRATOR
   ========================================================================= */

export function runThreeLayerCorrelationAnalysis(
  rows: DailyFeatureRow[],
  features: FeatureSpec[],
  targets: FeatureSpec[],
  rawConfig: CorrelationAnalysisConfig = {}
): VerifiedCorrelationInsight[] {
  const cfg = { ...DEFAULT_CONFIG, ...rawConfig };
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length < cfg.minUnivariateN) return [];

  const insights: VerifiedCorrelationInsight[] = [];

  // Precompute detrended + delta transforms for all targets (never zero-coerced!)
  const targetTransforms = new Map<string, TargetTransformSeries>();
  for (const t of targets) {
    targetTransforms.set(t.key, buildTargetTransforms(sorted, t.key, cfg.detrendWindowDays));
  }

  // -------------------------------------------------------------------------
  // LAYER 1: Active-Window Scoped Detrended/Delta Spearman + Local Missingness + BH-FDR
  // -------------------------------------------------------------------------
  interface Layer1Candidate extends Omit<VerifiedCorrelationInsight, 'qValue'> {
    pValue: number;
  }

  const l1Candidates: Layer1Candidate[] = [];

  for (const feat of features) {
    for (const target of targets) {
      if (feat.key === target.key) continue;
      // Skip tautological lab × lab pairs (e.g. Hb vs Hct, LDL vs Non-HDL) so BH-FDR stays sharp for cross-domain insights
      if (feat.category === 'labs' && target.category === 'labs') continue;

      const overlap = getActiveOverlapWindow(sorted, feat.key, target.key);
      if (!overlap || overlap.rows.length < cfg.minUnivariateN) continue;

      const transforms = targetTransforms.get(target.key)!;
      const isLabTarget = target.category === 'labs';

      // Sparse longitudinal labs use linear-detrended values across panels (skip 1d/7d deltas)
      const transformSpecs: Array<{
        kind: InsightTransform;
        map: Map<string, number>;
        labelSuffix: string;
      }> = isLabTarget
        ? [{ kind: 'detrended', map: transforms.detrended, labelSuffix: ' (detrended)' }]
        : [
            { kind: 'detrended', map: transforms.detrended, labelSuffix: ' (detrended)' },
            { kind: 'delta_1d', map: transforms.delta1d, labelSuffix: ' (Δ1d)' },
            { kind: 'delta_7d', map: transforms.delta7d, labelSuffix: ' (Δ7d)' },
          ];

      // 1a. Same-day Spearman on detrended / delta series (timeAdjusted: true)
      for (const spec of transformSpecs) {
        const xs: number[] = [];
        const ys: number[] = [];
        for (const row of overlap.rows) {
          const xVal = row.values[feat.key];
          const yVal = spec.map.get(row.date);
          if (isObserved(xVal) && isObserved(yVal)) {
            xs.push(xVal);
            ys.push(yVal);
          }
        }
        if (xs.length >= cfg.minUnivariateN) {
          const { rho, pValue } = spearmanCorrelation(xs, ys);
          if (Math.abs(rho) >= 0.25) {
            l1Candidates.push({
              id: `v2-spearman-${spec.kind}-${feat.key}-${target.key}`,
              layer: 'univariate',
              feature: feat.label,
              target: `${target.label}${spec.labelSuffix}`,
              direction: rho >= 0 ? 'positive' : 'negative',
              effectSize: Number(rho.toFixed(3)),
              effectLabel: `ρ = ${rho >= 0 ? '+' : ''}${rho.toFixed(2)}`,
              pValue,
              sampleSize: xs.length,
              summary: `Within active overlap (${overlap.startDate}..${overlap.endDate}), higher ${feat.label} tracks ${rho >= 0 ? 'higher' : 'lower'} ${target.label} (${spec.kind}, trend removed).`,
              category: feat.category,
              activeWindowStart: overlap.startDate,
              activeWindowEnd: overlap.endDate,
              transform: spec.kind,
              timeAdjusted: true,
            });
          }
        }
      }

      // 1b. Lag-1 Spearman (yesterday X -> today detrended/Δ1d Y)
      if (!isLabTarget) {
        for (const spec of [
          { kind: 'delta_1d' as InsightTransform, map: transforms.delta1d, labelSuffix: ' (Δ1d)' },
          { kind: 'detrended' as InsightTransform, map: transforms.detrended, labelSuffix: ' (detrended)' },
        ]) {
          const lagX: number[] = [];
          const lagY: number[] = [];
          for (let i = 1; i < overlap.rows.length; i++) {
            const xPrev = overlap.rows[i - 1].values[feat.key];
            const yCurr = spec.map.get(overlap.rows[i].date);
            const dayGap = dateToDayNumber(overlap.rows[i].date) - dateToDayNumber(overlap.rows[i - 1].date);
            if (dayGap <= 2 && isObserved(xPrev) && isObserved(yCurr)) {
              lagX.push(xPrev);
              lagY.push(yCurr);
            }
          }
          if (lagX.length >= cfg.minUnivariateN) {
            const { rho, pValue } = spearmanCorrelation(lagX, lagY);
            if (Math.abs(rho) >= 0.25) {
              l1Candidates.push({
                id: `v2-lag1-${spec.kind}-${feat.key}-${target.key}`,
                layer: 'univariate',
                feature: `${feat.label} (prev day)`,
                target: `${target.label}${spec.labelSuffix}`,
                direction: rho >= 0 ? 'positive' : 'negative',
                effectSize: Number(rho.toFixed(3)),
                effectLabel: `ρ = ${rho >= 0 ? '+' : ''}${rho.toFixed(2)}`,
                pValue,
                sampleSize: lagX.length,
                summary: `Yesterday's ${feat.label} predicts next-day ${spec.kind} change in ${target.label} within the active window.`,
                category: feat.category,
                activeWindowStart: overlap.startDate,
                activeWindowEnd: overlap.endDate,
                transform: spec.kind,
                timeAdjusted: true,
              });
            }
          }
        }
      }

      // 1c. Local Missingness Signal (active window ONLY, excluding >7d downtime gaps, on detrended Y!)
      if (!isLabTarget) {
        const missPart = partitionActiveMissingness(overlap.rows, feat.key, cfg.maxSporadicGapDays);
        const loggedY: number[] = [];
        const sporadicMissingY: number[] = [];

        for (const r of overlap.rows) {
          const yResid = transforms.detrended.get(r.date);
          if (!isObserved(yResid)) continue;
          if (missPart.loggedDates.has(r.date)) loggedY.push(yResid);
          else if (missPart.sporadicUnloggedDates.has(r.date)) sporadicMissingY.push(yResid);
        }

        if (loggedY.length >= cfg.minMissingGroupN && sporadicMissingY.length >= cfg.minMissingGroupN) {
          const { cohensD, pValue, diffMean } = missingnessEffectSize(loggedY, sporadicMissingY);
          if (Math.abs(cohensD) >= 0.35) {
            const possibleArtifact = Math.abs(cohensD) > cfg.artifactCohensDThreshold;
            l1Candidates.push({
              id: `v2-missing-${feat.key}-${target.key}`,
              layer: 'missingness',
              feature: `Logging ${feat.label}`,
              target: `${target.label} (detrended)`,
              direction: cohensD >= 0 ? 'positive' : 'negative',
              effectSize: Number(cohensD.toFixed(3)),
              effectLabel: `d = ${cohensD >= 0 ? '+' : ''}${cohensD.toFixed(2)}`,
              pValue,
              sampleSize: loggedY.length + sporadicMissingY.length,
              summary: possibleArtifact
                ? `AUDIT FLAG (|d| > ${cfg.artifactCohensDThreshold}): Extreme difference (${diffMean >= 0 ? '+' : ''}${diffMean.toFixed(2)}) in detrended ${target.label} on logged vs sporadic unlogged days (${missPart.downtimeDaysExcluded} downtime days excluded).`
                : `Inside active tracking (${overlap.startDate}..${overlap.endDate}), logged days differ by ${diffMean >= 0 ? '+' : ''}${diffMean.toFixed(2)} vs sporadic unlogged days (${missPart.downtimeDaysExcluded} downtime days excluded).`,
              category: feat.category,
              activeWindowStart: overlap.startDate,
              activeWindowEnd: overlap.endDate,
              transform: 'detrended',
              timeAdjusted: true,
              possibleArtifact: possibleArtifact || undefined,
              sporadicUnloggedCount: sporadicMissingY.length,
              downtimeDaysExcluded: missPart.downtimeDaysExcluded,
            });
          }
        }
      }
    }
  }

  const qValues = benjaminiHochberg(l1Candidates.map((c) => c.pValue));
  for (let i = 0; i < l1Candidates.length; i++) {
    const q = qValues[i];
    if (q < cfg.fdrAlpha) {
      const { pValue: _drop, ...rest } = l1Candidates[i];
      insights.push({
        ...rest,
        qValue: Number(q.toFixed(4)),
      });
    }
  }

  // -------------------------------------------------------------------------
  // LAYER 2: Time- & Period-Controlled Multivariate Ridge + Collinearity Bundling
  // -------------------------------------------------------------------------
  for (const target of targets) {
    if (target.category === 'labs') continue; // Sparse annual panels lack daily density for Ridge

    const eligibleRows: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      if (isObserved(sorted[i].values[target.key]) && isObserved(sorted[i - 1].values[target.key])) {
        eligibleRows.push(i);
      }
    }
    if (eligibleRows.length < cfg.minRidgeN) continue;

    const windowStart = sorted[eligibleRows[0]].date;
    const windowEnd = sorted[eligibleRows[eligibleRows.length - 1]].date;
    const candidateFeats = features
      .filter((f) => f.key !== target.key && f.category !== 'labs')
      .slice(0, 10);

    const colNames: string[] = [];
    const colCats: VerifiedCorrelationInsight['category'][] = [];
    const colClusters = new Map<string, string[]>();
    const rawCols: number[][] = [];
    const rawFlags: Array<{
      label: string;
      values: number[];
      category: VerifiedCorrelationInsight['category'];
    }> = [];

    for (const f of candidateFeats) {
      const obs: number[] = [];
      for (const idx of eligibleRows) {
        const v = sorted[idx].values[f.key];
        if (isObserved(v)) obs.push(v);
      }
      if (obs.length === 0) continue;
      const fillMean = mean(obs);
      const colVals = eligibleRows.map((idx) => {
        const v = sorted[idx].values[f.key];
        return isObserved(v) ? v : fillMean;
      });
      colNames.push(f.label);
      colCats.push(f.category);
      rawCols.push(colVals);

      // Explicit binary `is_logged` indicator (only when genuine missingness exists)
      if (obs.length >= 4 && eligibleRows.length - obs.length >= 4) {
        const flagVals = eligibleRows.map((idx) => (isObserved(sorted[idx].values[f.key]) ? 1 : 0));
        rawFlags.push({ label: `Logged: ${f.label}`, values: flagVals, category: f.category });
      }
    }

    // Cluster collinear binary `is_logged` flags (|r| > 0.90)
    const bundles = clusterCollinearFlags(rawFlags, cfg.collinearityThreshold);
    for (const b of bundles) {
      colNames.push(b.label);
      colCats.push(b.category);
      rawCols.push(b.values);
      if (b.members.length > 1) {
        colClusters.set(b.label, b.members);
      }
    }

    // Control 1: Autocorrelation lag-1 outcome
    colNames.push(`__ctrl_prev_${target.key}`);
    colCats.push(target.category);
    rawCols.push(eligibleRows.map((idx) => sorted[idx - 1].values[target.key] as number));

    // Control 2: Continuous time trend (day_index + quadratic term when n >= 45)
    const dayNums = eligibleRows.map((idx) => dateToDayNumber(sorted[idx].date));
    const dayMin = dayNums[0];
    const relDays = dayNums.map((d) => d - dayMin);
    const dayMean = mean(relDays);
    colNames.push('__ctrl_day_index');
    colCats.push(target.category);
    rawCols.push(relDays);

    if (eligibleRows.length >= 45) {
      colNames.push('__ctrl_day_index_sq');
      colCats.push(target.category);
      rawCols.push(relDays.map((d) => (d - dayMean) ** 2));
    }

    // Control 3: Calendar month fixed effects (months with >= 5 rows; drop first reference month)
    const monthCounts = new Map<string, number>();
    for (const idx of eligibleRows) {
      const m = sorted[idx].date.slice(0, 7);
      monthCounts.set(m, (monthCounts.get(m) || 0) + 1);
    }
    const eligibleMonths = Array.from(monthCounts.entries())
      .filter(([, count]) => count >= 5)
      .map(([m]) => m)
      .sort();
    for (const month of eligibleMonths.slice(1)) {
      colNames.push(`__ctrl_month_${month}`);
      colCats.push(target.category);
      rawCols.push(eligibleRows.map((idx) => (sorted[idx].date.startsWith(month) ? 1 : 0)));
    }

    const XMat = eligibleRows.map((_, rowIdx) => rawCols.map((col) => col[rowIdx]));
    const yVec = eligibleRows.map((idx) => sorted[idx].values[target.key] as number);

    const ridge = fitStandardizedRidge(colNames, XMat, yVec, cfg.ridgeLambda);
    if (!ridge) continue;

    const topPredictors = ridge.coefficients
      .filter((c) => !c.name.startsWith('__ctrl_') && Math.abs(c.beta) >= cfg.minRidgeAbsBeta)
      .sort((a, b) => Math.abs(b.beta) - Math.abs(a.beta))
      .slice(0, 3);

    for (const pred of topPredictors) {
      const catIdx = colNames.indexOf(pred.name);
      const cluster = colClusters.get(pred.name);
      const possibleArtifact = Math.abs(pred.beta) > cfg.artifactBetaThreshold;
      insights.push({
        id: `v2-ridge-${target.key}-${pred.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        layer: 'multivariate_ridge',
        feature: pred.name,
        target: target.label,
        direction: pred.beta >= 0 ? 'positive' : 'negative',
        effectSize: Number(pred.beta.toFixed(3)),
        effectLabel: `β = ${pred.beta >= 0 ? '+' : ''}${pred.beta.toFixed(2)}`,
        sampleSize: ridge.n,
        summary: cluster
          ? `Grouped ${cluster.length} collinear flags (${cluster.join(', ')}) controlling for time trend, month fixed effects, and prior-day ${target.label} (R² = ${ridge.r2.toFixed(2)}).`
          : `Holding time trend, calendar months, collinear adherence flags, and prior-day ${target.label} constant, ${pred.name} uniquely predicts ${target.label} (R² = ${ridge.r2.toFixed(2)}).`,
        category: catIdx >= 0 ? colCats[catIdx] : target.category,
        activeWindowStart: windowStart,
        activeWindowEnd: windowEnd,
        transform: 'raw',
        timeAdjusted: true,
        collinearityCluster: cluster,
        possibleArtifact: possibleArtifact || undefined,
      });
    }
  }

  // -------------------------------------------------------------------------
  // LAYER 3: Shallow CART on DETRENDED Target (Native Missingness + TS-CV)
  // -------------------------------------------------------------------------
  for (const target of targets) {
    if (target.category === 'labs') continue;
    const transforms = targetTransforms.get(target.key)!;
    const validRows = sorted.filter((r) => isObserved(transforms.detrended.get(r.date)));
    if (validRows.length < cfg.minTreeN) continue;

    const targetVals = validRows.map((r) => transforms.detrended.get(r.date)!);
    const yBin: Array<0 | 1> = targetVals.map((v) => (v >= 0 ? 1 : 0)); // above vs below local trend
    const treeFeats = features.filter((f) => f.key !== target.key && f.category !== 'labs').slice(0, 12);
    const featNames = treeFeats.map((f) => f.label);
    const XTree: Array<Array<number | null>> = validRows.map((r) =>
      treeFeats.map((f) => {
        const v = r.values[f.key];
        return isObserved(v) ? v : null;
      })
    );

    const evalRes = evaluateCartTimeSeriesCV(XTree, yBin, featNames, cfg.treeMaxDepth, cfg.treeMinLeaf);
    if (evalRes.testCount >= 8 && evalRes.cvBalancedAccuracy >= evalRes.baselineBalancedAccuracy + cfg.treeMinLiftOverBaseline) {
      const rule = extractTopRule(evalRes.fullTree);
      if (rule) {
        insights.push({
          id: `v2-cart-${target.key}`,
          layer: 'decision_tree',
          feature: rule.conditions.join(' AND '),
          target: `Above-trend ${target.label}`,
          direction: rule.prediction === 1 ? 'positive' : 'negative',
          effectSize: Number((evalRes.cvBalancedAccuracy - evalRes.baselineBalancedAccuracy).toFixed(3)),
          effectLabel: `CV ${(evalRes.cvBalancedAccuracy * 100).toFixed(0)}%`,
          cvBalancedAccuracy: Number(evalRes.cvBalancedAccuracy.toFixed(3)),
          baselineAccuracy: Number(evalRes.baselineBalancedAccuracy.toFixed(3)),
          sampleSize: validRows.length,
          summary: `IF ${rule.conditions.join(' AND ')} → ${Math.round(rule.positiveRate * 100)}% probability of above-trend ${target.label} (detrended, n=${rule.count} in leaf).`,
          category: target.category,
          activeWindowStart: validRows[0].date,
          activeWindowEnd: validRows[validRows.length - 1].date,
          transform: 'detrended',
          timeAdjusted: true,
        });
      }
    }
  }

  // Push non-artifact verified signals ahead of audit-flagged items
  return insights.sort((a, b) => {
    const aFlag = a.possibleArtifact ? 1 : 0;
    const bFlag = b.possibleArtifact ? 1 : 0;
    if (aFlag !== bFlag) return aFlag - bFlag;
    return Math.abs(b.effectSize) - Math.abs(a.effectSize);
  });
}

/* =========================================================================
   STATE + LAB PANELS FEATURE MATRIX BUILDER (ZERO-COERCION SAFE)
   ========================================================================= */

export function buildDailyFeatureMatrixFromState(
  state: Partial<FitnessState>,
  labPanels?: LabPanel[]
): {
  rows: DailyFeatureRow[];
  features: FeatureSpec[];
  targets: FeatureSpec[];
} {
  const byDate = new Map<string, Record<string, number | null>>();
  const ensure = (date: string) => {
    const key = date.slice(0, 10);
    let rec = byDate.get(key);
    if (!rec) {
      rec = {};
      byDate.set(key, rec);
    }
    return rec;
  };

  const features: FeatureSpec[] = [];
  const targets: FeatureSpec[] = [];

  // 1. Habits
  const activeHabits = (state.habits || []).filter((h) => !h.archived);
  for (const h of activeHabits) {
    const k = `habit_${h.id}`;
    features.push({ key: k, label: h.title, category: 'habits' });
    for (const d of h.completedDates || []) {
      ensure(d)[k] = 1;
    }
  }

  // 2. Medications (explicit tri-state: taken = 1, missed = 0, unlogged = absent/null)
  for (const med of state.medications || []) {
    const k = `med_${med.id}`;
    features.push({ key: k, label: med.name, category: 'medications' });
    for (const [d, st] of Object.entries(med.logs || {})) {
      ensure(d)[k] = st === 'taken' ? 1 : 0;
    }
  }

  // 3. Strength Volume (ignore 0-kg empty wearable imports — never coerce missing to 0!)
  let hasWorkouts = false;
  for (const w of state.completedWorkouts || []) {
    if (!w.startTime || w.linkedSessionId) continue;
    const vol = w.totalVolumeKg || 0;
    if (vol <= 0) continue;
    const rec = ensure(w.startTime);
    rec.strengthVolumeKg = (rec.strengthVolumeKg || 0) + vol;
    hasWorkouts = true;
  }
  if (hasWorkouts) {
    features.push({ key: 'strengthVolumeKg', label: 'Strength Volume (kg)', category: 'training', isContinuous: true });
    targets.push({ key: 'strengthVolumeKg', label: 'Strength Volume (kg)', category: 'training', isContinuous: true });
  }

  // 4. Cardio Minutes (> 0 only)
  let hasCardio = false;
  for (const c of state.cardioSessions || []) {
    if (!c.date || c.linkedSessionId || !c.durationMinutes || c.durationMinutes <= 0) continue;
    const rec = ensure(c.date);
    rec.cardioMin = (rec.cardioMin || 0) + c.durationMinutes;
    hasCardio = true;
  }
  if (hasCardio) {
    features.push({ key: 'cardioMin', label: 'Cardio Minutes', category: 'training', isContinuous: true });
  }

  // 5. Daily Calories Logged (> 0 only)
  let hasFoods = false;
  for (const f of state.loggedFoods || []) {
    if (!f.loggedAt || !f.calories || f.calories <= 0) continue;
    const rec = ensure(f.loggedAt);
    rec.caloriesKcal = (rec.caloriesKcal || 0) + f.calories;
    hasFoods = true;
  }
  if (hasFoods) {
    features.push({ key: 'caloriesKcal', label: 'Calories Logged', category: 'biometrics', isContinuous: true });
  }

  // 6. Sleep Hours
  let hasSleep = false;
  for (const s of state.sleepRecords || []) {
    if (!s.date || !s.durationMinutes || s.durationMinutes <= 0) continue;
    ensure(s.date).sleepHours = Number((s.durationMinutes / 60).toFixed(2));
    hasSleep = true;
  }
  if (hasSleep) {
    features.push({ key: 'sleepHours', label: 'Sleep Hours', category: 'biometrics', isContinuous: true });
    targets.push({ key: 'sleepHours', label: 'Sleep Hours', category: 'biometrics', isContinuous: true });
  }

  // 7. Mood Pleasantness & Energy
  let hasMood = false;
  for (const r of state.reflections || []) {
    if (!r.date || !r.affectiveWeather) continue;
    const coords = resolveMoodCoordinates(r.affectiveWeather, r.specificEmotion);
    ensure(r.date).moodPleasantness = coords.pleasantness;
    ensure(r.date).moodEnergy = coords.energy;
    hasMood = true;
  }
  if (hasMood) {
    targets.push({ key: 'moodPleasantness', label: 'Mood Pleasantness', category: 'mood', isContinuous: true });
    targets.push({ key: 'moodEnergy', label: 'Mood Energy', category: 'mood', isContinuous: true });
  }

  // 8. Body Weight
  let hasWeights = false;
  for (const w of state.weights || []) {
    if (!w.date || !w.weightKg || w.weightKg <= 0) continue;
    ensure(w.date).weightKg = w.weightKg;
    hasWeights = true;
  }
  if (hasWeights) {
    targets.push({ key: 'weightKg', label: 'Body Weight (kg)', category: 'biometrics', isContinuous: true });
  }

  // 9. Clinical Lab Biomarkers (all markers with >= 10 longitudinal panels enter detrended correlation layer!)
  if (Array.isArray(labPanels) && labPanels.length > 0) {
    const markerCounts = new Map<string, number>();
    for (const panel of labPanels) {
      if (!panel.date || !panel.markers) continue;
      for (const [mk, val] of Object.entries(panel.markers)) {
        if (!isObserved(val)) continue;
        ensure(panel.date)[`lab_${mk}`] = val;
        markerCounts.set(mk, (markerCounts.get(mk) || 0) + 1);
      }
    }
    for (const [mk, count] of markerCounts.entries()) {
      if (count >= 10) {
        const info = getBiomarkerLabel(mk);
        features.push({
          key: `lab_${mk}`,
          label: `Lab: ${info.label}`,
          category: 'labs',
          isContinuous: true,
        });
        targets.push({
          key: `lab_${mk}`,
          label: `Lab: ${info.label}`,
          category: 'labs',
          isContinuous: true,
        });
      }
    }
  }

  const rows: DailyFeatureRow[] = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, values]) => ({ date, values }));

  return { rows, features, targets };
}
