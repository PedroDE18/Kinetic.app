#!/usr/bin/env npx tsx
/**
 * Local 3-layer missingness-aware ML & statistical pattern engine for Eunoia.
 *   Layer 1 (n >= 10): Spearman ρ + lag-1 + Missingness Cohen's d + Benjamini-Hochberg FDR (q < 0.10)
 *   Layer 2 (n >= 30): Multivariate Ridge Regression with is_logged flags & lag-1 outcome control
 *   Layer 3 (n >= 40): Shallow CART Decision Tree Classifier with native missingness splits + expanding-window TS-CV
 *
 * Usage:
 *   npx tsx scripts/analyze-correlations.ts <eunoia-backup-or-legacy.json> [--out data/local/verified_insights.json]
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  buildDailyFeatureMatrixFromState,
  runThreeLayerCorrelationAnalysis,
} from '../src/utils/correlations';

const args = process.argv.slice(2);
let outPath = path.resolve('data/local/verified_insights.json');
let inputPath = '';

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out' && args[i + 1]) {
    outPath = path.resolve(args[i + 1]);
    i++;
  } else if (!args[i].startsWith('--') && !inputPath) {
    inputPath = path.resolve(args[i]);
  }
}

if (!inputPath) {
  const defaultLegacy = path.resolve('data/local/legacy_import.json');
  if (fs.existsSync(defaultLegacy)) {
    inputPath = defaultLegacy;
  } else {
    console.error('Usage: npx tsx scripts/analyze-correlations.ts <backup.json> [--out data/local/verified_insights.json]');
    process.exit(1);
  }
}

const raw = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
const statePayload = raw?.state && typeof raw.state === 'object' ? raw.state : raw;
const { rows, features, targets } = buildDailyFeatureMatrixFromState(statePayload);
const correlationInsights = runThreeLayerCorrelationAnalysis(rows, features, targets);

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      version: 'eunoia-insights-v1',
      generatedAt: new Date().toISOString(),
      dailyRowsAnalyzed: rows.length,
      featuresConsidered: features.length,
      targetsConsidered: targets.length,
      correlationInsights,
    },
    null,
    2
  ),
  'utf8'
);

console.log(`Analyzed ${rows.length} daily rows across ${features.length} features × ${targets.length} targets.`);
console.log(`Found ${correlationInsights.length} verified insights -> ${outPath}`);
