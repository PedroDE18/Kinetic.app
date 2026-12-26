#!/usr/bin/env npx tsx
/**
 * Local 3-layer missingness-aware ML & statistical pattern engine for Eunoia (v2).
 *   - Active-window overlap scoping + local sporadic vs >7d downtime gap separation
 *   - Detrended (rolling residual) + Δ1d + Δ7d Spearman (univariate & lag-1)
 *   - Time- & period-controlled Multivariate Ridge Regression + collinearity bundling (|r| > 0.90)
 *   - Shallow CART Decision Tree Classifier on detrended targets with expanding-window TS-CV
 *   - Includes full clinical lab panels (all markers preserved) when present
 *
 * Usage:
 *   npx tsx scripts/analyze-correlations.ts <backup.json> [--labs data/local/legacy_import.json] [--out data/local/verified_insights.json]
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  buildDailyFeatureMatrixFromState,
  runThreeLayerCorrelationAnalysis,
} from '../src/utils/correlations';
import type { LabPanel } from '../src/types';

const args = process.argv.slice(2);
let outPath = path.resolve('data/local/verified_insights.json');
let labsPath = path.resolve('data/local/legacy_import.json');
let inputPath = '';

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out' && args[i + 1]) {
    outPath = path.resolve(args[i + 1]);
    i++;
  } else if (args[i] === '--labs' && args[i + 1]) {
    labsPath = path.resolve(args[i + 1]);
    i++;
  } else if (!args[i].startsWith('--') && !inputPath) {
    inputPath = path.resolve(args[i]);
  }
}

if (!inputPath) {
  if (fs.existsSync(labsPath)) {
    inputPath = labsPath;
  } else {
    console.error('Usage: npx tsx scripts/analyze-correlations.ts <backup.json> [--labs legacy_import.json] [--out data/local/verified_insights.json]');
    process.exit(1);
  }
}

const raw = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
const statePayload = raw?.state && typeof raw.state === 'object' ? raw.state : raw;

let labPanels: LabPanel[] = Array.isArray(raw?.labPanels) ? raw.labPanels : [];
if (labPanels.length === 0 && fs.existsSync(labsPath)) {
  const labRaw = JSON.parse(fs.readFileSync(labsPath, 'utf8'));
  if (Array.isArray(labRaw?.labPanels)) {
    labPanels = labRaw.labPanels;
  }
}

const { rows, features, targets } = buildDailyFeatureMatrixFromState(statePayload, labPanels);
const correlationInsights = runThreeLayerCorrelationAnalysis(rows, features, targets);
const artifactCount = correlationInsights.filter((i) => i.possibleArtifact).length;

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      version: 'eunoia-insights-v2',
      generatedAt: new Date().toISOString(),
      dailyRowsAnalyzed: rows.length,
      labPanelsIncluded: labPanels.length,
      featuresConsidered: features.length,
      targetsConsidered: targets.length,
      artifactFlagsCount: artifactCount,
      correlationInsights,
    },
    null,
    2
  ),
  'utf8'
);

console.log(`eunoia-insights-v2: analyzed ${rows.length} daily rows (+${labPanels.length} lab panels) across ${features.length} features × ${targets.length} targets.`);
console.log(`Found ${correlationInsights.length} insights (${artifactCount} flagged possibleArtifact) -> ${outPath}`);
