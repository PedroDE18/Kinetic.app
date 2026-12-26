import { unzipSync, strFromU8 } from 'fflate';
import type { FitnessState } from '../context/FitnessContext';
import {
  BodyMeasurementRecord,
  CardioSession,
  CompletedWorkout,
  EunoiaHabit,
  LabPanel,
  VerifiedCorrelationInsight,
  WeightRecord,
} from '../types';

export interface LegacyImportBundle {
  version: 'eunoia-legacy-v1';
  importedAt: string;
  skippedFinancialSheets: string[];
  weights: WeightRecord[];
  cardioSessions: CardioSession[];
  completedWorkouts: CompletedWorkout[];
  habits: EunoiaHabit[];
  labPanels: LabPanel[];
  bodyMeasurements: BodyMeasurementRecord[];
  correlationInsights?: VerifiedCorrelationInsight[];
}

const FINANCIAL_SHEET_PATTERNS = [
  /financ/i,
  /cart[aã]o/i,
  /gast/i,
  /despes/i,
  /receit/i,
  /sal[aá]rio/i,
  /budget/i,
  /credit/i,
  /money/i,
  /conta/i,
];

const ERROR_CELL_RE = /^#(DIV\/0!|N\/A|VALUE!|REF!|NAME\?|NUM!|NULL!)$/i;

/**
 * Checks whether a worksheet name looks financial and MUST be excluded for privacy.
 */
export function isFinancialSheetName(name: string): boolean {
  return FINANCIAL_SHEET_PATTERNS.some((re) => re.test(name));
}

/**
 * Converts Excel serial date (1899-12-30 epoch) or DD/MM/YY(YY) / YYYY-MM-DD string into YYYY-MM-DD.
 */
export function parseSpreadsheetDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || ERROR_CELL_RE.test(trimmed)) return null;

  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }

  // DD/MM/YY or DD/MM/YYYY
  const brMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (brMatch) {
    const day = Number(brMatch[1]);
    const month = Number(brMatch[2]);
    let year = Number(brMatch[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // Excel serial number (valid range: 2000-01-01 = 36526 .. 2040-12-31 = 51500)
  const num = Number(trimmed);
  if (Number.isFinite(num) && num >= 36526 && num <= 55000) {
    const epochMs = Date.UTC(1899, 11, 30);
    const d = new Date(epochMs + Math.round(num) * 86_400_000);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }

  return null;
}

/**
 * Safely parses a spreadsheet numeric cell, clamping Excel error tokens (#DIV/0!, #N/A) and NaN.
 */
export function parseSpreadsheetNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || ERROR_CELL_RE.test(trimmed)) return null;
  const normalized = trimmed.replace(/\s+/g, '').replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

type SheetGrid = Map<number, Map<number, string>>; // 1-based row -> 0-based col -> string

function colRefToIndex(ref: string): number {
  const m = ref.match(/^([A-Z]+)/i);
  if (!m) return 0;
  let idx = 0;
  for (const ch of m[1].toUpperCase()) {
    idx = idx * 26 + (ch.charCodeAt(0) - 64);
  }
  return idx - 1;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m: RegExpExecArray | null;
  while ((m = siRe.exec(xml)) !== null) {
    const tParts: string[] = [];
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tm: RegExpExecArray | null;
    while ((tm = tRe.exec(m[1])) !== null) {
      tParts.push(decodeXmlEntities(tm[1]));
    }
    strings.push(tParts.join(''));
  }
  return strings;
}

function parseWorksheetXml(xml: string, sharedStrings: string[]): SheetGrid {
  const grid: SheetGrid = new Map();
  const rowRe = /<row\b[^>]*\br="(\d+)"[^>]*>([\s\S]*?)<\/row>/g;
  let rm: RegExpExecArray | null;

  while ((rm = rowRe.exec(xml)) !== null) {
    const rowNum = Number(rm[1]);
    const rowMap = new Map<number, string>();
    const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm: RegExpExecArray | null;

    while ((cm = cellRe.exec(rm[2])) !== null) {
      const attrs = cm[1];
      const body = cm[2];
      if (!body) continue; // Self-closing empty cell <c .../>
      const refMatch = attrs.match(/\br="([A-Z]+\d+)"/i);
      if (!refMatch) continue;
      const col = colRefToIndex(refMatch[1]);
      const typeMatch = attrs.match(/\bt="([^"]+)"/);
      const cellType = typeMatch ? typeMatch[1] : '';

      if (cellType === 'e') continue; // Excel error cell (#DIV/0!, #N/A)

      let val = '';
      if (cellType === 'inlineStr') {
        const tMatch = body.match(/<t\b[^>]*>([\s\S]*?)<\/t>/);
        val = tMatch ? decodeXmlEntities(tMatch[1]) : '';
      } else {
        const vMatch = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        if (!vMatch) continue;
        if (cellType === 's') {
          const idx = Number(vMatch[1]);
          val = Number.isFinite(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : '';
        } else {
          val = decodeXmlEntities(vMatch[1]);
        }
      }

      if (val !== '' && !ERROR_CELL_RE.test(val.trim())) {
        rowMap.set(col, val);
      }
    }

    if (rowMap.size > 0) {
      grid.set(rowNum, rowMap);
    }
  }
  return grid;
}

/**
 * Extracts non-financial worksheets from an XLSX Uint8Array using fflate (zero extra dependencies).
 */
export function readXlsxSheets(bytes: Uint8Array): {
  sheets: Map<string, SheetGrid>;
  skippedFinancialSheets: string[];
} {
  const archive = unzipSync(bytes);
  const workbookBytes = archive['xl/workbook.xml'];
  const relsBytes = archive['xl/_rels/workbook.xml.rels'];
  if (!workbookBytes || !relsBytes) {
    return { sheets: new Map(), skippedFinancialSheets: [] };
  }

  const workbookXml = strFromU8(workbookBytes);
  const relsXml = strFromU8(relsBytes);
  const sharedStrings = archive['xl/sharedStrings.xml']
    ? extractSharedStrings(strFromU8(archive['xl/sharedStrings.xml']))
    : [];

  const relMap = new Map<string, string>();
  const relRe = /<Relationship\b([^>]+)\/>/g;
  let rMatch: RegExpExecArray | null;
  while ((rMatch = relRe.exec(relsXml)) !== null) {
    const id = rMatch[1].match(/\bId="([^"]+)"/)?.[1];
    const target = rMatch[1].match(/\bTarget="([^"]+)"/)?.[1];
    if (id && target) {
      relMap.set(id, target.replace(/^\/+/, ''));
    }
  }

  const sheets = new Map<string, SheetGrid>();
  const skippedFinancialSheets: string[] = [];

  const sheetRe = /<sheet\b([^>]+)\/>/g;
  let sMatch: RegExpExecArray | null;
  while ((sMatch = sheetRe.exec(workbookXml)) !== null) {
    const name = decodeXmlEntities(sMatch[1].match(/\bname="([^"]+)"/)?.[1] || '');
    const rid = sMatch[1].match(/\br:id="([^"]+)"/)?.[1];
    if (!name || !rid) continue;

    if (isFinancialSheetName(name)) {
      skippedFinancialSheets.push(name);
      continue;
    }

    const target = relMap.get(rid);
    if (!target) continue;
    const fullPath = target.startsWith('xl/') ? target : `xl/${target}`;
    const wsBytes = archive[fullPath];
    if (!wsBytes) continue;

    sheets.set(name, parseWorksheetXml(strFromU8(wsBytes), sharedStrings));
  }

  return { sheets, skippedFinancialSheets };
}

const LAB_MARKER_ALIASES: Array<[RegExp, string]> = [
  [/^glicose$/i, 'glucose'],
  [/hb\s*a1c|hemoglobina\s*glicada/i, 'hba1c'],
  [/insulina/i, 'insulin'],
  [/colesterol\s*total/i, 'totalCholesterol'],
  [/^hdl/i, 'hdl'],
  [/^ldl/i, 'ldl'],
  [/triglic/i, 'triglycerides'],
  [/apob/i, 'apoB'],
  [/creatinina/i, 'creatinine'],
  [/ur[eé]ia/i, 'urea'],
  [/\b(tgo|ast)\b/i, 'ast'],
  [/\b(tgp|alt)\b/i, 'alt'],
  [/\bggt\b|gama\s*gt/i, 'ggt'],
  [/[aá]cido\s*[uú]rico/i, 'uricAcid'],
  [/^hemoglobina$/i, 'hemoglobin'],
  [/hemat[oó]crito/i, 'hematocrit'],
  [/neutr[oó]filos/i, 'neutrophils'],
  [/linf[oó]citos/i, 'lymphocytes'],
  [/mon[oó]citos/i, 'monocytes'],
  [/plaquetas/i, 'platelets'],
  [/\b(pcr|crp)\b/i, 'crp'],
  [/^tsh/i, 'tsh'],
  [/t4\s*livre/i, 'freeT4'],
  [/testosterona/i, 'testosterone'],
  [/cortisol/i, 'cortisol'],
  [/vitamina\s*d|25\s*oh/i, 'vitaminD'],
  [/vitamina\s*b12|b12/i, 'vitaminB12'],
  [/ferritina/i, 'ferritin'],
];

function mapLabMarkerKey(rawLabel: string): string | null {
  const clean = rawLabel.trim();
  if (!clean) return null;
  for (const [re, key] of LAB_MARKER_ALIASES) {
    if (re.test(clean)) return key;
  }
  return null;
}

/**
 * Parses one or more legacy Eunoia XLSX workbooks (Fitness_Tracker.xlsx, Theme_System_Journal.xlsx)
 * into a clean, privacy-safe LegacyImportBundle.
 */
export function parseLegacyWorkbooks(workbooks: Uint8Array[]): LegacyImportBundle {
  const skippedFinancialSheets: string[] = [];
  const weightsByDate = new Map<string, WeightRecord>();
  const cardioSessions: CardioSession[] = [];
  const completedWorkouts: CompletedWorkout[] = [];
  const habitsByTitle = new Map<string, Set<string>>();
  const labPanelsByDate = new Map<string, LabPanel>();
  const measurementsByDate = new Map<string, BodyMeasurementRecord>();

  for (const bytes of workbooks) {
    const { sheets, skippedFinancialSheets: skipped } = readXlsxSheets(bytes);
    skippedFinancialSheets.push(...skipped);

    // 1. Bike sheet -> CardioSession[]
    const bikeSheet = sheets.get('Bike');
    if (bikeSheet) {
      let headerRow = -1;
      for (const [r, cols] of bikeSheet.entries()) {
        if ((cols.get(0) || '').toUpperCase().includes('DATA')) {
          headerRow = r;
          break;
        }
      }
      if (headerRow > 0) {
        let idx = 0;
        for (const [r, cols] of bikeSheet.entries()) {
          if (r <= headerRow + 1) continue;
          const date = parseSpreadsheetDate(cols.get(0));
          const distKm = parseSpreadsheetNumber(cols.get(1));
          const durFraction = parseSpreadsheetNumber(cols.get(2));
          if (!date || (distKm === null && durFraction === null)) continue;
          const durationMinutes =
            durFraction !== null
              ? durFraction < 2
                ? Math.round(durFraction * 1440)
                : Math.round(durFraction)
              : 0;
          const kcal = parseSpreadsheetNumber(cols.get(11)) ?? undefined;
          if ((distKm || 0) <= 0 && durationMinutes <= 0) continue;
          idx++;
          cardioSessions.push({
            id: `legacy-bike-${date}-${idx}`,
            type: 'cycling',
            date,
            durationMinutes: Math.max(1, durationMinutes),
            distanceKm: distKm !== null ? Number(distKm.toFixed(2)) : undefined,
            caloriesBurned: kcal !== undefined ? Math.round(kcal) : Math.max(1, durationMinutes) * 8,
            notes: 'Imported from legacy Bike sheet',
          });
        }
      }
    }

    // 2. Body Measurement sheet -> BodyMeasurementRecord[]
    const bmSheet = sheets.get('Body Measurement');
    if (bmSheet) {
      const dateRow = bmSheet.get(1);
      if (dateRow) {
        const colDates = new Map<number, string>();
        for (const [c, val] of dateRow.entries()) {
          const d = parseSpreadsheetDate(val);
          if (d) colDates.set(c, d);
        }
        let currentPart = '';
        for (const [r, cols] of bmSheet.entries()) {
          if (r <= 1) continue;
          const partRaw = (cols.get(1) || '').trim();
          const sideRaw = (cols.get(2) || '').trim();
          if (partRaw) currentPart = partRaw;
          if (!currentPart) continue;
          const key = sideRaw ? `${currentPart} (${sideRaw})` : currentPart;

          for (const [col, date] of colDates.entries()) {
            const val = parseSpreadsheetNumber(cols.get(col));
            if (val === null || val <= 0 || val > 300) continue;
            const rec = measurementsByDate.get(date) || {
              id: `legacy-bm-${date}`,
              date,
              measurementsCm: {},
            };
            rec.measurementsCm[key] = Number(val.toFixed(1));
            measurementsByDate.set(date, rec);
          }
        }
      }
    }

    // 3. Hábitos sheet -> EunoiaHabit[]
    const habitSheet = sheets.get('Hábitos');
    if (habitSheet) {
      const titleRow = habitSheet.get(2);
      if (titleRow) {
        const colHabits = new Map<number, string>();
        for (const [c, title] of titleRow.entries()) {
          const clean = title.trim();
          if (c >= 1 && clean) {
            colHabits.set(c, clean);
            if (!habitsByTitle.has(clean)) habitsByTitle.set(clean, new Set());
          }
        }
        for (const [r, cols] of habitSheet.entries()) {
          if (r < 6) continue;
          const date = parseSpreadsheetDate(cols.get(0));
          if (!date) continue;
          for (const [c, title] of colHabits.entries()) {
            const flag = parseSpreadsheetNumber(cols.get(c));
            if (flag !== null && flag >= 1) {
              habitsByTitle.get(title)!.add(date);
            }
          }
        }
      }
    }

    // 4. Saúde Física sheet -> Running, Daily Weights, Lab Panels
    const healthSheet = sheets.get('Saúde Física');
    if (healthSheet) {
      const sortedRows = Array.from(healthSheet.keys()).sort((a, b) => a - b);

      // 4a. Running block ("CORRIDAS")
      const runStartRow = sortedRows.find((r) =>
        (healthSheet.get(r)?.get(0) || '').toUpperCase().includes('CORRIDA')
      );
      if (runStartRow !== undefined) {
        const runDatesRow = healthSheet.get(runStartRow)!;
        const distRow = healthSheet.get(runStartRow + 1);
        const durRow = healthSheet.get(runStartRow + 2);
        const hrRow = sortedRows
          .filter((r) => r > runStartRow && r < runStartRow + 10)
          .map((r) => healthSheet.get(r)!)
          .find((row) => (row.get(0) || '').toUpperCase().includes('FC'));

        let runIdx = 0;
        for (const [col, rawDate] of runDatesRow.entries()) {
          if (col < 3) continue;
          const date = parseSpreadsheetDate(rawDate);
          if (!date) continue;
          const distKm = parseSpreadsheetNumber(distRow?.get(col));
          const durRaw = parseSpreadsheetNumber(durRow?.get(col));
          const hr = parseSpreadsheetNumber(hrRow?.get(col));
          if ((distKm === null || distKm <= 0) && (durRaw === null || durRaw <= 0)) continue;
          const durationMinutes =
            durRaw !== null
              ? durRaw < 2
                ? Math.round(durRaw * 1440)
                : Math.round(durRaw)
              : Math.max(1, Math.round((distKm || 0) * 6));
          runIdx++;
          cardioSessions.push({
            id: `legacy-run-${date}-${runIdx}`,
            type: 'running',
            date,
            durationMinutes: Math.max(1, durationMinutes),
            distanceKm: distKm !== null && distKm > 0 ? Number(distKm.toFixed(2)) : undefined,
            caloriesBurned: Math.round(Math.max(1, durationMinutes) * 10),
            avgHeartRateBpm: hr !== null && hr > 40 && hr < 230 ? Math.round(hr) : undefined,
            notes: 'Imported from legacy Saúde Física sheet',
          });
        }
      }

      // 4b. Daily Weights ("PESO REAL") + Body Fat % ("GORDURA CORPORAL")
      const weightRowIdx = sortedRows.find((r) =>
        (healthSheet.get(r)?.get(0) || '').toUpperCase().includes('PESO REAL')
      );
      if (weightRowIdx !== undefined) {
        // Date header may be 1 or 2 rows above PESO REAL (e.g. BIO-IMPEDANCIA row)
        const weightDateRow = [weightRowIdx - 1, weightRowIdx - 2, weightRowIdx - 3]
          .map((r) => healthSheet.get(r))
          .find((row) => {
            if (!row) return false;
            let dateHits = 0;
            for (const v of row.values()) {
              if (parseSpreadsheetDate(v)) dateHits++;
            }
            return dateHits >= 2;
          });
        const weightValRow = healthSheet.get(weightRowIdx);
        const bfRowIdx = sortedRows.find(
          (r) =>
            r > weightRowIdx &&
            r <= weightRowIdx + 5 &&
            (healthSheet.get(r)?.get(0) || '').toUpperCase().includes('GORDURA CORPORAL')
        );
        const bfValRow = bfRowIdx !== undefined ? healthSheet.get(bfRowIdx) : undefined;

        if (weightDateRow && weightValRow) {
          for (const [col, rawDate] of weightDateRow.entries()) {
            const date = parseSpreadsheetDate(rawDate);
            const kg = parseSpreadsheetNumber(weightValRow.get(col));
            if (date && kg !== null && kg >= 30 && kg <= 250) {
              const bfRaw = parseSpreadsheetNumber(bfValRow?.get(col));
              const bodyFatPct =
                bfRaw !== null && bfRaw > 0
                  ? Number((bfRaw < 1 ? bfRaw * 100 : bfRaw).toFixed(1))
                  : undefined;
              weightsByDate.set(date, {
                date,
                weightKg: Number(kg.toFixed(2)),
                bodyFatPct: bodyFatPct && bodyFatPct >= 3 && bodyFatPct <= 60 ? bodyFatPct : undefined,
                notes: 'Imported from legacy sheet',
              });
            }
          }
        }
      }

      // 4c. Lab Panels ("LABORATÓRIO")
      const labHeaderRow = sortedRows.find((r) =>
        (healthSheet.get(r)?.get(0) || '').toUpperCase().includes('LABORAT')
      );
      if (labHeaderRow !== undefined) {
        const dateRow = healthSheet.get(labHeaderRow)!;
        const colDates = new Map<number, string>();
        for (const [col, raw] of dateRow.entries()) {
          const d = parseSpreadsheetDate(raw);
          if (d) colDates.set(col, d);
        }

        for (const r of sortedRows) {
          if (r <= labHeaderRow) continue;
          const cols = healthSheet.get(r)!;
          const rawName = cols.get(0) || '';
          const unitRaw = (cols.get(1) || '').toLowerCase();
          // Skip urine glucose (g/L) so we don't collide with serum fasting glucose (mg/dL)
          if (unitRaw.includes('g/l')) continue;
          const markerKey = mapLabMarkerKey(rawName);
          if (!markerKey) continue;

          for (const [col, date] of colDates.entries()) {
            const val = parseSpreadsheetNumber(cols.get(col));
            if (val === null || val <= 0) continue;
            const panel = labPanelsByDate.get(date) || {
              id: `legacy-lab-${date}`,
              date,
              source: 'Legacy Saúde Física',
              markers: {},
            };
            if (panel.markers[markerKey] === undefined) {
              panel.markers[markerKey] = Number(val.toFixed(3));
            }
            labPanelsByDate.set(date, panel);
          }
        }
      }
    }
  }

  const habits: EunoiaHabit[] = Array.from(habitsByTitle.entries()).map(([title, datesSet], idx) => ({
    id: `legacy-habit-${idx + 1}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    title,
    purpose: 'Imported from legacy Hábitos sheet',
    area: 'health',
    frequency: 'daily',
    targetDaysPerWeek: 7,
    triggerCue: 'Daily routine',
    minimumViableAction: title,
    timeOfDay: 'anytime',
    isNonNegotiable: false,
    completedDates: Array.from(datesSet).sort(),
    createdAt: new Date().toISOString(),
  }));

  return {
    version: 'eunoia-legacy-v1',
    importedAt: new Date().toISOString(),
    skippedFinancialSheets,
    weights: Array.from(weightsByDate.values()).sort((a, b) => a.date.localeCompare(b.date)),
    cardioSessions: cardioSessions.sort((a, b) => a.date.localeCompare(b.date)),
    completedWorkouts,
    habits,
    labPanels: Array.from(labPanelsByDate.values()).sort((a, b) => a.date.localeCompare(b.date)),
    bodyMeasurements: Array.from(measurementsByDate.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
  };
}

/**
 * Non-destructively merges an imported legacy/insights JSON payload into existing FitnessState.
 * Never overwrites existing manual weigh-ins or wipes existing records (Invariant #8).
 */
export function mergeLegacyImportIntoState(
  current: FitnessState,
  payload: Partial<LegacyImportBundle> & { correlationInsights?: VerifiedCorrelationInsight[] }
): {
  nextState: FitnessState;
  counts: {
    weightsAdded: number;
    cardioAdded: number;
    workoutsAdded: number;
    habitsMerged: number;
    insightsLoaded: number;
  };
} {
  // 1. Weights: keep existing dates untouched, add only new dates
  const existingWeightDates = new Set(current.weights.map((w) => w.date));
  const addedWeights = (payload.weights || []).filter(
    (w) => w?.date && typeof w.weightKg === 'number' && !existingWeightDates.has(w.date)
  );
  const weights = [...current.weights, ...addedWeights].sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  // 2. Cardio: deduplicate by id
  const existingCardioIds = new Set(current.cardioSessions.map((c) => c.id));
  const addedCardio = (payload.cardioSessions || []).filter(
    (c) => c?.id && !existingCardioIds.has(c.id)
  );
  const cardioSessions = [...current.cardioSessions, ...addedCardio];

  // 3. Workouts: deduplicate by id
  const existingWorkoutIds = new Set(current.completedWorkouts.map((w) => w.id));
  const addedWorkouts = (payload.completedWorkouts || []).filter(
    (w) => w?.id && !existingWorkoutIds.has(w.id)
  );
  const completedWorkouts = [...current.completedWorkouts, ...addedWorkouts];

  // 4. Habits: merge completedDates by case-insensitive title match, or append new habits
  const nextHabits = current.habits.map((h) => ({ ...h, completedDates: [...h.completedDates] }));
  let habitsMerged = 0;
  for (const incoming of payload.habits || []) {
    if (!incoming?.title) continue;
    const existing = nextHabits.find(
      (h) => h.title.trim().toLowerCase() === incoming.title.trim().toLowerCase()
    );
    if (existing) {
      const mergedDates = Array.from(
        new Set([...existing.completedDates, ...(incoming.completedDates || [])])
      ).sort();
      existing.completedDates = mergedDates;
      habitsMerged++;
    } else {
      nextHabits.push(incoming);
      habitsMerged++;
    }
  }

  // 5. Verified ML Insights: replace if non-empty array provided
  const incomingInsights = Array.isArray(payload.correlationInsights)
    ? payload.correlationInsights
    : undefined;

  return {
    nextState: {
      ...current,
      weights,
      cardioSessions,
      completedWorkouts,
      habits: nextHabits,
      correlationInsights:
        incomingInsights && incomingInsights.length > 0
          ? incomingInsights
          : current.correlationInsights,
    },
    counts: {
      weightsAdded: addedWeights.length,
      cardioAdded: addedCardio.length,
      workoutsAdded: addedWorkouts.length,
      habitsMerged,
      insightsLoaded: incomingInsights?.length || 0,
    },
  };
}
