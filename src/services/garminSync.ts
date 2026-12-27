import {
  CardioActivityType,
  CardioSession,
  CompletedWorkout,
  HeartRateZoneRange,
  SleepRecord,
  WeightRecord,
} from '../types';
import { DailyAggregatedMetrics } from './appleHealth/types';
import type { FitParseOptions, ParsedGarminFitSummary } from './garminFitParser';
import { computeHeartRateRecovery } from '../utils/cardioPhysiology';

export type FitParserFn = (
  buffer: ArrayBuffer | Uint8Array,
  options: FitParseOptions
) => ParsedGarminFitSummary | null;

export const GARMIN_PERSONAL_API_BASE_URL = 'https://personal.connectapi.garmin.com';
export const MAX_GARMIN_PAYLOAD_BYTES = 750_000;

export interface GarminNormalizedSyncPayload {
  sourceName: string;
  summary: string;
  syncedAt: string;
  range: {
    startDate: string;
    endDate: string;
  };
  hrZoneBounds?: HeartRateZoneRange[];
  cardio: CardioSession[];
  workouts: CompletedWorkout[];
  weights: WeightRecord[];
  sleep: SleepRecord[];
  dailyMetrics: DailyAggregatedMetrics[];
}

export interface GarminRawPayloads {
  activities?: any[];
  weights?: any;
  sleep?: any[];
  dailySummaries?: any[];
  hrv?: any;
  hrZones?: any;
  vo2Max?: any;
  bodyBattery?: any;
  stress?: any;
  fitnessAge?: any;
  dailyHeartRates?: Record<string, any>;
  fitBuffers?: Record<string, ArrayBuffer | Uint8Array>;
}

export interface GarminFetchOptions {
  apiKey: string;
  startDate: string;
  endDate: string;
  baseUrl?: string;
  fetchFn?: typeof fetch;
  includeFit?: boolean;
  maxFitDownloads?: number;
  fitParserFn?: FitParserFn;
}

export function computeDateRange(days: number, now: Date = new Date()): { startDate: string; endDate: string } {
  const safeDays = Math.max(1, Math.min(365, Math.floor(days || 14)));
  const end = new Date(now);
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - (safeDays - 1));
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

function normalizeBaseUrl(baseUrl?: string): string {
  return (baseUrl || GARMIN_PERSONAL_API_BASE_URL).replace(/\/+$/, '');
}

function parseGarminTimestampToIso(val?: string | number | null, fallbackIso?: string): string {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return new Date(val).toISOString();
  }
  if (typeof val === 'string' && val.trim()) {
    let s = val.trim().replace(' ', 'T');
    // Garmin GMT strings often omit trailing Z (e.g., "2026-11-01T11:30:00.0")
    if (!/[Zz]|[+-]\d{2}:?\d{2}$/.test(s)) {
      s = `${s}Z`;
    }
    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return fallbackIso || new Date().toISOString();
}

function extractLocalHHMM(localVal?: string | number | null, gmtVal?: string | number | null, fallback: string = '07:00'): string {
  for (const candidate of [localVal, gmtVal]) {
    if (typeof candidate === 'string') {
      const m = candidate.match(/[T\s](\d{2}:\d{2})/);
      if (m) return m[1];
    } else if (typeof candidate === 'number' && Number.isFinite(candidate)) {
      return new Date(candidate).toISOString().slice(11, 16);
    }
  }
  return fallback;
}

export function mapGarminActivityType(
  typeKey?: string,
  activityName?: string
): { kind: 'strength' | 'cardio'; cardioType: CardioActivityType } {
  const key = (typeKey || '').toLowerCase();
  const name = (activityName || '').toLowerCase();

  if (
    key.includes('strength') ||
    key.includes('weight_training') ||
    (key === 'fitness_equipment' && (name.includes('strength') || name.includes('weight') || name.includes('lift')))
  ) {
    return { kind: 'strength', cardioType: 'running' };
  }
  if (key.includes('indoor_cycling') || key.includes('virtual_ride') || key.includes('spinning')) {
    return { kind: 'cardio', cardioType: 'stationary_bike' };
  }
  if (key.includes('cycl') || key.includes('bik') || key.includes('gravel') || key.includes('ride')) {
    return { kind: 'cardio', cardioType: 'cycling' };
  }
  if (key.includes('walk') || key.includes('hik') || key.includes('mountaineer')) {
    return { kind: 'cardio', cardioType: 'walking' };
  }
  if (key.includes('swim')) {
    return { kind: 'cardio', cardioType: 'swimming' };
  }
  if (key.includes('row')) {
    return { kind: 'cardio', cardioType: 'rowing' };
  }
  if (key.includes('stair') || key.includes('floor_climb')) {
    return { kind: 'cardio', cardioType: 'stairmaster' };
  }
  if (key.includes('elliptical')) {
    return { kind: 'cardio', cardioType: 'elliptical' };
  }
  return { kind: 'cardio', cardioType: 'running' };
}

function formatPace(durationSeconds: number, distanceKm?: number): { avgPaceMinPerKm?: string; avgPaceSecPerKm?: number } {
  if (!distanceKm || distanceKm <= 0 || durationSeconds <= 0) return {};
  const secPerKm = Math.round(durationSeconds / distanceKm);
  const mins = Math.floor(secPerKm / 60);
  const secs = secPerKm % 60;
  return {
    avgPaceSecPerKm: secPerKm,
    avgPaceMinPerKm: `${mins}:${secs.toString().padStart(2, '0')}`,
  };
}

function mapSleepQuality(score?: number | null, durationMinutes?: number): {
  qualityRating: number;
  restfulness: SleepRecord['restfulness'];
} {
  if (typeof score === 'number' && Number.isFinite(score) && score > 0) {
    if (score >= 85) return { qualityRating: 5, restfulness: 'optimal' };
    if (score >= 70) return { qualityRating: 4, restfulness: 'good' };
    if (score >= 50) return { qualityRating: 3, restfulness: 'fair' };
    return { qualityRating: 2, restfulness: 'poor' };
  }
  const mins = durationMinutes || 0;
  if (mins >= 480) return { qualityRating: 5, restfulness: 'optimal' };
  if (mins >= 420) return { qualityRating: 4, restfulness: 'good' };
  if (mins >= 330) return { qualityRating: 3, restfulness: 'fair' };
  return { qualityRating: 2, restfulness: 'poor' };
}

function extractJwtTokenFromResponse(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Garmin token endpoint returned an empty response.');
  }
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    const token = parsed.access_token || parsed.token || parsed.jwt || parsed.accessToken;
    if (typeof token === 'string' && token.trim()) {
      return token.trim();
    }
    throw new Error('Garmin token JSON did not contain access_token or token.');
  }
  // Handle JSON-quoted string or raw JWT plain text
  return trimmed.replace(/^"+|"+$/g, '');
}

/**
 * Exchanges a Garmin Personal API Key for an ephemeral Bearer JWT access token.
 */
export async function exchangeGarminApiKey(
  apiKey: string,
  baseUrl?: string,
  fetchFn: typeof fetch = fetch
): Promise<string> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('GARMIN_PERSONAL_API_KEY is required.');
  }

  const url = `${normalizeBaseUrl(baseUrl)}/personalapitoken-service/personal-api/personal-api-key/token`;
  const res = await fetchFn(url, {
    method: 'POST',
    headers: {
      Authorization: `ApiKey ${cleanKey}`,
      Accept: 'application/json, text/plain',
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Garmin token exchange failed (${res.status}): ${body.slice(0, 200)}`);
  }

  return extractJwtTokenFromResponse(await res.text());
}

async function fetchGarminJson<T>(
  url: string,
  bearerToken: string,
  fetchFn: typeof fetch,
  optional: boolean = true
): Promise<T | null> {
  const res = await fetchFn(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      Accept: 'application/json',
    },
  });

  if (res.status === 204) return null;
  if (res.status === 401 || res.status === 403) {
    const body = await res.text().catch(() => '');
    throw new Error(`Garmin API authorization failed (${res.status}) at ${url}: ${body.slice(0, 160)}`);
  }
  if (!res.ok) {
    if (optional) return null;
    const body = await res.text().catch(() => '');
    throw new Error(`Garmin API request failed (${res.status}) at ${url}: ${body.slice(0, 200)}`);
  }

  const text = await res.text();
  if (!text.trim()) return null;
  return JSON.parse(text) as T;
}

function listDatesInclusive(startDate: string, endDate: string, maxDays: number = 7): string[] {
  const out: string[] = [];
  const end = new Date(`${endDate}T00:00:00Z`);
  const start = new Date(`${startDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return out;
  for (let d = new Date(end); d >= start && out.length < maxDays; d.setUTCDate(d.getUTCDate() - 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

async function fetchGarminBinary(
  url: string,
  bearerToken: string,
  fetchFn: typeof fetch
): Promise<ArrayBuffer | null> {
  try {
    const res = await fetchFn(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${bearerToken}`,
        Accept: 'application/zip, application/octet-stream, */*',
      },
    });
    if (!res.ok || res.status === 204) return null;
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

/**
 * Parse Garmin /biometric-service/heartRateZones/v2 response into sorted Z1-Z5 bounds.
 * Prefers RUNNING sport zones over DEFAULT when multiple entries exist.
 */
export function parseGarminHrZoneBounds(raw: any): HeartRateZoneRange[] | undefined {
  const list: any[] = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : [];
  if (list.length === 0) return undefined;

  const preferred =
    list.find((e) => String(e?.sport || '').toUpperCase() === 'RUNNING') ||
    list.find((e) => String(e?.sport || '').toUpperCase() === 'DEFAULT') ||
    list[0];
  if (!preferred || typeof preferred !== 'object') return undefined;

  const maxHr = Number(preferred.maxHeartRateUsed || preferred.zone5Ceiling || 0);
  const floors = [
    Number(preferred.zone1Floor),
    Number(preferred.zone2Floor),
    Number(preferred.zone3Floor),
    Number(preferred.zone4Floor),
    Number(preferred.zone5Floor),
  ];

  if (floors.some((v) => !Number.isFinite(v) || v <= 40)) return undefined;
  const bounds: HeartRateZoneRange[] = [];
  for (let i = 0; i < 5; i++) {
    const minBpm = Math.round(floors[i]);
    const maxBpm =
      i < 4
        ? Math.max(minBpm, Math.round(floors[i + 1]) - 1)
        : Math.max(minBpm, maxHr > minBpm ? Math.round(maxHr) : minBpm + 20);
    bounds.push({
      zone: (i + 1) as 1 | 2 | 3 | 4 | 5,
      minBpm,
      maxBpm,
    });
  }
  return bounds;
}

/**
 * Extract [timestampMs, bpm][] pairs from Garmin dailyHeartRate response.
 */
function extractDailyHrPoints(raw: any): Array<[number, number]> {
  const pairs: any[] = Array.isArray(raw?.heartRateValues) ? raw.heartRateValues : [];
  const out: Array<[number, number]> = [];
  for (const p of pairs) {
    if (Array.isArray(p) && p.length >= 2) {
      const ts = Number(p[0]);
      const hr = Number(p[1]);
      if (Number.isFinite(ts) && Number.isFinite(hr) && hr >= 35 && hr <= 230) {
        out.push([ts, hr]);
      }
    }
  }
  return out;
}

/**
 * Fetches Activities, Weights, Daily Summaries, Sleep, HRV, HR Zones, VO2max, Body Battery,
 * Stress, Fitness Age, optional Daily HR streams (for HRR), and optional .FIT activity archives.
 */
export async function fetchGarminEndpoints(
  bearerToken: string,
  startDate: string,
  endDate: string,
  baseUrl?: string,
  fetchFn: typeof fetch = fetch,
  options: { includeFit?: boolean; maxFitDownloads?: number } = {}
): Promise<GarminRawPayloads> {
  const base = normalizeBaseUrl(baseUrl);

  const activitiesUrl = `${base}/activitylist-service/activities/search/activities?start=0&limit=50&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
  const weightUrl = `${base}/weight-service/weight/range/${encodeURIComponent(startDate)}/${encodeURIComponent(endDate)}?includeAll=true`;
  const dailySummariesUrl = `${base}/usersummary-service/v2/dailysummaries?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
  const sleepSummariesUrl = `${base}/sleep-service/sleep/dailySleepSummariesByDate?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
  const hrvUrl = `${base}/hrv-service/hrv/daily/${encodeURIComponent(startDate)}/${encodeURIComponent(endDate)}`;
  const hrZonesUrl = `${base}/biometric-service/heartRateZones/v2`;
  const vo2MaxUrl = `${base}/metrics-service/metrics/maxmet/daily/${encodeURIComponent(startDate)}/${encodeURIComponent(endDate)}`;
  const bodyBatteryUrl = `${base}/wellness-service/wellness/bodyBattery/reports/daily?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
  const stressUrl = `${base}/usersummary-service/stats/stress/daily/${encodeURIComponent(startDate)}/${encodeURIComponent(endDate)}`;
  const fitnessAgeUrl = `${base}/fitnessage-service/fitnessage/v2/${encodeURIComponent(endDate)}`;

  const [
    activitiesRaw,
    weightsRaw,
    dailySummariesRaw,
    sleepSummariesRaw,
    hrvRaw,
    hrZonesRaw,
    vo2MaxRaw,
    bodyBatteryRaw,
    stressRaw,
    fitnessAgeRaw,
  ] = await Promise.all([
    fetchGarminJson<any>(activitiesUrl, bearerToken, fetchFn, false),
    fetchGarminJson<any>(weightUrl, bearerToken, fetchFn, true),
    fetchGarminJson<any>(dailySummariesUrl, bearerToken, fetchFn, true),
    fetchGarminJson<any>(sleepSummariesUrl, bearerToken, fetchFn, true),
    fetchGarminJson<any>(hrvUrl, bearerToken, fetchFn, true),
    fetchGarminJson<any>(hrZonesUrl, bearerToken, fetchFn, true),
    fetchGarminJson<any>(vo2MaxUrl, bearerToken, fetchFn, true),
    fetchGarminJson<any>(bodyBatteryUrl, bearerToken, fetchFn, true),
    fetchGarminJson<any>(stressUrl, bearerToken, fetchFn, true),
    fetchGarminJson<any>(fitnessAgeUrl, bearerToken, fetchFn, true),
  ]);

  let sleepList: any[] = Array.isArray(sleepSummariesRaw)
    ? sleepSummariesRaw
    : Array.isArray(sleepSummariesRaw?.sleepSummaries)
      ? sleepSummariesRaw.sleepSummaries
      : [];

  // Fallback to per-day sleep endpoint if range summaries are empty/unavailable
  if (sleepList.length === 0) {
    const recentDates = listDatesInclusive(startDate, endDate, 7);
    const perDaySleep = await Promise.all(
      recentDates.map((d) =>
        fetchGarminJson<any>(`${base}/sleep-service/sleep/dailySleep?date=${encodeURIComponent(d)}`, bearerToken, fetchFn, true)
      )
    );
    sleepList = perDaySleep.filter(Boolean);
  }

  const activities: any[] = Array.isArray(activitiesRaw)
    ? activitiesRaw
    : Array.isArray(activitiesRaw?.activityList)
      ? activitiesRaw.activityList
      : [];

  // Fetch all-day HR curves for activity dates (enables post-workout HRR fallback even without cooldown)
  const activityDates = Array.from(
    new Set(
      activities
        .map((a) => {
          const iso = parseGarminTimestampToIso(a?.startTimeGMT || a?.startTimeLocal);
          return /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : '';
        })
        .filter(Boolean)
    )
  ).slice(0, 14);

  const dailyHeartRates: Record<string, any> = {};
  if (activityDates.length > 0) {
    await runWithConcurrency(activityDates, 3, async (dateStr) => {
      const hrDay = await fetchGarminJson<any>(
        `${base}/wellness-service/wellness/dailyHeartRate?date=${encodeURIComponent(dateStr)}`,
        bearerToken,
        fetchFn,
        true
      );
      if (hrDay) dailyHeartRates[dateStr] = hrDay;
    });
  }

  // Optionally download raw .FIT archives for recent activities (capped politely)
  const fitBuffers: Record<string, ArrayBuffer | Uint8Array> = {};
  const includeFit = options.includeFit !== false;
  const maxFit = Math.max(0, Math.min(50, options.maxFitDownloads ?? 20));
  if (includeFit && maxFit > 0 && activities.length > 0) {
    const targetIds = activities
      .map((a) => a?.activityId)
      .filter((id) => id !== undefined && id !== null)
      .slice(0, maxFit)
      .map(String);

    await runWithConcurrency(targetIds, 3, async (id) => {
      const buf = await fetchGarminBinary(
        `${base}/download-service/files/activity/${encodeURIComponent(id)}`,
        bearerToken,
        fetchFn
      );
      if (buf) fitBuffers[id] = buf;
    });
  }

  return {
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
    fitnessAge: fitnessAgeRaw,
    dailyHeartRates,
    fitBuffers,
  };
}

/**
 * Normalizes raw Garmin Personal API payloads into Eunoia's canonical data contracts
 * with deterministic IDs for idempotent merging.
 */
export function normalizeGarminPayloads(
  raw: GarminRawPayloads,
  range: { startDate: string; endDate: string },
  now: Date = new Date(),
  fitParserFn?: FitParserFn
): GarminNormalizedSyncPayload {
  const cardio: CardioSession[] = [];
  const workouts: CompletedWorkout[] = [];
  const weightMap = new Map<string, WeightRecord>();
  const sleepMap = new Map<string, SleepRecord>();
  const dailyMap = new Map<string, DailyAggregatedMetrics>();

  const getDaily = (date: string): DailyAggregatedMetrics => {
    let entry = dailyMap.get(date);
    if (!entry) {
      entry = { date };
      dailyMap.set(date, entry);
    }
    return entry;
  };

  // 0. Parse HR Zones config & pre-index RHR per date for HRR baseline
  const hrZoneBounds = parseGarminHrZoneBounds(raw.hrZones);
  const maxHrFromZones = hrZoneBounds?.[hrZoneBounds.length - 1]?.maxBpm;
  const rhrByDate = new Map<string, number>();
  for (const s of raw.dailySummaries || []) {
    const dateStr = typeof s?.calendarDate === 'string' ? s.calendarDate.slice(0, 10) : '';
    const rhrVal = s.heartRate?.restingValue ?? s.restingHeartRate;
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr) && typeof rhrVal === 'number' && rhrVal > 25 && rhrVal < 220) {
      rhrByDate.set(dateStr, Math.round(rhrVal));
    }
  }

  // Pre-parse daily HR streams by date for HRR fallback
  const dailyHrByDate = new Map<string, Array<[number, number]>>();
  if (raw.dailyHeartRates) {
    for (const [dateStr, hrRaw] of Object.entries(raw.dailyHeartRates)) {
      const pts = extractDailyHrPoints(hrRaw);
      if (pts.length > 0) dailyHrByDate.set(dateStr, pts);
    }
  }

  let fitEnrichedCount = 0;

  // 1. Activities -> CardioSession[] & CompletedWorkout[]
  for (const act of raw.activities || []) {
    const activityId = act?.activityId;
    if (!activityId) continue;

    const startIso = parseGarminTimestampToIso(act.startTimeGMT || act.startTimeLocal);
    const startMs = new Date(startIso).getTime();
    const dateKey = startIso.slice(0, 10);
    const durationSec = Math.max(60, Math.round(Number(act.duration || act.elapsedDuration || 0)));
    const endMs = startMs + durationSec * 1000;
    const durationMinutes = Math.max(1, Math.round(durationSec / 60));
    const calories = Math.round(Number(act.calories || 0));
    const avgHr = typeof act.averageHR === 'number' && act.averageHR > 0 ? Math.round(act.averageHR) : undefined;
    const maxHr = typeof act.maxHR === 'number' && act.maxHR > 0 ? Math.round(act.maxHR) : undefined;
    const typeKey = act.activityType?.typeKey;
    const mapped = mapGarminActivityType(typeKey, act.activityName);

    const baselineHrBpm = rhrByDate.get(dateKey);
    const dailyHrPoints = dailyHrByDate.get(dateKey);
    const fitBuf = raw.fitBuffers?.[String(activityId)];
    let fitSummary: ParsedGarminFitSummary | null = null;
    if (fitBuf && fitParserFn) {
      try {
        fitSummary = fitParserFn(fitBuf, {
          kind: mapped.kind,
          cardioType: mapped.cardioType,
          zoneBounds: hrZoneBounds,
          baselineHrBpm,
          maxHrBpm: maxHr || maxHrFromZones,
          dailyHrPoints,
          endTimeMs: endMs,
        });
        if (fitSummary) fitEnrichedCount += 1;
      } catch {
        fitSummary = null;
      }
    }

    // Fallback HRR from 24/7 daily HR stream when .FIT wasn't downloaded/parsed
    const hrr =
      fitSummary?.hrr ??
      (dailyHrPoints && dailyHrPoints.length >= 5
        ? computeHeartRateRecovery({
            dailyHrPoints,
            endTimeMs: endMs,
            baselineHrBpm,
            maxHrBpm: maxHr || maxHrFromZones,
          })
        : undefined);

    if (mapped.kind === 'strength') {
      const endIso = new Date(endMs).toISOString();
      workouts.push({
        id: `garmin-workout-${activityId}`,
        name: act.activityName || 'Garmin Strength Session',
        startTime: startIso,
        endTime: endIso,
        durationSeconds: durationSec,
        exercises: [],
        totalVolumeKg: 0,
        source: 'garmin',
        externalId: String(activityId),
        caloriesBurned: calories > 0 ? calories : undefined,
        avgHeartRateBpm: avgHr,
        maxHeartRateBpm: fitSummary?.maxHeartRateBpm ?? maxHr,
        hrr,
        activeTimeSeconds: fitSummary?.activeTimeSeconds,
        restTimeSeconds: fitSummary?.restTimeSeconds,
        avgRestSeconds: fitSummary?.avgRestSeconds,
        garminSetsSummary: fitSummary?.garminSetsSummary,
        notes: `Synced via Garmin Personal API (${durationMinutes}m${calories > 0 ? `, ${calories} kcal` : ''}${avgHr ? `, Avg HR ${avgHr} bpm` : ''})`,
      });
      continue;
    }

    const distanceMeters = Number(act.distance || 0);
    const distanceKm = distanceMeters > 0 ? parseFloat((distanceMeters / 1000).toFixed(2)) : undefined;
    const pace = formatPace(durationSec, distanceKm);

    cardio.push({
      id: `garmin-cardio-${activityId}`,
      type: mapped.cardioType,
      activity: mapped.cardioType,
      name: act.activityName || `Garmin ${mapped.cardioType}`,
      date: startIso,
      durationMinutes,
      durationSeconds: durationSec,
      distanceKm,
      avgPaceMinPerKm: pace.avgPaceMinPerKm,
      avgPaceSecPerKm: pace.avgPaceSecPerKm,
      caloriesBurned: calories > 0 ? calories : Math.round(durationMinutes * 8),
      avgHeartRateBpm: avgHr,
      maxHeartRateBpm: fitSummary?.maxHeartRateBpm ?? maxHr,
      elevationMeters:
        typeof act.elevationGain === 'number' && act.elevationGain > 0
          ? Math.round(act.elevationGain)
          : undefined,
      source: 'garmin',
      externalId: String(activityId),
      avgCadenceSpm: fitSummary?.avgCadenceSpm,
      avgPowerWatts: fitSummary?.avgPowerWatts,
      zoneBreakdown: fitSummary?.zoneBreakdown,
      hrZoneBounds: fitSummary?.hrZoneBounds ?? hrZoneBounds,
      aerobicDecouplingPct: fitSummary?.aerobicDecouplingPct,
      efficiencyFactor: fitSummary?.efficiencyFactor,
      trainingEffectAerobic: fitSummary?.trainingEffectAerobic,
      trainingEffectAnaerobic: fitSummary?.trainingEffectAnaerobic,
      avgVerticalOscillationMm: fitSummary?.avgVerticalOscillationMm,
      avgGroundContactTimeMs: fitSummary?.avgGroundContactTimeMs,
      avgStrideLengthCm: fitSummary?.avgStrideLengthCm,
      best20MinPaceSecPerKm: fitSummary?.best20MinPaceSecPerKm,
      best20MinHrBpm: fitSummary?.best20MinHrBpm,
      best30MinPaceSecPerKm: fitSummary?.best30MinPaceSecPerKm,
      best30MinHrBpm: fitSummary?.best30MinHrBpm,
      hrr,
      laps: fitSummary?.laps,
      notes: 'Synced via Garmin Personal API',
    });
  }

  // 2. Weight & Body Composition -> WeightRecord[]
  const rawWeightSummaries = Array.isArray(raw.weights)
    ? raw.weights
    : Array.isArray(raw.weights?.dailyWeightSummaries)
      ? raw.weights.dailyWeightSummaries
      : Array.isArray(raw.weights?.dateWeightList)
        ? raw.weights.dateWeightList
        : [];

  for (const item of rawWeightSummaries) {
    const sample =
      item?.latestWeight ||
      (Array.isArray(item?.allWeightMetrics) && item.allWeightMetrics[item.allWeightMetrics.length - 1]) ||
      item;

    const rawWeight = Number(sample?.weight);
    if (!Number.isFinite(rawWeight) || rawWeight <= 0) continue;

    // Garmin stores weight in grams (e.g. 80013 -> 80.01 kg)
    const weightKg = parseFloat((rawWeight > 500 ? rawWeight / 1000 : rawWeight).toFixed(2));
    if (weightKg < 30 || weightKg > 350) continue;

    const dateStr =
      (typeof sample?.calendarDate === 'string' && sample.calendarDate.slice(0, 10)) ||
      (typeof item?.summaryDate === 'string' && item.summaryDate.slice(0, 10)) ||
      (typeof sample?.date === 'number' ? new Date(sample.date).toISOString().slice(0, 10) : '');

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;

    const bodyFatPct =
      typeof sample?.bodyFat === 'number' && sample.bodyFat > 0 && sample.bodyFat < 70
        ? parseFloat(sample.bodyFat.toFixed(1))
        : undefined;

    weightMap.set(dateStr, {
      date: dateStr,
      weightKg,
      bodyFatPct,
      notes: sample?.sourceType
        ? `Synced via Garmin (${String(sample.sourceType).replace(/_/g, ' ')})`
        : 'Synced via Garmin Personal API',
    });
  }

  // 3. Sleep -> SleepRecord[] + DailyAggregatedMetrics.sleepDurationMinutes
  for (const item of raw.sleep || []) {
    const dto = item?.dailySleepDTO || item;
    const sleepSeconds = Number(dto?.sleepTimeSeconds || 0);
    const dateStr = typeof dto?.calendarDate === 'string' ? dto.calendarDate.slice(0, 10) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || sleepSeconds <= 0) continue;

    const durationMinutes = Math.round(sleepSeconds / 60);
    const scoreVal = item?.sleepScores?.overall?.value ?? dto?.sleepScores?.overall?.value;
    const { qualityRating, restfulness } = mapSleepQuality(
      typeof scoreVal === 'number' ? scoreVal : undefined,
      durationMinutes
    );

    const bedTime = extractLocalHHMM(dto.sleepStartTimestampLocal, dto.sleepStartTimestampGMT, '23:00');
    const wakeTime = extractLocalHHMM(dto.sleepEndTimestampLocal, dto.sleepEndTimestampGMT, '07:00');

    const stages: string[] = [];
    if (typeof scoreVal === 'number' && scoreVal > 0) stages.push(`Score ${Math.round(scoreVal)}/100`);
    if (typeof dto.deepSleepSeconds === 'number' && dto.deepSleepSeconds > 0) {
      stages.push(`Deep ${(dto.deepSleepSeconds / 3600).toFixed(1)}h`);
    }
    if (typeof dto.remSleepSeconds === 'number' && dto.remSleepSeconds > 0) {
      stages.push(`REM ${(dto.remSleepSeconds / 3600).toFixed(1)}h`);
    }

    sleepMap.set(dateStr, {
      id: `garmin-sleep-${dateStr}`,
      date: dateStr,
      bedTime,
      wakeTime,
      durationMinutes,
      qualityRating,
      restfulness,
      notes: stages.length > 0 ? `Garmin Sleep • ${stages.join(' · ')}` : 'Synced via Garmin Personal API',
    });

    const daily = getDaily(dateStr);
    daily.sleepDurationMinutes = durationMinutes;
  }

  // 4. Daily Summaries -> DailyAggregatedMetrics[] (supports both v2 nested { movement, calories, heartRate, intensityMinutes } and flat DTOs)
  for (const s of raw.dailySummaries || []) {
    const dateStr = typeof s?.calendarDate === 'string' ? s.calendarDate.slice(0, 10) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;

    const daily = getDaily(dateStr);
    const stepsVal = s.movement?.steps?.value ?? s.totalSteps;
    if (typeof stepsVal === 'number' && stepsVal >= 0) {
      daily.steps = Math.round(stepsVal);
    }
    const distMeters = s.movement?.steps?.distanceInMeters ?? s.totalDistanceMeters;
    if (typeof distMeters === 'number' && distMeters > 0) {
      daily.walkingRunningDistanceKm = parseFloat((distMeters / 1000).toFixed(2));
    }
    const activeKcal = s.calories?.burnedActive ?? s.activeKilocalories;
    if (typeof activeKcal === 'number' && activeKcal >= 0) {
      daily.activeEnergyKcal = Math.round(activeKcal);
    }
    const basalKcal = s.calories?.burnedResting ?? s.bmrKilocalories;
    if (typeof basalKcal === 'number' && basalKcal > 0) {
      daily.basalEnergyKcal = Math.round(basalKcal);
    }
    const nestedIntMin =
      (typeof s.intensityMinutes?.moderate === 'number' ? s.intensityMinutes.moderate : 0) +
      (typeof s.intensityMinutes?.vigorous === 'number' ? s.intensityMinutes.vigorous : 0);
    const modMin = Number(s.moderateIntensityDurationInSeconds || 0) / 60;
    const vigMin = Number(s.vigorousIntensityDurationInSeconds || 0) / 60;
    const activeMin =
      nestedIntMin > 0
        ? nestedIntMin
        : modMin + vigMin > 0
          ? modMin + vigMin
          : Number(s.activeTimeInSeconds || 0) / 60;
    if (activeMin > 0) {
      daily.exerciseMinutes = Math.round(activeMin);
    }
    const rhrVal = s.heartRate?.restingValue ?? s.restingHeartRate;
    if (typeof rhrVal === 'number' && rhrVal > 25 && rhrVal < 220) {
      daily.restingHeartRateBpm = Math.round(rhrVal);
    }
    if (!daily.sleepDurationMinutes && typeof s.sleepTimeSeconds === 'number' && s.sleepTimeSeconds > 0) {
      daily.sleepDurationMinutes = Math.round(s.sleepTimeSeconds / 60);
    }
  }

  // 5. HRV Summaries -> DailyAggregatedMetrics.hrvSdnnMs
  const hrvList = Array.isArray(raw.hrv)
    ? raw.hrv
    : Array.isArray(raw.hrv?.hrvSummaries)
      ? raw.hrv.hrvSummaries
      : [];
  for (const h of hrvList) {
    const dateStr = typeof h?.calendarDate === 'string' ? h.calendarDate.slice(0, 10) : '';
    const hrvVal = Number(h?.lastNightAvg ?? h?.hrvSummary?.lastNightAvg ?? h?.weeklyAvg);
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr) && Number.isFinite(hrvVal) && hrvVal > 0 && hrvVal < 300) {
      getDaily(dateStr).hrvSdnnMs = Math.round(hrvVal);
    }
  }

  // 6. VO2max (metrics-service/metrics/maxmet/daily) -> DailyAggregatedMetrics.vo2Max
  const vo2List = Array.isArray(raw.vo2Max) ? raw.vo2Max : raw.vo2Max ? [raw.vo2Max] : [];
  for (const v of vo2List) {
    const generic = v?.generic || v?.running || v;
    const dateStr = String(generic?.calendarDate || v?.calendarDate || '').slice(0, 10);
    const vo2Val = Number(generic?.vo2MaxPreciseValue ?? generic?.vo2MaxValue ?? v?.vo2MaxValue);
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr) && Number.isFinite(vo2Val) && vo2Val >= 20 && vo2Val <= 95) {
      getDaily(dateStr).vo2Max = Number(vo2Val.toFixed(1));
    }
  }

  // 7. Body Battery daily reports -> bodyBatteryMin / bodyBatteryMax
  const bbList = Array.isArray(raw.bodyBattery) ? raw.bodyBattery : [];
  for (const bb of bbList) {
    const dateStr = typeof bb?.date === 'string' ? bb.date.slice(0, 10) : typeof bb?.calendarDate === 'string' ? bb.calendarDate.slice(0, 10) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;
    const vals: number[] = Array.isArray(bb?.bodyBatteryValuesArray)
      ? bb.bodyBatteryValuesArray
          .map((row: any) => (Array.isArray(row) ? Number(row[1]) : Number(row?.value)))
          .filter((n: number) => Number.isFinite(n) && n >= 0 && n <= 100)
      : [];
    if (vals.length > 0) {
      const daily = getDaily(dateStr);
      daily.bodyBatteryMin = Math.round(Math.min(...vals));
      daily.bodyBatteryMax = Math.round(Math.max(...vals));
    }
  }

  // 8. Stress daily stats -> avgStressLevel / maxStressLevel
  const stressList = Array.isArray(raw.stress) ? raw.stress : Array.isArray(raw.stress?.stressStats) ? raw.stress.stressStats : [];
  for (const st of stressList) {
    const dateStr = typeof st?.calendarDate === 'string' ? st.calendarDate.slice(0, 10) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;
    const avg = Number(st?.overallStressLevel ?? st?.avgStressLevel);
    const max = Number(st?.maxStressLevel);
    const daily = getDaily(dateStr);
    if (Number.isFinite(avg) && avg > 0 && avg <= 100) daily.avgStressLevel = Math.round(avg);
    if (Number.isFinite(max) && max > 0 && max <= 100) daily.maxStressLevel = Math.round(max);
  }

  // 9. Fitness Age -> DailyAggregatedMetrics.fitnessAge
  const fitAge = Number(raw.fitnessAge?.fitnessAge ?? raw.fitnessAge?.chronologicalFitnessAge);
  const fitAgeDate = typeof raw.fitnessAge?.calendarDate === 'string' ? raw.fitnessAge.calendarDate.slice(0, 10) : range.endDate;
  if (/^\d{4}-\d{2}-\d{2}$/.test(fitAgeDate) && Number.isFinite(fitAge) && fitAge >= 14 && fitAge <= 110) {
    getDaily(fitAgeDate).fitnessAge = Number(fitAge.toFixed(1));
  }

  cardio.sort((a, b) => b.date.localeCompare(a.date));
  workouts.sort((a, b) => b.startTime.localeCompare(a.startTime));
  const weights = Array.from(weightMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const sleep = Array.from(sleepMap.values()).sort((a, b) => b.date.localeCompare(a.date));
  const dailyMetrics = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const hrrCount =
    cardio.filter((c) => Boolean(c.hrr)).length + workouts.filter((w) => Boolean(w.hrr)).length;

  const payload: GarminNormalizedSyncPayload = {
    sourceName: 'Garmin Personal API',
    summary: `Synced ${cardio.length} cardio (${fitEnrichedCount} FIT-enriched, ${hrrCount} HRR), ${workouts.length} strength, ${weights.length} weights, ${sleep.length} sleep nights, and ${dailyMetrics.length} daily summaries.`,
    syncedAt: now.toISOString(),
    range,
    hrZoneBounds,
    cardio,
    workouts,
    weights,
    sleep,
    dailyMetrics,
  };

  // Guard Firestore 800KB payloadJson rule limit: strip bulky per-lap / per-set arrays first
  if (JSON.stringify(payload).length > MAX_GARMIN_PAYLOAD_BYTES) {
    for (const c of payload.cardio) delete c.laps;
  }
  if (JSON.stringify(payload).length > MAX_GARMIN_PAYLOAD_BYTES) {
    for (const w of payload.workouts) delete w.garminSetsSummary;
  }
  while (JSON.stringify(payload).length > MAX_GARMIN_PAYLOAD_BYTES) {
    if (payload.cardio.length > 50) payload.cardio.pop();
    else if (payload.workouts.length > 50) payload.workouts.pop();
    else if (payload.dailyMetrics.length > 60) payload.dailyMetrics.shift();
    else break;
  }

  return payload;
}

/**
 * Full Garmin Personal API sync pipeline: API key -> JWT -> fetch window -> normalize.
 */
export async function syncFromGarminPersonalApi(
  options: GarminFetchOptions
): Promise<GarminNormalizedSyncPayload> {
  const fetchFn = options.fetchFn || fetch;
  const token = await exchangeGarminApiKey(options.apiKey, options.baseUrl, fetchFn);
  const raw = await fetchGarminEndpoints(token, options.startDate, options.endDate, options.baseUrl, fetchFn, {
    includeFit: options.includeFit,
    maxFitDownloads: options.maxFitDownloads,
  });
  return normalizeGarminPayloads(
    raw,
    {
      startDate: options.startDate,
      endDate: options.endDate,
    },
    new Date(),
    options.fitParserFn
  );
}
