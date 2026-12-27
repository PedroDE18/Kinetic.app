import { Decoder, Stream } from '@garmin/fitsdk';
import { unzipSync } from 'fflate';
import type {
  CardioActivityType,
  CardioLapSummary,
  GarminStrengthSetSummary,
  HeartRateRecoveryMetric,
  HeartRateZoneMetric,
  HeartRateZoneRange,
} from '../types';
import {
  computeAerobicDecoupling,
  computeBestSustainedEffort,
  computeHeartRateRecovery,
  computeZoneBreakdown,
  defaultHrZoneBounds,
  speedMpsToPaceSecPerKm,
  type TelemetrySample,
} from '../utils/cardioPhysiology';

export interface ParsedGarminFitSummary {
  maxHeartRateBpm?: number;
  avgCadenceSpm?: number;
  avgPowerWatts?: number;
  avgVerticalOscillationMm?: number;
  avgGroundContactTimeMs?: number;
  avgStrideLengthCm?: number;
  trainingEffectAerobic?: number;
  trainingEffectAnaerobic?: number;
  zoneBreakdown?: HeartRateZoneMetric[];
  hrZoneBounds?: HeartRateZoneRange[];
  aerobicDecouplingPct?: number;
  efficiencyFactor?: number;
  best20MinPaceSecPerKm?: number;
  best20MinHrBpm?: number;
  best30MinPaceSecPerKm?: number;
  best30MinHrBpm?: number;
  hrr?: HeartRateRecoveryMetric;
  laps?: CardioLapSummary[];
  activeTimeSeconds?: number;
  restTimeSeconds?: number;
  avgRestSeconds?: number;
  garminSetsSummary?: GarminStrengthSetSummary[];
}

export interface FitParseOptions {
  kind: 'strength' | 'cardio';
  cardioType?: CardioActivityType;
  zoneBounds?: HeartRateZoneRange[];
  baselineHrBpm?: number;
  maxHrBpm?: number;
  dailyHrPoints?: Array<[number, number]>;
  endTimeMs?: number;
}

const MAX_LAPS = 40;
const MAX_STRENGTH_SETS = 60;

function toTimestampMs(val: unknown): number | undefined {
  if (val instanceof Date && !Number.isNaN(val.getTime())) return val.getTime();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return undefined;
}

function toFinitePos(val: unknown): number | undefined {
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : undefined;
}

function extractFitBytes(rawBytes: Uint8Array): Uint8Array | null {
  if (rawBytes.length < 14) return null;
  // ZIP magic bytes: PK\x03\x04
  if (rawBytes[0] === 0x50 && rawBytes[1] === 0x4b && rawBytes[2] === 0x03 && rawBytes[3] === 0x04) {
    try {
      const files = unzipSync(rawBytes);
      const fitKey = Object.keys(files).find((k) => k.toLowerCase().endsWith('.fit'));
      if (!fitKey) return null;
      return files[fitKey];
    } catch {
      return null;
    }
  }
  return rawBytes;
}

function normalizeCadence(rawCadence: unknown, fractionalCadence: unknown, isFootSport: boolean): number | undefined {
  const base = typeof rawCadence === 'number' && Number.isFinite(rawCadence) && rawCadence > 0 ? rawCadence : undefined;
  if (base === undefined) return undefined;
  const frac =
    typeof fractionalCadence === 'number' && Number.isFinite(fractionalCadence) && fractionalCadence >= 0
      ? fractionalCadence
      : 0;
  const total = isFootSport ? (base + frac) * 2 : base + frac;
  if (total < 20 || total > 260) return undefined;
  return Math.round(total);
}

function formatFitLabel(raw: unknown): string | undefined {
  if (typeof raw === 'string' && raw.trim()) {
    return raw
      .trim()
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return `#${raw}`;
  }
  return undefined;
}

/**
 * Decode a zipped or raw Garmin `.FIT` activity payload and extract compact physiology summaries.
 * Raw 1 Hz records are intentionally discarded after aggregation to stay under Firestore payload limits.
 */
export function parseGarminFitBuffer(
  buffer: ArrayBuffer | Uint8Array,
  options: FitParseOptions
): ParsedGarminFitSummary | null {
  const inputBytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const fitBytes = extractFitBytes(inputBytes);
  if (!fitBytes) return null;

  const stream = Stream.fromByteArray(fitBytes);
  if (!Decoder.isFIT(stream)) return null;

  const decoder = new Decoder(stream);
  const { messages } = decoder.read({
    applyScaleAndOffset: true,
    expandSubFields: true,
    expandComponents: true,
    convertTypesToStrings: true,
    convertDateTimesToDates: true,
    includeUnknownData: false,
    mergeHeartRates: true,
  });

  const session = Array.isArray(messages.sessionMesgs) ? messages.sessionMesgs[0] : undefined;
  const recordMesgs: any[] = Array.isArray(messages.recordMesgs) ? messages.recordMesgs : [];
  const lapMesgs: any[] = Array.isArray(messages.lapMesgs) ? messages.lapMesgs : [];
  const eventMesgs: any[] = Array.isArray(messages.eventMesgs) ? messages.eventMesgs : [];
  const setMesgs: any[] = Array.isArray(messages.setMesgs) ? messages.setMesgs : [];
  const exerciseTitleMesgs: any[] = Array.isArray(messages.exerciseTitleMesgs) ? messages.exerciseTitleMesgs : [];

  const isFootSport =
    options.kind === 'cardio' && (options.cardioType === 'running' || options.cardioType === 'walking');
  const minMovingSpeedMps =
    options.cardioType === 'walking' ? 0.35 : options.cardioType === 'cycling' || options.cardioType === 'stationary_bike' ? 1.5 : 0.85;

  // Build normalized telemetry stream (sorted chronologically)
  const samples: TelemetrySample[] = [];
  for (const rec of recordMesgs) {
    const ts = toTimestampMs(rec.timestamp);
    if (ts === undefined) continue;
    const speedMps = toFinitePos(rec.enhancedSpeed) ?? toFinitePos(rec.speed);
    const hr = toFinitePos(rec.heartRate);
    const cadenceSpm = normalizeCadence(rec.cadence, rec.fractionalCadence, isFootSport);
    const powerWatts = toFinitePos(rec.power);
    const verticalOscillationMm = toFinitePos(rec.verticalOscillation);
    const stanceTimeMs = toFinitePos(rec.stanceTime);
    const stepLengthMm = toFinitePos(rec.stepLength);

    samples.push({
      timestampMs: ts,
      heartRateBpm: hr && hr >= 35 && hr <= 235 ? hr : undefined,
      speedMps: speedMps && speedMps <= 25 ? speedMps : undefined,
      cadenceSpm,
      powerWatts: powerWatts && powerWatts <= 2500 ? powerWatts : undefined,
      verticalOscillationMm,
      stanceTimeMs,
      stepLengthMm,
    });
  }
  samples.sort((a, b) => a.timestampMs - b.timestampMs);

  // Extract native Garmin recovery HR event (if watch recorded 2-min Recovery HR)
  let nativeRecoveryHrBpm: number | undefined;
  for (const ev of eventMesgs) {
    const eventName = String(ev.event || '').toLowerCase();
    if (typeof ev.recoveryHr === 'number' && ev.recoveryHr >= 40 && ev.recoveryHr <= 210) {
      nativeRecoveryHrBpm = ev.recoveryHr;
      break;
    }
    if ((eventName === 'recoveryhr' || eventName === 'recovery_hr') && typeof ev.data === 'number') {
      if (ev.data >= 40 && ev.data <= 210) {
        nativeRecoveryHrBpm = ev.data;
        break;
      }
    }
  }

  // Session-level summary fields
  const sessionMaxHr = toFinitePos(session?.maxHeartRate);
  const sampleMaxHr = samples.reduce((max, s) => (s.heartRateBpm && s.heartRateBpm > max ? s.heartRateBpm : max), 0);
  const maxHeartRateBpm =
    sessionMaxHr && sessionMaxHr >= 50 && sessionMaxHr <= 235
      ? Math.round(sessionMaxHr)
      : sampleMaxHr > 0
        ? Math.round(sampleMaxHr)
        : undefined;

  const avgCadenceSpm = normalizeCadence(
    session?.avgCadence ?? session?.avgRunningCadence,
    session?.avgFractionalCadence,
    isFootSport
  );
  const rawAvgPower = toFinitePos(session?.avgPower);
  const avgPowerWatts = rawAvgPower !== undefined ? Math.round(rawAvgPower) : undefined;
  const rawAvgVo = toFinitePos(session?.avgVerticalOscillation);
  const avgVerticalOscillationMm = rawAvgVo !== undefined ? Number(rawAvgVo.toFixed(1)) : undefined;
  const rawAvgGct = toFinitePos(session?.avgStanceTime);
  const avgGroundContactTimeMs = rawAvgGct !== undefined ? Math.round(rawAvgGct) : undefined;
  const rawAvgStepLen = toFinitePos(session?.avgStepLength);
  const avgStrideLengthCm = rawAvgStepLen !== undefined ? Number((rawAvgStepLen / 10).toFixed(1)) : undefined;
  const rawTeAero = toFinitePos(session?.totalTrainingEffect);
  const trainingEffectAerobic = rawTeAero !== undefined ? Number(rawTeAero.toFixed(1)) : undefined;
  const rawTeAnaero = toFinitePos(session?.totalAnaerobicTrainingEffect);
  const trainingEffectAnaerobic = rawTeAnaero !== undefined ? Number(rawTeAnaero.toFixed(1)) : undefined;

  // Laps
  const laps: CardioLapSummary[] = lapMesgs
    .slice(0, MAX_LAPS)
    .map((lap, idx): CardioLapSummary | null => {
      const dur = toFinitePos(lap.totalTimerTime) ?? toFinitePos(lap.totalElapsedTime);
      if (!dur) return null;
      const dist = toFinitePos(lap.totalDistance);
      const avgSpeed = toFinitePos(lap.enhancedAvgSpeed) ?? toFinitePos(lap.avgSpeed) ?? (dist ? dist / dur : undefined);
      const lapAvgHr = toFinitePos(lap.avgHeartRate);
      const lapMaxHr = toFinitePos(lap.maxHeartRate);
      return {
        index: idx + 1,
        durationSeconds: Math.round(dur),
        distanceMeters: dist ? Math.round(dist) : undefined,
        avgPaceSecPerKm: speedMpsToPaceSecPerKm(avgSpeed),
        avgHrBpm: lapAvgHr ? Math.round(lapAvgHr) : undefined,
        maxHrBpm: lapMaxHr ? Math.round(lapMaxHr) : undefined,
        avgCadenceSpm: normalizeCadence(lap.avgCadence ?? lap.avgRunningCadence, lap.avgFractionalCadence, isFootSport),
        avgPowerWatts: toFinitePos(lap.avgPower) ? Math.round(Number(lap.avgPower)) : undefined,
        intensity: typeof lap.intensity === 'string' ? lap.intensity.toLowerCase() : undefined,
      };
    })
    .filter((l): l is CardioLapSummary => l !== null);

  const effectiveMaxHr = options.maxHrBpm || maxHeartRateBpm || 187;
  const hrZoneBounds =
    options.zoneBounds && options.zoneBounds.length === 5
      ? options.zoneBounds
      : defaultHrZoneBounds(effectiveMaxHr);

  // Heart Rate Recovery (works for both cardio & strength!)
  const resolvedEndMs =
    options.endTimeMs ?? (samples.length > 0 ? samples[samples.length - 1].timestampMs : undefined);
  const hrr = computeHeartRateRecovery({
    samples,
    laps,
    nativeRecoveryHrBpm,
    dailyHrPoints: options.dailyHrPoints,
    endTimeMs: resolvedEndMs,
    baselineHrBpm: options.baselineHrBpm,
    maxHrBpm: effectiveMaxHr,
  });

  if (options.kind === 'strength') {
    const titleMap = new Map<string, string>();
    for (const title of exerciseTitleMesgs) {
      const key = `${title.exerciseCategory ?? ''}:${title.exerciseName ?? ''}`;
      const name = Array.isArray(title.wktStepName) ? title.wktStepName[0] : title.wktStepName;
      if (typeof name === 'string' && name.trim()) {
        titleMap.set(key, name.trim());
      }
    }

    let activeTimeSeconds = 0;
    let restTimeSeconds = 0;
    const restDurations: number[] = [];
    const garminSetsSummary: GarminStrengthSetSummary[] = [];

    for (const st of setMesgs) {
      const setTypeRaw = String(st.setType || '').toLowerCase();
      const setType: 'active' | 'rest' = setTypeRaw === 'rest' ? 'rest' : 'active';
      const dur = toFinitePos(st.duration) ?? 0;
      if (setType === 'active') activeTimeSeconds += dur;
      else {
        restTimeSeconds += dur;
        if (dur >= 10 && dur <= 600) restDurations.push(dur);
      }

      if (garminSetsSummary.length < MAX_STRENGTH_SETS) {
        const startMs = toTimestampMs(st.startTime);
        let avgHrBpm: number | undefined;
        if (startMs !== undefined && dur > 0 && samples.length > 0) {
          const endMs = startMs + dur * 1000;
          const matchedHrs = samples
            .filter((s) => s.timestampMs >= startMs && s.timestampMs < endMs && s.heartRateBpm)
            .map((s) => s.heartRateBpm!);
          if (matchedHrs.length > 0) {
            avgHrBpm = Math.round(matchedHrs.reduce((a, b) => a + b, 0) / matchedHrs.length);
          }
        }

        const catVal = Array.isArray(st.category) ? st.category[0] : st.category;
        const subVal = Array.isArray(st.categorySubtype) ? st.categorySubtype[0] : st.categorySubtype;
        const customTitle = titleMap.get(`${catVal ?? ''}:${subVal ?? ''}`);

        garminSetsSummary.push({
          category: customTitle || formatFitLabel(catVal),
          subCategory: customTitle ? undefined : formatFitLabel(subVal),
          reps: typeof st.repetitions === 'number' && st.repetitions > 0 ? Math.round(st.repetitions) : undefined,
          weightKg:
            typeof st.weight === 'number' && Number.isFinite(st.weight) && st.weight > 0
              ? Number(st.weight.toFixed(1))
              : undefined,
          durationSeconds: dur > 0 ? Math.round(dur) : undefined,
          setType,
          avgHrBpm,
        });
      }
    }

    const avgRestSeconds =
      restDurations.length > 0
        ? Math.round(restDurations.reduce((a, b) => a + b, 0) / restDurations.length)
        : undefined;

    return {
      maxHeartRateBpm,
      hrr,
      activeTimeSeconds: activeTimeSeconds > 0 ? Math.round(activeTimeSeconds) : undefined,
      restTimeSeconds: restTimeSeconds > 0 ? Math.round(restTimeSeconds) : undefined,
      avgRestSeconds,
      garminSetsSummary: garminSetsSummary.length > 0 ? garminSetsSummary : undefined,
    };
  }

  // Cardio physiology calculations
  const zoneBreakdown = computeZoneBreakdown(samples, hrZoneBounds, {
    minMovingSpeedMps,
    warmupTrimSeconds: samples.length >= 2100 ? 300 : 0,
  });
  const { aerobicDecouplingPct, efficiencyFactor } = computeAerobicDecoupling(samples, {
    minMovingSpeedMps,
  });
  const best20 = computeBestSustainedEffort(samples, 20, { minMovingSpeedMps });
  const best30 = computeBestSustainedEffort(samples, 30, { minMovingSpeedMps });

  return {
    maxHeartRateBpm,
    avgCadenceSpm,
    avgPowerWatts,
    avgVerticalOscillationMm,
    avgGroundContactTimeMs,
    avgStrideLengthCm,
    trainingEffectAerobic,
    trainingEffectAnaerobic,
    zoneBreakdown: zoneBreakdown.length > 0 ? zoneBreakdown : undefined,
    hrZoneBounds,
    aerobicDecouplingPct,
    efficiencyFactor,
    best20MinPaceSecPerKm: best20?.avgPaceSecPerKm,
    best20MinHrBpm: best20?.avgHrBpm,
    best30MinPaceSecPerKm: best30?.avgPaceSecPerKm,
    best30MinHrBpm: best30?.avgHrBpm,
    hrr,
    laps: laps.length > 0 ? laps : undefined,
  };
}
