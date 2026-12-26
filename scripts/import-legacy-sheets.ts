#!/usr/bin/env npx tsx
/**
 * Local privacy-preserving CLI to convert legacy Excel workbooks
 * (Fitness_Tracker.xlsx, Theme_System_Journal.xlsx) into a gitignored
 * JSON bundle ready for Eunoia's Settings -> Data importer.
 *
 * Usage:
 *   npx tsx scripts/import-legacy-sheets.ts <workbook1.xlsx> [workbook2.xlsx ...] [--out data/local/legacy_import.json]
 *
 * Financial sheets ("Saúde Financeira", credit cards, budgets, etc.) are strictly excluded.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parseLegacyWorkbooks } from '../src/utils/legacyImport';

const args = process.argv.slice(2);
let outPath = path.resolve('data/local/legacy_import.json');
const inputPaths: string[] = [];

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out' && args[i + 1]) {
    outPath = path.resolve(args[i + 1]);
    i++;
  } else if (!args[i].startsWith('--')) {
    inputPaths.push(path.resolve(args[i]));
  }
}

if (inputPaths.length === 0) {
  console.error('Usage: npx tsx scripts/import-legacy-sheets.ts <file1.xlsx> [file2.xlsx ...] [--out path.json]');
  process.exit(1);
}

const buffers: Uint8Array[] = [];
for (const p of inputPaths) {
  if (!fs.existsSync(p)) {
    console.error(`File not found: ${p}`);
    process.exit(1);
  }
  buffers.push(new Uint8Array(fs.readFileSync(p)));
}

const bundle = parseLegacyWorkbooks(buffers);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(bundle, null, 2), 'utf8');

console.log(`Legacy import written to ${outPath}`);
console.log(
  JSON.stringify(
    {
      weights: bundle.weights.length,
      cardioSessions: bundle.cardioSessions.length,
      completedWorkouts: bundle.completedWorkouts.length,
      habits: bundle.habits.length,
      labPanels: bundle.labPanels.length,
      bodyMeasurements: bundle.bodyMeasurements.length,
      skippedFinancialSheets: bundle.skippedFinancialSheets,
    },
    null,
    2
  )
);
