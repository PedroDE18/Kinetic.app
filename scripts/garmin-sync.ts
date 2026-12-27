import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import {
  computeDateRange,
  GARMIN_PERSONAL_API_BASE_URL,
  GarminNormalizedSyncPayload,
  syncFromGarminPersonalApi,
} from '../src/services/garminSync';
import { parseGarminFitBuffer } from '../src/services/garminFitParser';

// Load local env overrides without clobbering CI/shell environment variables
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

function parseCliArgs(argv: string[]) {
  let dryRun = false;
  let days: number | undefined;
  let outPath: string | undefined;
  let includeFit = true;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--no-fit') {
      includeFit = false;
    } else if (arg === '--days' && argv[i + 1]) {
      days = Number(argv[++i]);
    } else if (arg === '--out' && argv[i + 1]) {
      outPath = argv[++i];
    }
  }
  return { dryRun, days, outPath, includeFit };
}

async function signInFirebaseWithPassword(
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
    throw new Error(`Firebase Auth sign-in failed (${res.status}): ${body.slice(0, 200)}`);
  }

  const data = (await res.json()) as { idToken?: string; localId?: string };
  if (!data.idToken || !data.localId) {
    throw new Error('Firebase Auth response missing idToken or localId.');
  }
  return { idToken: data.idToken, uid: data.localId };
}

async function writeGarminSyncToFirestore(params: {
  projectId: string;
  databaseId: string;
  uid: string;
  idToken: string;
  payload: GarminNormalizedSyncPayload;
}): Promise<void> {
  const { projectId, databaseId, uid, idToken, payload } = params;
  const dbId = databaseId || '(default)';
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents/users/${encodeURIComponent(uid)}/fitnessData/garmin`;

  const payloadJson = JSON.stringify(payload);
  // Enforce firestore.rules payloadJson length constraint (<= 800,000)
  if (payloadJson.length > 800_000) {
    throw new Error(`Normalized Garmin payload exceeds Firestore 800KB limit (${payloadJson.length} bytes).`);
  }

  const res = await fetch(docUrl, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: {
        userId: { stringValue: uid },
        updatedAt: { stringValue: payload.syncedAt },
        payloadJson: { stringValue: payloadJson },
        version: { integerValue: '1' },
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Firestore upsert failed (${res.status}): ${body.slice(0, 300)}`);
  }
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const garminApiKey = process.env.GARMIN_PERSONAL_API_KEY?.trim() || '';
  if (!garminApiKey) {
    throw new Error('Missing GARMIN_PERSONAL_API_KEY environment variable.');
  }

  const days = args.days || Number(process.env.GARMIN_SYNC_DAYS || '14') || 14;
  const baseUrl = process.env.GARMIN_API_BASE_URL?.trim() || GARMIN_PERSONAL_API_BASE_URL;
  const { startDate, endDate } = computeDateRange(days);

  console.log(`[garmin-sync] Fetching Garmin Personal API data (${startDate} -> ${endDate}${args.includeFit ? ', with .FIT telemetry' : ', JSON-only'})...`);
  const payload = await syncFromGarminPersonalApi({
    apiKey: garminApiKey,
    startDate,
    endDate,
    baseUrl,
    includeFit: args.includeFit,
    fitParserFn: args.includeFit ? parseGarminFitBuffer : undefined,
  });

  console.log(`[garmin-sync] ${payload.summary}`);

  if (args.outPath) {
    const resolvedOut = path.resolve(process.cwd(), args.outPath);
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    fs.writeFileSync(resolvedOut, JSON.stringify(payload, null, 2), 'utf-8');
    console.log(`[garmin-sync] Wrote normalized export to ${resolvedOut}`);
  }

  if (args.dryRun) {
    console.log('[garmin-sync] --dry-run active; skipping Firestore upload.');
    return;
  }

  const localCfg = readLocalFirebaseConfig();
  const firebaseApiKey =
    process.env.FIREBASE_API_KEY?.trim() ||
    process.env.VITE_FIREBASE_API_KEY?.trim() ||
    localCfg.apiKey?.trim() ||
    '';
  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    localCfg.projectId?.trim() ||
    '';
  const databaseId =
    process.env.FIREBASE_DATABASE_ID?.trim() ||
    process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID?.trim() ||
    localCfg.firestoreDatabaseId?.trim() ||
    '(default)';
  const email = process.env.EUNOIA_FIREBASE_EMAIL?.trim() || '';
  const password = process.env.EUNOIA_FIREBASE_PASSWORD || '';

  const missing: string[] = [];
  if (!firebaseApiKey || firebaseApiKey === 'YOUR_FIREBASE_API_KEY') missing.push('FIREBASE_API_KEY');
  if (!projectId) missing.push('FIREBASE_PROJECT_ID');
  if (!email) missing.push('EUNOIA_FIREBASE_EMAIL');
  if (!password) missing.push('EUNOIA_FIREBASE_PASSWORD');
  if (missing.length > 0) {
    throw new Error(`Missing Firebase sync configuration: ${missing.join(', ')}`);
  }

  const { idToken, uid } = await signInFirebaseWithPassword(firebaseApiKey, email, password);
  await writeGarminSyncToFirestore({ projectId, databaseId, uid, idToken, payload });
  console.log(`[garmin-sync] Uploaded Garmin sync snapshot to Firestore (users/${uid}/fitnessData/garmin).`);
}

main().catch((err) => {
  console.error('[garmin-sync] Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
