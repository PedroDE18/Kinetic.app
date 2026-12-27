import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import {
  exchangeGarminApiKey,
  GARMIN_PERSONAL_API_BASE_URL,
  GarminNormalizedSyncPayload,
  MAX_GARMIN_PAYLOAD_BYTES,
  normalizeGarminPayloads,
} from '../src/services/garminSync';
import { parseGarminFitBuffer } from '../src/services/garminFitParser';
import type { CardioSession, CompletedWorkout, SleepRecord, WeightRecord } from '../src/types';
import type { DailyAggregatedMetrics } from '../src/services/appleHealth/types';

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
  const today = new Date().toISOString().slice(0, 10);
  let from = '2026-01-01';
  let to = today;
  let chunkDays = 28;
  let outPath = 'data/local/garmin_2026_backfill.json';
  let dryRun = false;
  let includeFit = true;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--from' && argv[i + 1]) from = argv[++i];
    else if (arg === '--to' && argv[i + 1]) to = argv[++i];
    else if (arg === '--chunk-days' && argv[i + 1]) chunkDays = Math.max(7, Math.min(31, Number(argv[++i]) || 28));
    else if (arg === '--out' && argv[i + 1]) outPath = argv[++i];
    else if (arg === '--dry-run') dryRun = true;
    else if (arg === '--no-fit') includeFit = false;
  }
  return { from, to, chunkDays, outPath, dryRun, includeFit };
}

function buildDateChunks(from: string, to: string, chunkDays: number): Array<{ startDate: string; endDate: string }> {
  const chunks: Array<{ startDate: string; endDate: string }> = [];
  const end = new Date(`${to}T00:00:00Z`);
  let cursor = new Date(`${from}T00:00:00Z`);
  while (cursor <= end) {
    const chunkEnd = new Date(cursor);
    chunkEnd.setUTCDate(chunkEnd.getUTCDate() + (chunkDays - 1));
    if (chunkEnd > end) chunkEnd.setTime(end.getTime());
    chunks.push({
      startDate: cursor.toISOString().slice(0, 10),
      endDate: chunkEnd.toISOString().slice(0, 10),
    });
    cursor = new Date(chunkEnd);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return chunks;
}

function listDatesInclusive(startDate: string, endDate: string): string[] {
  const out: string[] = [];
  const end = new Date(`${endDate}T00:00:00Z`);
  for (let d = new Date(`${startDate}T00:00:00Z`); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

async function sleepMs(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

async function fetchWithRetry(url: string, init: RequestInit, retries: number = 3): Promise<Response> {
  let attempt = 0;
  while (true) {
    const res = await fetch(url, init);
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      attempt++;
      const backoff = 1000 * Math.pow(2, attempt);
      await sleepMs(backoff);
      continue;
    }
    return res;
  }
}

async function fetchJsonOptional(url: string, bearerToken: string): Promise<any | null> {
  try {
    const res = await fetchWithRetry(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${bearerToken}`, Accept: 'application/json' },
    });
    if (res.status === 204 || !res.ok) return null;
    const text = await res.text();
    return text.trim() ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

async function fetchBinaryOptional(url: string, bearerToken: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetchWithRetry(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${bearerToken}`, Accept: 'application/zip, application/octet-stream, */*' },
    });
    if (res.status === 204 || !res.ok) return null;
    const buf = await res.arrayBuffer();
    return buf.byteLength >= 14 ? buf : null;
  } catch {
    return null;
  }
}

async function runWithConcurrency<T>(items: T[], limit: number, worker: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  const workers = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length > 0) {
      const next = queue.shift();
      if (next !== undefined) await worker(next);
    }
  });
  await Promise.all(workers);
}

async function fetchAllActivitiesInRange(
  base: string,
  bearerToken: string,
  startDate: string,
  endDate: string
): Promise<any[]> {
  const out: any[] = [];
  const seen = new Set<string>();
  const pageSize = 50;
  for (let start = 0; start < 1000; start += pageSize) {
    const url = `${base}/activitylist-service/activities/search/activities?start=${start}&limit=${pageSize}&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
    const res = await fetchWithRetry(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${bearerToken}`, Accept: 'application/json' },
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error(`Garmin authorization failed (${res.status}) while listing activities.`);
    }
    if (!res.ok) break;
    const text = await res.text();
    if (!text.trim()) break;
    const parsed = JSON.parse(text);
    const list: any[] = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.activityList) ? parsed.activityList : [];
    for (const act of list) {
      const id = act?.activityId !== undefined ? String(act.activityId) : '';
      if (id && !seen.has(id)) {
        seen.add(id);
        out.push(act);
      }
    }
    if (list.length < pageSize) break;
  }
  return out;
}

function mergeDailyMetrics(existing: DailyAggregatedMetrics | undefined, incoming: DailyAggregatedMetrics): DailyAggregatedMetrics {
  if (!existing) return { ...incoming };
  return {
    ...existing,
    ...Object.fromEntries(Object.entries(incoming).filter(([, v]) => v !== undefined && v !== null)),
  } as DailyAggregatedMetrics;
}

function parseActivityDateKey(act: any): string {
  const raw = String(act?.startTimeGMT || act?.startTimeLocal || '');
  return /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : '';
}

function fitPayloadForFirestore(full: GarminNormalizedSyncPayload): GarminNormalizedSyncPayload {
  const clone: GarminNormalizedSyncPayload = {
    ...full,
    cardio: full.cardio.map((c) => ({ ...c })),
    workouts: full.workouts.map((w) => ({ ...w })),
    weights: [...full.weights],
    sleep: [...full.sleep],
    dailyMetrics: [...full.dailyMetrics],
  };

  const size = () => Buffer.byteLength(JSON.stringify(clone), 'utf-8');
  if (size() <= MAX_GARMIN_PAYLOAD_BYTES) return clone;

  // Step 1: drop laps from older sessions first (keep latest 20)
  for (let i = 20; i < clone.cardio.length; i++) delete clone.cardio[i].laps;
  if (size() <= MAX_GARMIN_PAYLOAD_BYTES) return clone;

  // Step 2: drop raw garminSetsSummary from older strength sessions (keep latest 15)
  for (let i = 15; i < clone.workouts.length; i++) delete clone.workouts[i].garminSetsSummary;
  if (size() <= MAX_GARMIN_PAYLOAD_BYTES) return clone;

  // Step 3: drop all laps and garminSetsSummary (all physiology aggregates remain!)
  for (const c of clone.cardio) delete c.laps;
  for (const w of clone.workouts) delete w.garminSetsSummary;
  if (size() <= MAX_GARMIN_PAYLOAD_BYTES) return clone;

  // Step 4: drop redundant hrZoneBounds copy on each cardio session (top-level hrZoneBounds stays)
  for (const c of clone.cardio) delete c.hrZoneBounds;
  if (size() <= MAX_GARMIN_PAYLOAD_BYTES) return clone;

  // Step 5: trim oldest dailyMetrics / sessions only if still exceeding Firestore cap
  while (size() > MAX_GARMIN_PAYLOAD_BYTES) {
    if (clone.cardio.length > 80) clone.cardio.pop();
    else if (clone.workouts.length > 80) clone.workouts.pop();
    else if (clone.sleep.length > 180) clone.sleep.pop();
    else if (clone.dailyMetrics.length > 180) clone.dailyMetrics.shift();
    else break;
  }
  return clone;
}

async function signInFirebaseWithPassword(apiKey: string, email: string, password: string) {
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
  if (!data.idToken || !data.localId) throw new Error('Firebase Auth missing idToken or localId.');
  return { idToken: data.idToken, uid: data.localId };
}

async function uploadToFirestore(params: {
  projectId: string;
  databaseId: string;
  uid: string;
  idToken: string;
  payload: GarminNormalizedSyncPayload;
}): Promise<number> {
  const { projectId, databaseId, uid, idToken, payload } = params;
  const dbId = databaseId || '(default)';
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents/users/${encodeURIComponent(uid)}/fitnessData/garmin`;
  const payloadJson = JSON.stringify(payload);
  const bytes = Buffer.byteLength(payloadJson, 'utf-8');
  if (bytes > 800_000) {
    throw new Error(`Firestore snapshot still exceeds 800 KB (${bytes} bytes).`);
  }
  const res = await fetch(docUrl, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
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
  return bytes;
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const garminApiKey = process.env.GARMIN_PERSONAL_API_KEY?.trim() || '';
  if (!garminApiKey) {
    throw new Error('Missing GARMIN_PERSONAL_API_KEY in env / .env.local.');
  }

  const base = (process.env.GARMIN_API_BASE_URL?.trim() || GARMIN_PERSONAL_API_BASE_URL).replace(/\/+$/, '');
  const chunks = buildDateChunks(args.from, args.to, args.chunkDays);
  console.log(`[garmin-backfill] Backfilling ${args.from} -> ${args.to} across ${chunks.length} chunks (${args.chunkDays}d each, FIT=${args.includeFit})...`);

  const token = await exchangeGarminApiKey(garminApiKey, base);
  const [hrZonesRaw, fitnessAgeRaw] = await Promise.all([
    fetchJsonOptional(`${base}/biometric-service/heartRateZones/v2`, token),
    fetchJsonOptional(`${base}/fitnessage-service/fitnessage/v2/${encodeURIComponent(args.to)}`, token),
  ]);

  const cardioMap = new Map<string, CardioSession>();
  const workoutMap = new Map<string, CompletedWorkout>();
  const weightMap = new Map<string, WeightRecord>();
  const sleepMap = new Map<string, SleepRecord>();
  const dailyMap = new Map<string, DailyAggregatedMetrics>();
  let hrZoneBounds: GarminNormalizedSyncPayload['hrZoneBounds'];
  let totalFitDownloaded = 0;

  for (let idx = 0; idx < chunks.length; idx++) {
    const { startDate, endDate } = chunks[idx];
    const [activities, weightsRaw, dailySummariesRaw, sleepRaw, hrvRaw, vo2MaxRaw, bodyBatteryRaw, stressRaw] =
      await Promise.all([
        fetchAllActivitiesInRange(base, token, startDate, endDate),
        fetchJsonOptional(`${base}/weight-service/weight/range/${encodeURIComponent(startDate)}/${encodeURIComponent(endDate)}?includeAll=true`, token),
        fetchJsonOptional(`${base}/usersummary-service/v2/dailysummaries?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`, token),
        fetchJsonOptional(`${base}/sleep-service/sleep/dailySleepSummariesByDate?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`, token),
        fetchJsonOptional(`${base}/hrv-service/hrv/daily/${encodeURIComponent(startDate)}/${encodeURIComponent(endDate)}`, token),
        fetchJsonOptional(`${base}/metrics-service/metrics/maxmet/daily/${encodeURIComponent(startDate)}/${encodeURIComponent(endDate)}`, token),
        fetchJsonOptional(`${base}/wellness-service/wellness/bodyBattery/reports/daily?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`, token),
        fetchJsonOptional(`${base}/usersummary-service/stats/stress/daily/${encodeURIComponent(startDate)}/${encodeURIComponent(endDate)}`, token),
      ]);

    let sleepList: any[] = Array.isArray(sleepRaw)
      ? sleepRaw
      : Array.isArray(sleepRaw?.sleepSummaries)
        ? sleepRaw.sleepSummaries
        : [];
    if (sleepList.length === 0) {
      const dates = listDatesInclusive(startDate, endDate);
      const perDay: any[] = [];
      await runWithConcurrency(dates, 3, async (d) => {
        const s = await fetchJsonOptional(`${base}/sleep-service/sleep/dailySleep?date=${encodeURIComponent(d)}`, token);
        if (s) perDay.push(s);
      });
      sleepList = perDay;
    }

    // Fetch 24/7 HR streams for every activity date in this chunk (for HRR fallback)
    const activityDates = Array.from(new Set(activities.map(parseActivityDateKey).filter(Boolean)));
    const dailyHeartRates: Record<string, any> = {};
    if (activityDates.length > 0) {
      await runWithConcurrency(activityDates, 3, async (d) => {
        const hrDay = await fetchJsonOptional(`${base}/wellness-service/wellness/dailyHeartRate?date=${encodeURIComponent(d)}`, token);
        if (hrDay) dailyHeartRates[d] = hrDay;
      });
    }

    // Download .FIT archives for every activity in this chunk
    const fitBuffers: Record<string, ArrayBuffer> = {};
    if (args.includeFit && activities.length > 0) {
      const ids = activities
        .map((a) => a?.activityId)
        .filter((id) => id !== undefined && id !== null)
        .map(String);
      await runWithConcurrency(ids, 3, async (id) => {
        const buf = await fetchBinaryOptional(`${base}/download-service/files/activity/${encodeURIComponent(id)}`, token);
        if (buf) fitBuffers[id] = buf;
      });
      totalFitDownloaded += Object.keys(fitBuffers).length;
    }

    const chunkPayload = normalizeGarminPayloads(
      {
        activities,
        weights: weightsRaw,
        dailySummaries: Array.isArray(dailySummariesRaw)
          ? dailySummariesRaw
          : Array.isArray(dailySummariesRaw?.data)
            ? dailySummariesRaw.data
            : Array.isArray(dailySummariesRaw?.dailySummaries)
              ? dailySummariesRaw.dailySummaries
              : [],
        sleep: sleepList,
        hrv: hrvRaw,
        hrZones: hrZonesRaw,
        vo2Max: vo2MaxRaw,
        bodyBattery: bodyBatteryRaw,
        stress: stressRaw,
        fitnessAge: idx === chunks.length - 1 ? fitnessAgeRaw : undefined,
        dailyHeartRates,
        fitBuffers,
      },
      { startDate, endDate },
      new Date(),
      args.includeFit ? parseGarminFitBuffer : undefined
    );

    if (!hrZoneBounds && chunkPayload.hrZoneBounds) hrZoneBounds = chunkPayload.hrZoneBounds;
    for (const c of chunkPayload.cardio) cardioMap.set(c.id, c);
    for (const w of chunkPayload.workouts) workoutMap.set(w.id, w);
    for (const wt of chunkPayload.weights) weightMap.set(wt.date, wt);
    for (const sl of chunkPayload.sleep) sleepMap.set(sl.date, sl);
    for (const dm of chunkPayload.dailyMetrics) dailyMap.set(dm.date, mergeDailyMetrics(dailyMap.get(dm.date), dm));

    console.log(
      `  [${idx + 1}/${chunks.length}] ${startDate}..${endDate}: ${activities.length} acts (${Object.keys(fitBuffers).length} FIT), ${chunkPayload.weights.length} wt, ${chunkPayload.sleep.length} sleep, ${chunkPayload.dailyMetrics.length} days`
    );
    await sleepMs(150);
  }

  const cardio = Array.from(cardioMap.values()).sort((a, b) => b.date.localeCompare(a.date));
  const workouts = Array.from(workoutMap.values()).sort((a, b) => b.startTime.localeCompare(a.startTime));
  const weights = Array.from(weightMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const sleep = Array.from(sleepMap.values()).sort((a, b) => b.date.localeCompare(a.date));
  const dailyMetrics = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  const cardioHrr = cardio.filter((c) => Boolean(c.hrr)).length;
  const cardioHrrHigh = cardio.filter((c) => c.hrr?.confidence === 'high').length;
  const workoutHrr = workouts.filter((w) => Boolean(w.hrr)).length;
  const cardioZones = cardio.filter((c) => Boolean(c.zoneBreakdown?.length)).length;
  const cardioDecouple = cardio.filter((c) => c.aerobicDecouplingPct !== undefined).length;
  const vo2Days = dailyMetrics.filter((d) => d.vo2Max !== undefined).length;

  const fullPayload: GarminNormalizedSyncPayload = {
    sourceName: 'Garmin Personal API (Backfill)',
    summary: `Backfill ${args.from}..${args.to}: ${cardio.length} cardio (${cardioZones} w/ zones, ${cardioDecouple} w/ decoupling, ${cardioHrr} w/ HRR [${cardioHrrHigh} high]), ${workouts.length} strength (${workoutHrr} w/ HRR), ${weights.length} weights, ${sleep.length} sleep nights, ${dailyMetrics.length} daily summaries (${vo2Days} w/ VO2max).`,
    syncedAt: new Date().toISOString(),
    range: { startDate: args.from, endDate: args.to },
    hrZoneBounds,
    cardio,
    workouts,
    weights,
    sleep,
    dailyMetrics,
  };

  const resolvedOut = path.resolve(process.cwd(), args.outPath);
  fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
  fs.writeFileSync(resolvedOut, JSON.stringify(fullPayload, null, 2), 'utf-8');
  const fullBytes = fs.statSync(resolvedOut).size;
  console.log(`\n[garmin-backfill] ${fullPayload.summary}`);
  console.log(`[garmin-backfill] Total .FIT downloaded: ${totalFitDownloaded}`);
  console.log(`[garmin-backfill] Saved FULL lossless backup -> ${resolvedOut} (${(fullBytes / 1024).toFixed(1)} KB)`);

  if (args.dryRun) {
    console.log('[garmin-backfill] --dry-run active; skipping Firestore upload.');
    return;
  }

  const localCfg = readLocalFirebaseConfig();
  const firebaseApiKey =
    process.env.FIREBASE_API_KEY?.trim() || process.env.VITE_FIREBASE_API_KEY?.trim() || localCfg.apiKey?.trim() || '';
  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim() || localCfg.projectId?.trim() || '';
  const databaseId =
    process.env.FIREBASE_DATABASE_ID?.trim() ||
    process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID?.trim() ||
    localCfg.firestoreDatabaseId?.trim() ||
    '(default)';
  const email = process.env.EUNOIA_FIREBASE_EMAIL?.trim() || '';
  const password = process.env.EUNOIA_FIREBASE_PASSWORD || '';

  if (!firebaseApiKey || !projectId || !email || !password) {
    throw new Error('Missing Firebase credentials for upload (check .env.local and firebase-applet-config.json).');
  }

  const firestorePayload = fitPayloadForFirestore(fullPayload);
  const { idToken, uid } = await signInFirebaseWithPassword(firebaseApiKey, email, password);
  const uploadedBytes = await uploadToFirestore({ projectId, databaseId, uid, idToken, payload: firestorePayload });
  console.log(
    `[garmin-backfill] Uploaded to Firestore (users/${uid}/fitnessData/garmin): ${(uploadedBytes / 1024).toFixed(1)} KB — ${firestorePayload.cardio.length} cardio, ${firestorePayload.workouts.length} strength, ${firestorePayload.weights.length} weights, ${firestorePayload.sleep.length} sleep, ${firestorePayload.dailyMetrics.length} daily summaries.`
  );
}

main().catch((err) => {
  console.error('[garmin-backfill] Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
