import {
  CardioActivityType,
  CardioSession,
  CompletedWorkout,
  SleepRecord,
  WeightRecord,
} from '../types';
import { DailyAggregatedMetrics } from './appleHealth/types';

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
}

export interface GarminFetchOptions {
  apiKey: string;
  startDate: string;
  endDate: string;
  baseUrl?: string;
  fetchFn?: typeof fetch;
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

/**
 * Fetches Activities, Weights, Daily Summaries, Sleep, and HRV from Garmin Personal API.
 */
export async function fetchGarminEndpoints(
  bearerToken: string,
  startDate: string,
  endDate: string,
  baseUrl?: string,
  fetchFn: typeof fetch = fetch
): Promise<GarminRawPayloads> {
  const base = normalizeBaseUrl(baseUrl);

  const activitiesUrl = `${base}/activitylist-service/activities/search/activities?start=0&limit=50&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
  const weightUrl = `${base}/weight-service/weight/range/${encodeURIComponent(startDate)}/${encodeURIComponent(endDate)}?includeAll=true`;
  const dailySummariesUrl = `${base}/usersummary-service/v2/dailysummaries?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
  const sleepSummariesUrl = `${base}/sleep-service/sleep/dailySleepSummariesByDate?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
  const hrvUrl = `${base}/hrv-service/hrv/daily/${encodeURIComponent(startDate)}/${encodeURIComponent(endDate)}`;

  const [activitiesRaw, weightsRaw, dailySummariesRaw, sleepSummariesRaw, hrvRaw] = await Promise.all([
    fetchGarminJson<any>(activitiesUrl, bearerToken, fetchFn, false),
    fetchGarminJson<any>(weightUrl, bearerToken, fetchFn, true),
    fetchGarminJson<any>(dailySummariesUrl, bearerToken, fetchFn, true),
    fetchGarminJson<any>(sleepSummariesUrl, bearerToken, fetchFn, true),
    fetchGarminJson<any>(hrvUrl, bearerToken, fetchFn, true),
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

  return {
    activities: Array.isArray(activitiesRaw)
      ? activitiesRaw
      : Array.isArray(activitiesRaw?.activityList)
        ? activitiesRaw.activityList
        : [],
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
  };
}

/**
 * Normalizes raw Garmin Personal API payloads into Eunoia's canonical data contracts
 * with deterministic IDs for idempotent merging.
 */
export function normalizeGarminPayloads(
  raw: GarminRawPayloads,
  range: { startDate: string; endDate: string },
  now: Date = new Date()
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

  // 1. Activities -> CardioSession[] & CompletedWorkout[]
  for (const act of raw.activities || []) {
    const activityId = act?.activityId;
    if (!activityId) continue;

    const startIso = parseGarminTimestampToIso(act.startTimeGMT || act.startTimeLocal);
    const durationSec = Math.max(60, Math.round(Number(act.duration || act.elapsedDuration || 0)));
    const durationMinutes = Math.max(1, Math.round(durationSec / 60));
    const calories = Math.round(Number(act.calories || 0));
    const avgHr = typeof act.averageHR === 'number' && act.averageHR > 0 ? Math.round(act.averageHR) : undefined;
    const typeKey = act.activityType?.typeKey;
    const mapped = mapGarminActivityType(typeKey, act.activityName);

    if (mapped.kind === 'strength') {
      const endIso = new Date(new Date(startIso).getTime() + durationSec * 1000).toISOString();
      workouts.push({
        id: `garmin-workout-${activityId}`,
        name: act.activityName || 'Garmin Strength Session',
        startTime: startIso,
        endTime: endIso,
        durationSeconds: durationSec,
        exercises: [],
        totalVolumeKg: 0,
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
      elevationMeters:
        typeof act.elevationGain === 'number' && act.elevationGain > 0
          ? Math.round(act.elevationGain)
          : undefined,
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

  cardio.sort((a, b) => b.date.localeCompare(a.date));
  workouts.sort((a, b) => b.startTime.localeCompare(a.startTime));
  const weights = Array.from(weightMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const sleep = Array.from(sleepMap.values()).sort((a, b) => b.date.localeCompare(a.date));
  const dailyMetrics = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  const payload: GarminNormalizedSyncPayload = {
    sourceName: 'Garmin Personal API',
    summary: `Synced ${cardio.length} cardio, ${workouts.length} strength, ${weights.length} weights, ${sleep.length} sleep nights, and ${dailyMetrics.length} daily summaries.`,
    syncedAt: now.toISOString(),
    range,
    cardio,
    workouts,
    weights,
    sleep,
    dailyMetrics,
  };

  // Guard Firestore 800KB payloadJson rule limit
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
  const raw = await fetchGarminEndpoints(
    token,
    options.startDate,
    options.endDate,
    options.baseUrl,
    fetchFn
  );
  return normalizeGarminPayloads(raw, {
    startDate: options.startDate,
    endDate: options.endDate,
  });
}
