import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isFinancialSheetName,
  mergeLegacyImportIntoState,
  parseSpreadsheetDate,
  parseSpreadsheetNumber,
} from './legacyImport';
import { normalizeFitnessState } from '../context/FitnessContext';

test('isFinancialSheetName strictly blocks Portuguese and English financial sheets', () => {
  assert.equal(isFinancialSheetName('Saúde Financeira'), true);
  assert.equal(isFinancialSheetName('Cartão de Crédito'), true);
  assert.equal(isFinancialSheetName('Gastos Mensais'), true);
  assert.equal(isFinancialSheetName('Saúde Física'), false);
  assert.equal(isFinancialSheetName('Hábitos'), false);
  assert.equal(isFinancialSheetName('Bike'), false);
});

test('parseSpreadsheetDate and parseSpreadsheetNumber clamp Excel errors and parse serial dates', () => {
  assert.equal(parseSpreadsheetDate('45497.0'), '2024-07-24');
  assert.equal(parseSpreadsheetDate('20/02/23'), '2023-02-20');
  assert.equal(parseSpreadsheetDate('#DIV/0!'), null);
  assert.equal(parseSpreadsheetNumber('70,5'), 70.5);
  assert.equal(parseSpreadsheetNumber('#N/A'), null);
  assert.equal(parseSpreadsheetNumber('#DIV/0!'), null);
});

test('mergeLegacyImportIntoState performs non-destructive union merge without overwriting existing weigh-ins', () => {
  const base = normalizeFitnessState(null);
  base.weights = [{ date: '2026-01-01', weightKg: 75.5, notes: 'Manual scale' }];
  base.habits = [
    {
      id: 'h-med',
      title: 'Meditação',
      purpose: 'Daily stillness',
      area: 'health',
      frequency: 'daily',
      targetDaysPerWeek: 7,
      triggerCue: 'Morning',
      minimumViableAction: '5 min breathwork',
      timeOfDay: 'morning',
      isNonNegotiable: true,
      completedDates: ['2026-01-02'],
      createdAt: '2026-01-01T00:00:00Z',
    },
  ];

  const { nextState, counts } = mergeLegacyImportIntoState(base, {
    weights: [
      { date: '2026-01-01', weightKg: 74.0, notes: 'Legacy should not overwrite' },
      { date: '2025-12-30', weightKg: 76.2 },
    ],
    habits: [
      {
        id: 'legacy-h1',
        title: 'Meditação',
        purpose: 'Legacy',
        area: 'health',
        frequency: 'daily',
        targetDaysPerWeek: 7,
        triggerCue: 'Daily',
        minimumViableAction: 'Meditate',
        timeOfDay: 'anytime',
        isNonNegotiable: false,
        completedDates: ['2025-12-31', '2026-01-02'],
        createdAt: '2026-01-01T00:00:00Z',
      },
    ],
    correlationInsights: [
      {
        id: 'ins-1',
        layer: 'missingness',
        feature: 'Logging Sleep',
        target: 'Mood Pleasantness',
        direction: 'positive',
        effectSize: 0.72,
        effectLabel: 'd = +0.72',
        qValue: 0.02,
        sampleSize: 45,
        summary: 'Days when sleep is logged show higher mood.',
        category: 'biometrics',
      },
    ],
  });

  assert.equal(counts.weightsAdded, 1);
  assert.equal(counts.habitsMerged, 1);
  assert.equal(counts.insightsLoaded, 1);
  // Existing manual weigh-in preserved
  assert.equal(nextState.weights.find((w) => w.date === '2026-01-01')?.weightKg, 75.5);
  assert.equal(nextState.weights.find((w) => w.date === '2025-12-30')?.weightKg, 76.2);
  // Habit dates union-merged cleanly
  assert.deepEqual(nextState.habits[0].completedDates, ['2025-12-31', '2026-01-02']);
  assert.equal(nextState.correlationInsights.length, 1);
});
