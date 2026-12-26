import type { FitnessState } from '../context/FitnessContext';
import { VerifiedCorrelationInsight } from '../types';
import { resolveMoodCoordinates } from './moodTaxonomy';

export interface DailyFeatureRow {
  date: string; // YYYY-MM-DD
  values: Record<string, number | null | undefined>;
}

export interface FeatureSpec {
  key: string;
  label: string;
  category: VerifiedCorrelationInsight['category'];
}

export interface CorrelationAnalysisConfig {
  fdrAlpha?: number; // default 0.10
  minUnivariateN?: number; // default 10
  minMissingGroupN?: number; // default 4
  minRidgeN?: number; // default 30
  ridgeLambda?: number; // default 1.0
  minRidgeAbsBeta?: number; // default 0.18
  minTreeN?: number; // default 40
  treeMaxDepth?: number; // default 3
  treeMinLeaf?: number; // default 7
  treeMinLiftOverBaseline?: number; // default 0.03
}

const DEFAULT_CONFIG: Required<CorrelationAnalysisConfig> = {
  fdrAlpha: 0.1,
  minUnivariateN: 10,
  minMissingGroupN: 4,
  minRidgeN: 30,
  ridgeLambda: 1.0,
  minRidgeAbsBeta: 0.18,
  minTreeN: 40,
  treeMaxDepth: 3,
  treeMinLeaf: 7,
  treeMinLiftOverBaseline: 0.03,
};

/* =========================================================================
   NUMERICAL HELPERS (ZERO EXTERNAL DEPENDENCIES)
   ========================================================================= */

/** Abramowitz & Stegun 7.1.26 error function approximation (max error 1.5e-7). */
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

/** Two-tailed p-value from standard normal Z statistic. */
export function twoTailedNormalPValue(z: number): number {
  if (!Number.isFinite(z)) return 1;
  const p = 1 - erf(Math.abs(z) / Math.SQRT2);
  return Math.max(0, Math.min(1, p));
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

/** Tie-aware fractional ranks (1-based average ranks for ties). */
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
    for (let k = i; k <= j; k++) {
      ranks[indexed[k].idx] = avgRank;
    }
    i = j + 1;
  }
  return ranks;
}

/** Pearson correlation on two equal-length arrays. */
function pearson(x: number[], y: number[]): number {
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

/**
 * Computes tie-aware Spearman rank correlation ρ and two-tailed p-value
 * (Fisher-Z / Student-t large-sample approximation).
 */
export function spearmanCorrelation(x: number[], y: number[]): { rho: number; pValue: number } {
  const n = x.length;
  if (n < 5) return { rho: 0, pValue: 1 };
  const rx = fractionalRanks(x);
  const ry = fractionalRanks(y);
  const rho = pearson(rx, ry);
  if (Math.abs(rho) >= 0.999999) return { rho: Math.sign(rho), pValue: 0 };
  const tStat = rho * Math.sqrt((n - 2) / Math.max(1e-12, 1 - rho * rho));
  // Conservative df-adjusted normal conversion for small-to-medium n
  const df = Math.max(1, n - 2);
  const zApprox = tStat * Math.sqrt(df / (df + (tStat * tStat) / 4));
  const pValue = twoTailedNormalPValue(zApprox);
  return { rho, pValue };
}

/**
 * Missingness-as-feature Cohen's d: compares outcome Y when predictor X is logged vs missing.
 */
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
  const pValue = twoTailedNormalPValue(tStat);
  return { cohensD, pValue, diffMean };
}

/**
 * Benjamini-Hochberg False Discovery Rate (FDR) adjustment.
 * Returns q-values aligned to the input p-values array.
 */
export function benjaminiHochberg(pValues: number[]): number[] {
  const m = pValues.length;
  if (m === 0) return [];
  const indexed = pValues
    .map((p, idx) => ({ p: Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 1, idx }))
    .sort((a, b) => a.p - b.p);

  const qRaw = new Array<number>(m);
  for (let i = 0; i < m; i++) {
    qRaw[i] = (indexed[i].p * m) / (i + 1);
  }
  // Enforce monotonicity from right to left
  for (let i = m - 2; i >= 0; i--) {
    qRaw[i] = Math.min(qRaw[i], qRaw[i + 1]);
  }
  const result = new Array<number>(m);
  for (let i = 0; i < m; i++) {
    result[indexed[i].idx] = Math.min(1, qRaw[i]);
  }
  return result;
}

/* =========================================================================
   LAYER 2: MULTIVARIATE RIDGE REGRESSION (L2 REGULARIZED OLS)
   ========================================================================= */

/** Solves A * x = b for small dense square matrix A using Gauss-Jordan with partial pivoting. */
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
      for (let j = col; j <= n; j++) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }
  return M.map((row) => row[n]);
}

export interface RidgeResult {
  coefficients: Array<{ name: string; beta: number }>;
  r2: number;
  n: number;
}

/**
 * Fits L2-regularized multivariate linear regression on z-scored predictors + z-scored outcome:
 *   beta = (X^T X + lambda * I)^-1 X^T y
 */
export function fitStandardizedRidge(
  featureNames: string[],
  XRaw: number[][],
  yRaw: number[],
  lambda: number = 1.0
): RidgeResult | null {
  const n = yRaw.length;
  const p = featureNames.length;
  if (n < 10 || p === 0) return null;

  const yMean = mean(yRaw);
  const ySd = Math.sqrt(sampleVariance(yRaw, yMean));
  if (ySd < 1e-9) return null;
  const y = yRaw.map((v) => (v - yMean) / ySd);

  // Filter out near-constant columns and z-score the remaining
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
  left?: TreeNode; // splitKind === 'missing' -> IS missing; 'threshold' -> <= threshold (and not missing)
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

  const numFeatures = featureNames.length;
  for (let f = 0; f < numFeatures; f++) {
    // 1. Native missingness split: is_missing(X_f)
    const missLeft: number[] = [];
    const missRight: number[] = [];
    const nonNullValues: number[] = [];

    for (let i = 0; i < n; i++) {
      const val = X[i][f];
      if (val === null || !Number.isFinite(val)) {
        missLeft.push(i);
      } else {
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
        bestSplit = {
          featureIndex: f,
          splitKind: 'missing',
          leftIdx: missLeft,
          rightIdx: missRight,
        };
      }
    }

    // 2. Quantile threshold splits on observed values (missing values routed to majority child)
    if (nonNullValues.length >= minLeaf * 2) {
      const sorted = [...nonNullValues].sort((a, b) => a - b);
      const uniqueThresholds = new Set<number>();
      for (const q of [0.25, 0.5, 0.75]) {
        const idx = Math.floor(q * (sorted.length - 1));
        uniqueThresholds.add(sorted[idx]);
      }

      for (const thr of uniqueThresholds) {
        const lIdx: number[] = [];
        const rIdx: number[] = [];
        for (let i = 0; i < n; i++) {
          const val = X[i][f];
          if (val !== null && Number.isFinite(val) && val <= thr) {
            lIdx.push(i);
          } else {
            rIdx.push(i);
          }
        }
        if (lIdx.length < minLeaf || rIdx.length < minLeaf) continue;
        const gLeft = giniImpurity(lIdx.map((i) => y[i]));
        const gRight = giniImpurity(rIdx.map((i) => y[i]));
        const gain = parentGini - (lIdx.length / n) * gLeft - (rIdx.length / n) * gRight;
        if (gain > bestGain) {
          bestGain = gain;
          bestSplit = {
            featureIndex: f,
            splitKind: 'threshold',
            threshold: thr,
            leftIdx: lIdx,
            rightIdx: rIdx,
          };
        }
      }
    }
  }

  if (!bestSplit) {
    return { isLeaf: true, prediction, positiveRate, count: n };
  }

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
      cur = val === null || !Number.isFinite(val) ? cur.left : cur.right;
    } else {
      cur =
        val !== null && Number.isFinite(val) && cur.threshold !== undefined && val <= cur.threshold
          ? cur.left
          : cur.right;
    }
  }
  return cur.prediction;
}

function extractTopRule(node: TreeNode): { conditions: string[]; positiveRate: number; count: number; prediction: 0 | 1 } | null {
  const leaves: Array<{ conditions: string[]; positiveRate: number; count: number; prediction: 0 | 1 }> = [];
  const walk = (n: TreeNode, conds: string[]) => {
    if (n.isLeaf || !n.left || !n.right || !n.featureName) {
      if (conds.length > 0) {
        leaves.push({ conditions: conds, positiveRate: n.positiveRate, count: n.count, prediction: n.prediction });
      }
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
  // Prefer highest purity × support leaf
  leaves.sort(
    (a, b) =>
      Math.abs(b.positiveRate - 0.5) * Math.sqrt(b.count) -
      Math.abs(a.positiveRate - 0.5) * Math.sqrt(a.count)
  );
  return leaves[0];
}

/**
 * Evaluates a shallow CART tree using expanding-window time-series cross-validation (no future leakage).
 */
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
    const trainX = X.slice(0, start);
    const trainY = y.slice(0, start);
    const tree = buildCartTree(trainX, trainY, featureNames, 0, maxDepth, minLeaf);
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
  const cvBalancedAccuracy = (tpr + tnr) / 2;
  const baselineBalancedAccuracy = 0.5; // Majority-class classifier always has balanced accuracy = 0.50

  const fullTree = buildCartTree(X, y, featureNames, 0, maxDepth, minLeaf);
  return { cvBalancedAccuracy, baselineBalancedAccuracy, fullTree, testCount };
}

/* =========================================================================
   UNIFIED 3-LAYER PIPELINE ORCHESTRATOR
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

  // -------------------------------------------------------------------------
  // LAYER 1: Univariate Spearman + Lag-1 + Missingness Cohen's d + BH-FDR
  // -------------------------------------------------------------------------
  interface Layer1Candidate {
    id: string;
    layer: 'univariate' | 'missingness';
    feature: string;
    target: string;
    direction: 'positive' | 'negative';
    effectSize: number;
    effectLabel: string;
    pValue: number;
    sampleSize: number;
    summary: string;
    category: VerifiedCorrelationInsight['category'];
  }

  const l1Candidates: Layer1Candidate[] = [];

  for (const feat of features) {
    for (const target of targets) {
      if (feat.key === target.key) continue;

      // 1a. Same-day Spearman
      const xs: number[] = [];
      const ys: number[] = [];
      const loggedY: number[] = [];
      const missingY: number[] = [];

      for (const row of sorted) {
        const yVal = row.values[target.key];
        if (typeof yVal !== 'number' || !Number.isFinite(yVal)) continue;
        const xVal = row.values[feat.key];
        if (typeof xVal === 'number' && Number.isFinite(xVal)) {
          xs.push(xVal);
          ys.push(yVal);
          loggedY.push(yVal);
        } else {
          missingY.push(yVal);
        }
      }

      if (xs.length >= cfg.minUnivariateN) {
        const { rho, pValue } = spearmanCorrelation(xs, ys);
        if (Math.abs(rho) >= 0.25) {
          l1Candidates.push({
            id: `l1-spearman-${feat.key}-${target.key}`,
            layer: 'univariate',
            feature: feat.label,
            target: target.label,
            direction: rho >= 0 ? 'positive' : 'negative',
            effectSize: Number(rho.toFixed(3)),
            effectLabel: `ρ = ${rho >= 0 ? '+' : ''}${rho.toFixed(2)}`,
            pValue,
            sampleSize: xs.length,
            summary: `Higher ${feat.label} correlates ${rho >= 0 ? 'positively' : 'negatively'} with ${target.label} on the same day.`,
            category: feat.category,
          });
        }
      }

      // 1b. Lag-1 Spearman (yesterday X -> today Y)
      const lagX: number[] = [];
      const lagY: number[] = [];
      for (let i = 1; i < sorted.length; i++) {
        const xPrev = sorted[i - 1].values[feat.key];
        const yCurr = sorted[i].values[target.key];
        if (
          typeof xPrev === 'number' &&
          Number.isFinite(xPrev) &&
          typeof yCurr === 'number' &&
          Number.isFinite(yCurr)
        ) {
          lagX.push(xPrev);
          lagY.push(yCurr);
        }
      }
      if (lagX.length >= cfg.minUnivariateN) {
        const { rho, pValue } = spearmanCorrelation(lagX, lagY);
        if (Math.abs(rho) >= 0.25) {
          l1Candidates.push({
            id: `l1-lag1-${feat.key}-${target.key}`,
            layer: 'univariate',
            feature: `${feat.label} (prev day)`,
            target: target.label,
            direction: rho >= 0 ? 'positive' : 'negative',
            effectSize: Number(rho.toFixed(3)),
            effectLabel: `ρ = ${rho >= 0 ? '+' : ''}${rho.toFixed(2)}`,
            pValue,
            sampleSize: lagX.length,
            summary: `Yesterday's ${feat.label} shifts next-day ${target.label} (${rho >= 0 ? 'higher' : 'lower'}).`,
            category: feat.category,
          });
        }
      }

      // 1c. Missingness-as-feature (logged vs unlogged days)
      if (loggedY.length >= cfg.minMissingGroupN && missingY.length >= cfg.minMissingGroupN) {
        const { cohensD, pValue, diffMean } = missingnessEffectSize(loggedY, missingY);
        if (Math.abs(cohensD) >= 0.35) {
          l1Candidates.push({
            id: `l1-missing-${feat.key}-${target.key}`,
            layer: 'missingness',
            feature: `Logging ${feat.label}`,
            target: target.label,
            direction: cohensD >= 0 ? 'positive' : 'negative',
            effectSize: Number(cohensD.toFixed(3)),
            effectLabel: `d = ${cohensD >= 0 ? '+' : ''}${cohensD.toFixed(2)}`,
            pValue,
            sampleSize: loggedY.length + missingY.length,
            summary: `Days when ${feat.label} is logged average ${diffMean >= 0 ? '+' : ''}${diffMean.toFixed(2)} difference in ${target.label} vs unlogged days.`,
            category: feat.category,
          });
        }
      }
    }
  }

  const qValues = benjaminiHochberg(l1Candidates.map((c) => c.pValue));
  for (let i = 0; i < l1Candidates.length; i++) {
    const q = qValues[i];
    if (q < cfg.fdrAlpha) {
      const c = l1Candidates[i];
      insights.push({
        id: c.id,
        layer: c.layer,
        feature: c.feature,
        target: c.target,
        direction: c.direction,
        effectSize: c.effectSize,
        effectLabel: c.effectLabel,
        qValue: Number(q.toFixed(4)),
        sampleSize: c.sampleSize,
        summary: c.summary,
        category: c.category,
      });
    }
  }

  // -------------------------------------------------------------------------
  // LAYER 2: Multivariate Ridge Regression (with is_logged + lag-1 control)
  // -------------------------------------------------------------------------
  for (const target of targets) {
    const eligibleRows: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      const yCurr = sorted[i].values[target.key];
      const yPrev = sorted[i - 1].values[target.key];
      if (
        typeof yCurr === 'number' &&
        Number.isFinite(yCurr) &&
        typeof yPrev === 'number' &&
        Number.isFinite(yPrev)
      ) {
        eligibleRows.push(i);
      }
    }
    if (eligibleRows.length < cfg.minRidgeN) continue;

    const candidateFeats = features.filter((f) => f.key !== target.key).slice(0, 10);
    const colNames: string[] = [];
    const colCats: VerifiedCorrelationInsight['category'][] = [];
    const colMeans: number[] = [];

    for (const f of candidateFeats) {
      const obs: number[] = [];
      for (const idx of eligibleRows) {
        const v = sorted[idx].values[f.key];
        if (typeof v === 'number' && Number.isFinite(v)) obs.push(v);
      }
      colMeans.push(obs.length > 0 ? mean(obs) : 0);
      colNames.push(f.label);
      colCats.push(f.category);
      // Explicit missingness indicator column when feature has real missingness
      if (obs.length >= 4 && eligibleRows.length - obs.length >= 4) {
        colNames.push(`Logged: ${f.label}`);
        colCats.push(f.category);
      }
    }
    // Autocorrelation lag-1 control column
    colNames.push(`Prev-day ${target.label}`);
    colCats.push(target.category);

    const XMat: number[][] = [];
    const yVec: number[] = [];

    for (const idx of eligibleRows) {
      const rowVec: number[] = [];
      for (let fi = 0; fi < candidateFeats.length; fi++) {
        const f = candidateFeats[fi];
        const v = sorted[idx].values[f.key];
        const isObs = typeof v === 'number' && Number.isFinite(v);
        rowVec.push(isObs ? v : colMeans[fi]);
        if (colNames.includes(`Logged: ${f.label}`)) {
          rowVec.push(isObs ? 1 : 0);
        }
      }
      rowVec.push(sorted[idx - 1].values[target.key]!);
      XMat.push(rowVec);
      yVec.push(sorted[idx].values[target.key]!);
    }

    const ridge = fitStandardizedRidge(colNames, XMat, yVec, cfg.ridgeLambda);
    if (!ridge) continue;

    const topPredictors = ridge.coefficients
      .filter((c) => !c.name.startsWith('Prev-day ') && Math.abs(c.beta) >= cfg.minRidgeAbsBeta)
      .sort((a, b) => Math.abs(b.beta) - Math.abs(a.beta))
      .slice(0, 3);

    for (const pred of topPredictors) {
      const catIdx = colNames.indexOf(pred.name);
      insights.push({
        id: `l2-ridge-${target.key}-${pred.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        layer: 'multivariate_ridge',
        feature: pred.name,
        target: target.label,
        direction: pred.beta >= 0 ? 'positive' : 'negative',
        effectSize: Number(pred.beta.toFixed(3)),
        effectLabel: `β = ${pred.beta >= 0 ? '+' : ''}${pred.beta.toFixed(2)}`,
        sampleSize: ridge.n,
        summary: `Holding other habits, missingness flags, and prior-day ${target.label} constant, ${pred.name} uniquely predicts ${target.label} (R² = ${ridge.r2.toFixed(2)}).`,
        category: catIdx >= 0 ? colCats[catIdx] : target.category,
      });
    }
  }

  // -------------------------------------------------------------------------
  // LAYER 3: Shallow CART Decision Tree Classifier (Native Missingness + TS-CV)
  // -------------------------------------------------------------------------
  for (const target of targets) {
    const validRows = sorted.filter(
      (r) => typeof r.values[target.key] === 'number' && Number.isFinite(r.values[target.key])
    );
    if (validRows.length < cfg.minTreeN) continue;

    const targetVals = validRows.map((r) => r.values[target.key] as number);
    const sortedVals = [...targetVals].sort((a, b) => a - b);
    const medianY = sortedVals[Math.floor(sortedVals.length / 2)];

    const yBin: Array<0 | 1> = targetVals.map((v) => (v >= medianY ? 1 : 0));
    const treeFeats = features.filter((f) => f.key !== target.key).slice(0, 12);
    const featNames = treeFeats.map((f) => f.label);
    const XTree: Array<Array<number | null>> = validRows.map((r) =>
      treeFeats.map((f) => {
        const v = r.values[f.key];
        return typeof v === 'number' && Number.isFinite(v) ? v : null;
      })
    );

    const evalRes = evaluateCartTimeSeriesCV(
      XTree,
      yBin,
      featNames,
      cfg.treeMaxDepth,
      cfg.treeMinLeaf
    );

    if (
      evalRes.testCount >= 8 &&
      evalRes.cvBalancedAccuracy >= evalRes.baselineBalancedAccuracy + cfg.treeMinLiftOverBaseline
    ) {
      const rule = extractTopRule(evalRes.fullTree);
      if (rule) {
        const lift = evalRes.cvBalancedAccuracy - evalRes.baselineBalancedAccuracy;
        insights.push({
          id: `l3-cart-${target.key}`,
          layer: 'decision_tree',
          feature: rule.conditions.join(' AND '),
          target: `High ${target.label}`,
          direction: rule.prediction === 1 ? 'positive' : 'negative',
          effectSize: Number(lift.toFixed(3)),
          effectLabel: `CV ${(evalRes.cvBalancedAccuracy * 100).toFixed(0)}%`,
          cvBalancedAccuracy: Number(evalRes.cvBalancedAccuracy.toFixed(3)),
          baselineAccuracy: Number(evalRes.baselineBalancedAccuracy.toFixed(3)),
          sampleSize: validRows.length,
          summary: `IF ${rule.conditions.join(' AND ')} → ${Math.round(rule.positiveRate * 100)}% probability of above-median ${target.label} (n=${rule.count} in leaf, validated via expanding-window time-series CV).`,
          category: target.category,
        });
      }
    }
  }

  return insights.sort((a, b) => Math.abs(b.effectSize) - Math.abs(a.effectSize));
}

/**
 * Extracts a daily feature matrix directly from a FitnessState snapshot
 * (habits, medications, workouts, cardio, calories, weights, sleep, mood).
 */
export function buildDailyFeatureMatrixFromState(state: Partial<FitnessState>): {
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

  // 1. Habits (binary 1 when completed, null when not recorded so missingness or 0 can be inspected)
  const activeHabits = (state.habits || []).filter((h) => !h.archived);
  for (const h of activeHabits) {
    const k = `habit_${h.id}`;
    features.push({ key: k, label: h.title, category: 'habits' });
    for (const d of h.completedDates || []) {
      ensure(d)[k] = 1;
    }
  }

  // 2. Medications (explicit tri-state: taken = 1, missed = 0, absent = null)
  for (const med of state.medications || []) {
    const k = `med_${med.id}`;
    features.push({ key: k, label: med.name, category: 'medications' });
    for (const [d, st] of Object.entries(med.logs || {})) {
      ensure(d)[k] = st === 'taken' ? 1 : 0;
    }
  }

  // 3. Strength Volume
  let hasWorkouts = false;
  for (const w of state.completedWorkouts || []) {
    if (!w.startTime || w.linkedSessionId) continue;
    const rec = ensure(w.startTime);
    rec.strengthVolumeKg = (rec.strengthVolumeKg || 0) + (w.totalVolumeKg || 0);
    hasWorkouts = true;
  }
  if (hasWorkouts) {
    features.push({ key: 'strengthVolumeKg', label: 'Strength Volume (kg)', category: 'training' });
    targets.push({ key: 'strengthVolumeKg', label: 'Strength Volume (kg)', category: 'training' });
  }

  // 4. Cardio Minutes
  let hasCardio = false;
  for (const c of state.cardioSessions || []) {
    if (!c.date || c.linkedSessionId) continue;
    const rec = ensure(c.date);
    rec.cardioMin = (rec.cardioMin || 0) + (c.durationMinutes || 0);
    hasCardio = true;
  }
  if (hasCardio) {
    features.push({ key: 'cardioMin', label: 'Cardio Minutes', category: 'training' });
  }

  // 5. Daily Calories Logged
  let hasFoods = false;
  for (const f of state.loggedFoods || []) {
    if (!f.loggedAt) continue;
    const rec = ensure(f.loggedAt);
    rec.caloriesKcal = (rec.caloriesKcal || 0) + (f.calories || 0);
    hasFoods = true;
  }
  if (hasFoods) {
    features.push({ key: 'caloriesKcal', label: 'Calories Logged', category: 'biometrics' });
  }

  // 6. Sleep Hours (feature + target)
  let hasSleep = false;
  for (const s of state.sleepRecords || []) {
    if (!s.date || !s.durationMinutes) continue;
    ensure(s.date).sleepHours = Number((s.durationMinutes / 60).toFixed(2));
    hasSleep = true;
  }
  if (hasSleep) {
    features.push({ key: 'sleepHours', label: 'Sleep Hours', category: 'biometrics' });
    targets.push({ key: 'sleepHours', label: 'Sleep Hours', category: 'biometrics' });
  }

  // 7. Mood Pleasantness & Energy (targets + features)
  let hasMood = false;
  for (const r of state.reflections || []) {
    if (!r.date || !r.affectiveWeather) continue;
    const coords = resolveMoodCoordinates(r.affectiveWeather, r.specificEmotion);
    ensure(r.date).moodPleasantness = coords.pleasantness;
    ensure(r.date).moodEnergy = coords.energy;
    hasMood = true;
  }
  if (hasMood) {
    targets.push({ key: 'moodPleasantness', label: 'Mood Pleasantness', category: 'mood' });
    targets.push({ key: 'moodEnergy', label: 'Mood Energy', category: 'mood' });
  }

  // 8. Body Weight (target)
  let hasWeights = false;
  for (const w of state.weights || []) {
    if (!w.date || !w.weightKg) continue;
    ensure(w.date).weightKg = w.weightKg;
    hasWeights = true;
  }
  if (hasWeights) {
    targets.push({ key: 'weightKg', label: 'Body Weight (kg)', category: 'biometrics' });
  }

  const rows: DailyFeatureRow[] = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, values]) => ({ date, values }));

  return { rows, features, targets };
}
