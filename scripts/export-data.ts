import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import dotenv from 'dotenv';
import {
  mergeHealthBatchIntoState,
  normalizeFitnessState,
  type FitnessState,
} from '../src/context/FitnessContext';
import type { DailyAggregatedMetrics } from '../src/services/appleHealth/types';
import {
  buildMlExportBundle,
  parseRfc4180Csv,
  validateMlExportBundle,
  type MlExportBundle,
} from '../src/utils/mlExport';

for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath)) {
    dotenv.config({ path: fullPath, override: false });
  }
}

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

function readLocalFirebaseConfig(): FirebaseAppletConfig {
  for (const filename of ['firebase-applet-config.json', 'firebase-applet-config.example.json']) {
    const filePath = path.resolve(process.cwd(), filename);
    if (fs.existsSync(filePath)) {
      try {
        return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as FirebaseAppletConfig;
      } catch {
        // ignore malformed fallback
      }
    }
  }
  return {};
}

function parseArgs(argv: string[]) {
  let fromJson: string | undefined;
  let outDir = path.resolve(process.cwd(), 'data');
  let validate = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--from-json' && argv[i + 1]) {
      fromJson = path.resolve(process.cwd(), argv[++i]);
    } else if ((arg === '--local-dir' || arg === '--out') && argv[i + 1]) {
      outDir = path.resolve(process.cwd(), argv[++i]);
    } else if (arg === '--validate') {
      validate = true;
    }
  }
  return { fromJson, outDir, validate };
}

async function signInFirebase(
  apiKey: string,
  email: string,
  password: string
): Promise<{ idToken: string; uid: string }> {
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Firebase Auth failed (${res.status}): ${body.slice(0, 200)}`);
  }
  const data = (await res.json()) as { idToken?: string; localId?: string };
  if (!data.idToken || !data.localId) {
    throw new Error('Firebase Auth response missing idToken or localId');
  }
  return { idToken: data.idToken, uid: data.localId };
}

function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    return Array.isArray(val.arrayValue?.values)
      ? val.arrayValue.values.map(decodeFirestoreValue)
      : [];
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val.mapValue?.fields || {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return null;
}

async function fetchFirestoreDoc(params: {
  projectId: string;
  databaseId: string;
  uid: string;
  idToken: string;
  docName: string;
}): Promise<Record<string, any> | null> {
  const dbId = params.databaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(params.projectId)}/databases/${encodeURIComponent(dbId)}/documents/users/${encodeURIComponent(params.uid)}/fitnessData/${encodeURIComponent(params.docName)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${params.idToken}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Firestore GET ${params.docName} failed (${res.status}): ${body.slice(0, 200)}`);
  }
  const doc = (await res.json()) as { fields?: Record<string, any> };
  if (!doc.fields) return null;
  const decoded: Record<string, any> = {};
  for (const [k, v] of Object.entries(doc.fields)) {
    decoded[k] = decodeFirestoreValue(v);
  }
  return decoded;
}

async function loadStateFromFirestore(): Promise<{
  state: FitnessState;
  dailyMetrics: DailyAggregatedMetrics[];
}> {
  const localCfg = readLocalFirebaseConfig();
  const apiKey = process.env.VITE_FIREBASE_API_KEY || localCfg.apiKey || '';
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID || localCfg.projectId || '';
  const databaseId =
    process.env.VITE_FIREBASE_DATABASE_ID || localCfg.firestoreDatabaseId || '(default)';
  const email = process.env.EUNOIA_FIREBASE_EMAIL || process.env.GARMIN_FIREBASE_EMAIL || '';
  const password =
    process.env.EUNOIA_FIREBASE_PASSWORD || process.env.GARMIN_FIREBASE_PASSWORD || '';

  if (!apiKey || !projectId || !email || !password) {
    throw new Error(
      'Missing Firebase credentials (EUNOIA_FIREBASE_EMAIL / EUNOIA_FIREBASE_PASSWORD or --from-json <path>)'
    );
  }

  const { idToken, uid } = await signInFirebase(apiKey, email, password);
  const stateDoc = await fetchFirestoreDoc({ projectId, databaseId, uid, idToken, docName: 'state' });
  const garminDoc = await fetchFirestoreDoc({
    projectId,
    databaseId,
    uid,
    idToken,
    docName: 'garmin',
  }).catch(() => null);

  let rawState: Partial<FitnessState> = {};
  const stateJsonStr =
    typeof stateDoc?.payloadJson === 'string'
      ? stateDoc.payloadJson
      : typeof stateDoc?.payload === 'string'
        ? stateDoc.payload
        : null;
  if (stateJsonStr) {
    rawState = JSON.parse(stateJsonStr);
  } else if (stateDoc && typeof stateDoc === 'object') {
    rawState = stateDoc as Partial<FitnessState>;
  }

  let state = normalizeFitnessState(rawState);
  let dailyMetrics: DailyAggregatedMetrics[] = [];
  const garminJsonStr =
    typeof garminDoc?.payloadJson === 'string'
      ? garminDoc.payloadJson
      : typeof garminDoc?.payload === 'string'
        ? garminDoc.payload
        : null;
  if (garminJsonStr) {
    try {
      const parsedGarmin = JSON.parse(garminJsonStr);
      if (Array.isArray(parsedGarmin?.dailyMetrics)) {
        dailyMetrics = parsedGarmin.dailyMetrics;
      }
      const merged = mergeHealthBatchIntoState(state, {
        cardio: parsedGarmin?.cardio,
        workouts: parsedGarmin?.workouts,
        weights: parsedGarmin?.weights,
        sleep: parsedGarmin?.sleep,
      });
      state = merged.nextState;
    } catch {
      // ignore malformed garmin payload
    }
  } else if (Array.isArray(garminDoc?.dailyMetrics)) {
    dailyMetrics = garminDoc.dailyMetrics;
  }

  return { state, dailyMetrics };
}

function writeSqliteDatabase(dbPath: string, bundle: MlExportBundle): void {
  if (fs.existsSync(dbPath)) {
    fs.unlinkSync(dbPath);
  }
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;');
    for (const table of bundle.schema.tables) {
      const colDefs = table.columns
        .map((col) => {
          const sqlType =
            col.type === 'number' ? 'REAL' : col.type === 'boolean' ? 'INTEGER' : 'TEXT';
          return `"${col.name}" ${sqlType}`;
        })
        .join(', ');
      db.exec(`CREATE TABLE "${table.name}" (${colDefs});`);

      const parsed = parseRfc4180Csv(bundle.files[table.file] || '');
      if (parsed.rows.length === 0) continue;

      const placeholders = table.columns.map(() => '?').join(', ');
      const stmt = db.prepare(`INSERT INTO "${table.name}" VALUES (${placeholders})`);

      db.exec('BEGIN');
      try {
        for (const row of parsed.rows) {
          const values = table.columns.map((col, idx) => {
            const raw = row[idx] ?? '';
            if (raw === '') return null;
            if (col.type === 'number') {
              const n = Number(raw);
              return Number.isFinite(n) ? n : null;
            }
            if (col.type === 'boolean') {
              return raw === 'true' ? 1 : 0;
            }
            return raw;
          });
          stmt.run(...values);
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    }
  } finally {
    db.close();
  }
}

function validateOutputDir(outDir: string, bundle: MlExportBundle): string[] {
  const errors: string[] = [];
  const bundleCheck = validateMlExportBundle(bundle);
  if (!bundleCheck.valid) {
    errors.push(...bundleCheck.errors);
  }

  for (const filename of Object.keys(bundle.files)) {
    if (!fs.existsSync(path.join(outDir, filename))) {
      errors.push(`Missing output file: ${filename}`);
    }
  }

  const dbPath = path.join(outDir, 'eunoia.sqlite');
  if (!fs.existsSync(dbPath)) {
    errors.push('Missing eunoia.sqlite');
    return errors;
  }

  const db = new DatabaseSync(dbPath);
  try {
    const existingTables = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type='table'")
        .all()
        .map((r: any) => String(r.name))
    );
    for (const table of bundle.schema.tables) {
      if (!existingTables.has(table.name)) {
        errors.push(`SQLite missing table ${table.name}`);
        continue;
      }
      const row = db.prepare(`SELECT COUNT(*) AS cnt FROM "${table.name}"`).get() as {
        cnt?: number;
      };
      if (Number(row?.cnt) !== table.rowCount) {
        errors.push(
          `SQLite row count mismatch for ${table.name}: expected ${table.rowCount}, got ${row?.cnt}`
        );
      }
    }
  } finally {
    db.close();
  }

  return errors;
}

async function main() {
  const { fromJson, outDir, validate } = parseArgs(process.argv.slice(2));

  let state: FitnessState;
  let dailyMetrics: DailyAggregatedMetrics[] = [];

  if (fromJson) {
    const raw = fs.readFileSync(fromJson, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(`Invalid snapshot JSON in ${fromJson}`);
    }
    state = normalizeFitnessState(parsed as Partial<FitnessState>);
    if (Array.isArray(parsed.dailyMetrics)) {
      dailyMetrics = parsed.dailyMetrics;
    }
  } else {
    const loaded = await loadStateFromFirestore();
    state = loaded.state;
    dailyMetrics = loaded.dailyMetrics;
  }

  const bundle = buildMlExportBundle(state, { dailyMetrics });

  fs.mkdirSync(outDir, { recursive: true });
  for (const [filename, content] of Object.entries(bundle.files)) {
    fs.writeFileSync(path.join(outDir, filename), content, 'utf-8');
  }

  const dbPath = path.join(outDir, 'eunoia.sqlite');
  writeSqliteDatabase(dbPath, bundle);

  if (validate) {
    const errors = validateOutputDir(outDir, bundle);
    if (errors.length > 0) {
      console.error('ML export validation FAILED:\n' + errors.map((e) => `  - ${e}`).join('\n'));
      process.exit(1);
    }
  }

  console.log(
    `Exported ${bundle.summary.tables} ML tables (${bundle.summary.totalRows} rows) + eunoia.sqlite to ${outDir}${
      validate ? ' [VALIDATED]' : ''
    }`
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
