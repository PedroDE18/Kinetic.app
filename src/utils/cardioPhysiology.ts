import type {
  CardioLapSummary,
  CardioSession,
  HeartRateRecoveryMetric,
  HeartRateZoneMetric,
  HeartRateZoneRange,
} from '../types';

export interface TelemetrySample {
  timestampMs: number;
  heartRateBpm?: number;
  speedMps?: number;
  cadenceSpm?: number;
  powerWatts?: number;
  verticalOscillationMm?: number;
  stanceTimeMs?: number;
  stepLengthMm?: number;
}

export interface ThresholdEstimate {
  hrBpm?: number;
  paceSecPerKm?: number;
  speedKmh?: number;
  confidence: 'high' | 'medium' | 'low';
  method: string;
  sampleCount: number;
}

export interface ZonePaceAggregate {
  zone: 1 | 2 | 3 | 4 | 5;
  minBpm?: number;
  maxBpm?: number;
  totalSeconds: number;
  pctOfTotal: number;
  avgPaceSecPerKm?: number;
  avgSpeedKmh?: number;
  avgHrBpm?: number;
  avgCadenceSpm?: number;
  avgPowerWatts?: number;
  sessionCount: number;
}

export interface HrrTrendPoint {
  date: string;
  label: string;
  hrr60Bpm?: number;
  hrr120Bpm?: number;
  recoveryRateBpmPerMin?: number;
  minutesToBaseline?: number;
  tauSeconds?: number;
  source: HeartRateRecoveryMetric['source'];
  confidence: HeartRateRecoveryMetric['confidence'];
  sessionName: string;
}

export interface CardioPhysiologySummary {
  zoneAggregates: ZonePaceAggregate[];
  totalZoneSeconds: number;
  lt1: ThresholdEstimate | null;
  lt2: ThresholdEstimate | null;
  z2PaceTrend: Array<{ xLabel: string; date: string; paceSecPerKm: number; avgHrBpm?: number }>;
  decouplingTrend: Array<{ xLabel: string; date: string; decouplingPct: number; efficiencyFactor?: number }>;
  hrrSummary: {
    latest: HrrTrendPoint | null;
    avgHrr60Bpm?: number;
    avgHrr120Bpm?: number;
    avgRateBpmPerMin?: number;
    avgMinutesToBaseline?: number;
    bestHrr60Bpm?: number;
    bestHrr120Bpm?: number;
    trend: HrrTrendPoint[];
    highConfidenceCount: number;
    totalCount: number;
  };
  enrichedSessionCount: number;
}

/** Standard 5-zone %HRmax fallback when Garmin biometric zones are unavailable. */
export function defaultHrZoneBounds(maxHrBpm: number = 187): HeartRateZoneRange[] {
  const safeMax = Number.isFinite(maxHrBpm) && maxHrBpm >= 130 && maxHrBpm <= 225 ? Math.round(maxHrBpm) : 187;
  const z1Min = Math.round(safeMax * 0.5);
  const z2Min = Math.round(safeMax * 0.6);
  const z3Min = Math.round(safeMax * 0.7);
  const z4Min = Math.round(safeMax * 0.8);
  const z5Min = Math.round(safeMax * 0.9);
  return [
    { zone: 1, minBpm: z1Min, maxBpm: z2Min - 1 },
    { zone: 2, minBpm: z2Min, maxBpm: z3Min - 1 },
    { zone: 3, minBpm: z3Min, maxBpm: z4Min - 1 },
    { zone: 4, minBpm: z4Min, maxBpm: z5Min - 1 },
    { zone: 5, minBpm: z5Min, maxBpm: safeMax },
  ];
}

export function classifyHrZone(hrBpm: number, bounds: HeartRateZoneRange[]): (1 | 2 | 3 | 4 | 5) | null {
  if (!Number.isFinite(hrBpm) || hrBpm < 35 || hrBpm > 240 || bounds.length === 0) return null;
  const sorted = [...bounds].sort((a, b) => a.zone - b.zone);
  if (hrBpm < sorted[0].minBpm) {
    // Only count below Z1 if reasonably active (>= 45% of top max)
    return hrBpm >= sorted[sorted.length - 1].maxBpm * 0.45 ? sorted[0].zone : null;
  }
  for (const b of sorted) {
    if (hrBpm >= b.minBpm && hrBpm <= b.maxBpm) return b.zone;
  }
  return sorted[sorted.length - 1].zone;
}

export function speedMpsToPaceSecPerKm(speedMps?: number): number | undefined {
  if (typeof speedMps !== 'number' || !Number.isFinite(speedMps) || speedMps <= 0.4) return undefined;
  const secPerKm = Math.round(1000 / speedMps);
  // Clamp absurd pace glitches (< 2:00/km or > 30:00/km)
  if (secPerKm < 120 || secPerKm > 1800) return undefined;
  return secPerKm;
}

export function formatPaceSec(secPerKm?: number): string {
  if (typeof secPerKm !== 'number' || !Number.isFinite(secPerKm) || secPerKm <= 0) return '--';
  const rounded = Math.round(secPerKm);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function getSampleDtSeconds(samples: TelemetrySample[], index: number, maxDt: number = 15): number {
  if (samples.length <= 1) return 1;
  if (index === 0) {
    const dt = (samples[1].timestampMs - samples[0].timestampMs) / 1000;
    return Number.isFinite(dt) && dt > 0 ? Math.min(maxDt, dt) : 1;
  }
  const dt = (samples[index].timestampMs - samples[index - 1].timestampMs) / 1000;
  return Number.isFinite(dt) && dt > 0 ? Math.min(maxDt, dt) : 1;
}

/**
 * Bucket timestamped telemetry into Z1-Z5 time-in-zone and steady moving pace/speed/cadence/power.
 */
export function computeZoneBreakdown(
  samples: TelemetrySample[],
  zoneBounds: HeartRateZoneRange[],
  options: {
    minMovingSpeedMps?: number;
    warmupTrimSeconds?: number;
  } = {}
): HeartRateZoneMetric[] {
  if (samples.length === 0 || zoneBounds.length === 0) return [];
  const minMovingSpeedMps = options.minMovingSpeedMps ?? 0.8;
  const warmupTrimMs = Math.max(0, (options.warmupTrimSeconds ?? 0) * 1000);
  const startMs = samples[0].timestampMs;

  const buckets = new Map<
    1 | 2 | 3 | 4 | 5,
    {
      seconds: number;
      movingSeconds: number;
      speedSumWeighted: number;
      hrSumWeighted: number;
      hrWeight: number;
      cadenceSumWeighted: number;
      cadenceWeight: number;
      powerSumWeighted: number;
      powerWeight: number;
      sampleCount: number;
    }
  >();

  for (const z of [1, 2, 3, 4, 5] as const) {
    buckets.set(z, {
      seconds: 0,
      movingSeconds: 0,
      speedSumWeighted: 0,
      hrSumWeighted: 0,
      hrWeight: 0,
      cadenceSumWeighted: 0,
      cadenceWeight: 0,
      powerSumWeighted: 0,
      powerWeight: 0,
      sampleCount: 0,
    });
  }

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (typeof s.heartRateBpm !== 'number' || !Number.isFinite(s.heartRateBpm)) continue;
    const zone = classifyHrZone(s.heartRateBpm, zoneBounds);
    if (!zone) continue;

    const dt = getSampleDtSeconds(samples, i);
    const b = buckets.get(zone)!;
    b.seconds += dt;
    b.hrSumWeighted += s.heartRateBpm * dt;
    b.hrWeight += dt;
    b.sampleCount += 1;

    const pastWarmup = s.timestampMs - startMs >= warmupTrimMs;
    const isMoving =
      typeof s.speedMps === 'number' && Number.isFinite(s.speedMps) && s.speedMps >= minMovingSpeedMps;
    if (pastWarmup && isMoving) {
      b.movingSeconds += dt;
      b.speedSumWeighted += s.speedMps! * dt;
      if (typeof s.cadenceSpm === 'number' && s.cadenceSpm > 0 && s.cadenceSpm < 260) {
        b.cadenceSumWeighted += s.cadenceSpm * dt;
        b.cadenceWeight += dt;
      }
      if (typeof s.powerWatts === 'number' && s.powerWatts > 0 && s.powerWatts < 2000) {
        b.powerSumWeighted += s.powerWatts * dt;
        b.powerWeight += dt;
      }
    }
  }

  const out: HeartRateZoneMetric[] = [];
  for (const z of [1, 2, 3, 4, 5] as const) {
    const b = buckets.get(z)!;
    if (b.seconds <= 0) continue;
    const avgSpeedMps = b.movingSeconds >= 10 ? b.speedSumWeighted / b.movingSeconds : undefined;
    out.push({
      zone: z,
      seconds: Math.round(b.seconds),
      avgPaceSecPerKm: speedMpsToPaceSecPerKm(avgSpeedMps),
      avgSpeedKmh: avgSpeedMps ? Number((avgSpeedMps * 3.6).toFixed(2)) : undefined,
      avgHrBpm: b.hrWeight > 0 ? Math.round(b.hrSumWeighted / b.hrWeight) : undefined,
      avgCadenceSpm: b.cadenceWeight >= 10 ? Math.round(b.cadenceSumWeighted / b.cadenceWeight) : undefined,
      avgPowerWatts: b.powerWeight >= 10 ? Math.round(b.powerSumWeighted / b.powerWeight) : undefined,
      sampleCount: b.sampleCount,
    });
  }
  return out;
}

/**
 * Aerobic decoupling (Pa:Hr drift) and Efficiency Factor (m/min per bpm).
 * Requires >= 24 min moving effort after optional 5-min warmup trim.
 * <= 5% indicates strong aerobic coupling (at or below LT1).
 */
export function computeAerobicDecoupling(
  samples: TelemetrySample[],
  options: {
    minMovingSpeedMps?: number;
    minTotalMovingSeconds?: number;
    warmupTrimSeconds?: number;
  } = {}
): { aerobicDecouplingPct?: number; efficiencyFactor?: number } {
  const minMovingSpeedMps = options.minMovingSpeedMps ?? 1.0;
  const minTotalMovingSeconds = options.minTotalMovingSeconds ?? 24 * 60;
  if (samples.length < 30) return {};

  const totalSpanSec = (samples[samples.length - 1].timestampMs - samples[0].timestampMs) / 1000;
  const trimSec = options.warmupTrimSeconds ?? (totalSpanSec >= 35 * 60 ? 5 * 60 : 0);
  const startCutoffMs = samples[0].timestampMs + trimSec * 1000;

  let totalMovingSec = 0;
  const moving: Array<{ dt: number; speedMps: number; hrBpm: number }> = [];
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s.timestampMs < startCutoffMs) continue;
    if (
      typeof s.speedMps !== 'number' ||
      !Number.isFinite(s.speedMps) ||
      s.speedMps < minMovingSpeedMps ||
      typeof s.heartRateBpm !== 'number' ||
      !Number.isFinite(s.heartRateBpm) ||
      s.heartRateBpm < 60
    ) {
      continue;
    }
    const dt = getSampleDtSeconds(samples, i);
    moving.push({ dt, speedMps: s.speedMps, hrBpm: s.heartRateBpm });
    totalMovingSec += dt;
  }

  if (totalMovingSec <= 0) return {};

  const totalSpeedDist = moving.reduce((acc, m) => acc + m.speedMps * m.dt, 0);
  const totalHrWeight = moving.reduce((acc, m) => acc + m.hrBpm * m.dt, 0);
  const avgSpeedMpmAll = (totalSpeedDist / totalMovingSec) * 60;
  const avgHrAll = totalHrWeight / totalMovingSec;
  const efficiencyFactor = avgHrAll > 0 ? Number((avgSpeedMpmAll / avgHrAll).toFixed(3)) : undefined;

  if (totalMovingSec < minTotalMovingSeconds) {
    return { efficiencyFactor };
  }

  const halfSec = totalMovingSec / 2;
  let elapsed = 0;
  let h1Sec = 0;
  let h1Dist = 0;
  let h1Hr = 0;
  let h2Sec = 0;
  let h2Dist = 0;
  let h2Hr = 0;

  for (const m of moving) {
    if (elapsed + m.dt <= halfSec) {
      h1Sec += m.dt;
      h1Dist += m.speedMps * m.dt;
      h1Hr += m.hrBpm * m.dt;
    } else if (elapsed >= halfSec) {
      h2Sec += m.dt;
      h2Dist += m.speedMps * m.dt;
      h2Hr += m.hrBpm * m.dt;
    } else {
      const part1 = halfSec - elapsed;
      const part2 = m.dt - part1;
      h1Sec += part1;
      h1Dist += m.speedMps * part1;
      h1Hr += m.hrBpm * part1;
      h2Sec += part2;
      h2Dist += m.speedMps * part2;
      h2Hr += m.hrBpm * part2;
    }
    elapsed += m.dt;
  }

  if (h1Sec <= 0 || h2Sec <= 0 || h1Hr <= 0 || h2Hr <= 0) {
    return { efficiencyFactor };
  }
  const ef1 = ((h1Dist / h1Sec) * 60) / (h1Hr / h1Sec);
  const ef2 = ((h2Dist / h2Sec) * 60) / (h2Hr / h2Sec);
  if (ef1 <= 0) return { efficiencyFactor };

  const decouplingPct = Number((((ef1 - ef2) / ef1) * 100).toFixed(1));
  if (!Number.isFinite(decouplingPct) || Math.abs(decouplingPct) > 60) {
    return { efficiencyFactor };
  }
  return { aerobicDecouplingPct: decouplingPct, efficiencyFactor };
}

/**
 * Find the fastest sustained moving effort over a rolling window (e.g. 20 or 30 min).
 */
export function computeBestSustainedEffort(
  samples: TelemetrySample[],
  windowMinutes: number,
  options: { minMovingSpeedMps?: number; minCoverageRatio?: number } = {}
): { avgPaceSecPerKm: number; avgHrBpm?: number; avgSpeedKmh: number } | null {
  const windowMs = windowMinutes * 60 * 1000;
  const minMovingSpeedMps = options.minMovingSpeedMps ?? 1.0;
  const minCoverageSec = windowMinutes * 60 * (options.minCoverageRatio ?? 0.85);
  if (samples.length < 10) return null;

  const spanMs = samples[samples.length - 1].timestampMs - samples[0].timestampMs;
  if (spanMs < windowMs * 0.95) return null;

  let left = 0;
  let distSum = 0;
  let moveSecSum = 0;
  let hrWeightedSum = 0;
  let hrWeightSum = 0;

  let bestSpeedMps = 0;
  let bestHrBpm: number | undefined;

  const sampleContrib = (i: number) => {
    const s = samples[i];
    const dt = getSampleDtSeconds(samples, i);
    const moving =
      typeof s.speedMps === 'number' && Number.isFinite(s.speedMps) && s.speedMps >= minMovingSpeedMps;
    return {
      dt: moving ? dt : 0,
      dist: moving ? s.speedMps! * dt : 0,
      hrW: moving && typeof s.heartRateBpm === 'number' && s.heartRateBpm > 50 ? s.heartRateBpm * dt : 0,
      hrDt: moving && typeof s.heartRateBpm === 'number' && s.heartRateBpm > 50 ? dt : 0,
    };
  };

  const contribs = samples.map((_, i) => sampleContrib(i));

  for (let right = 0; right < samples.length; right++) {
    distSum += contribs[right].dist;
    moveSecSum += contribs[right].dt;
    hrWeightedSum += contribs[right].hrW;
    hrWeightSum += contribs[right].hrDt;

    while (left < right && samples[right].timestampMs - samples[left].timestampMs > windowMs) {
      distSum -= contribs[left].dist;
      moveSecSum -= contribs[left].dt;
      hrWeightedSum -= contribs[left].hrW;
      hrWeightSum -= contribs[left].hrDt;
      left++;
    }

    const elapsedMs = samples[right].timestampMs - samples[left].timestampMs;
    if (elapsedMs >= windowMs * 0.95 && moveSecSum >= minCoverageSec) {
      const avgSpeedMps = distSum / moveSecSum;
      if (avgSpeedMps > bestSpeedMps) {
        bestSpeedMps = avgSpeedMps;
        bestHrBpm = hrWeightSum > 0 ? Math.round(hrWeightedSum / hrWeightSum) : undefined;
      }
    }
  }

  const pace = speedMpsToPaceSecPerKm(bestSpeedMps);
  if (!pace) return null;
  return {
    avgPaceSecPerKm: pace,
    avgHrBpm: bestHrBpm,
    avgSpeedKmh: Number((bestSpeedMps * 3.6).toFixed(2)),
  };
}

function interpolateHrAtOffset(
  points: Array<{ tSec: number; hr: number }>,
  targetSec: number,
  toleranceSec: number
): number | undefined {
  if (points.length === 0) return undefined;
  let before: { tSec: number; hr: number } | null = null;
  let after: { tSec: number; hr: number } | null = null;
  for (const p of points) {
    if (p.tSec <= targetSec) before = p;
    if (p.tSec >= targetSec) {
      after = p;
      break;
    }
  }
  if (before && Math.abs(before.tSec - targetSec) <= toleranceSec * 0.25) return before.hr;
  if (after && Math.abs(after.tSec - targetSec) <= toleranceSec * 0.25) return after.hr;
  if (before && after && after.tSec - before.tSec <= toleranceSec) {
    const ratio = (targetSec - before.tSec) / (after.tSec - before.tSec);
    return before.hr + ratio * (after.hr - before.hr);
  }
  if (before && targetSec - before.tSec <= toleranceSec * 0.5) return before.hr;
  if (after && after.tSec - targetSec <= toleranceSec * 0.5) return after.hr;
  return undefined;
}

/**
 * Fit exponential HR decay: HR(t) = baseline + (peak - baseline) * exp(-t / tau).
 * Returns tauSeconds, fitR2, and minutesToBaseline (crossing baseline + 10 bpm).
 */
function fitExponentialDecay(
  points: Array<{ tSec: number; hr: number }>,
  baselineHrBpm: number
): { tauSeconds?: number; fitR2?: number; minutesToBaseline?: number } {
  const valid = points.filter((p) => p.tSec >= 0 && p.tSec <= 25 * 60 && p.hr > baselineHrBpm + 4);
  if (valid.length < 4) return {};

  const xs = valid.map((p) => p.tSec);
  const ys = valid.map((p) => Math.log(p.hr - baselineHrBpm));
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;

  let cov = 0;
  let varX = 0;
  let varY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    cov += dx * dy;
    varX += dx * dx;
    varY += dy * dy;
  }
  if (varX <= 0 || varY <= 0) return {};

  const slope = cov / varX;
  if (slope >= -0.0003) return {}; // Not meaningfully decaying

  const r = cov / Math.sqrt(varX * varY);
  const r2 = r * r;
  if (r2 < 0.55) return { fitR2: Number(r2.toFixed(2)) };

  const tauSeconds = Math.round(-1 / slope);
  if (tauSeconds < 20 || tauSeconds > 3600) return {};

  const amplitude = Math.exp(meanY - slope * meanX);
  const targetDelta = 10; // baseline + 10 bpm
  let minutesToBaseline: number | undefined;
  if (amplitude > targetDelta) {
    const tTargetSec = tauSeconds * Math.log(amplitude / targetDelta);
    if (Number.isFinite(tTargetSec) && tTargetSec > 0 && tTargetSec <= 120 * 60) {
      minutesToBaseline = Number((tTargetSec / 60).toFixed(1));
    }
  }

  return {
    tauSeconds,
    fitR2: Number(r2.toFixed(2)),
    minutesToBaseline,
  };
}

/**
 * Compute Heart Rate Recovery (HRR) using a 4-tier fallback hierarchy:
 *  1. fit_event: Garmin native post-stop 2-min Recovery HR event (high confidence)
 *  2. fit_cooldown: 1 Hz end-of-activity cooldown/stop decay (high confidence)
 *  3. interval_rest: rest laps >= 60s following vigorous effort (medium confidence)
 *  4. daily_hr_stream: Garmin 24/7 ~2-min epoch HR after activity endTime (low confidence)
 */
export function computeHeartRateRecovery(params: {
  samples?: TelemetrySample[];
  laps?: CardioLapSummary[];
  nativeRecoveryHrBpm?: number;
  dailyHrPoints?: Array<[number, number]>; // [timestampMs, bpm]
  endTimeMs?: number;
  baselineHrBpm?: number;
  maxHrBpm?: number;
}): HeartRateRecoveryMetric | undefined {
  const { samples = [], laps = [], nativeRecoveryHrBpm, dailyHrPoints = [], endTimeMs, baselineHrBpm, maxHrBpm } =
    params;

  const validHrSamples = samples.filter(
    (s): s is TelemetrySample & { heartRateBpm: number } =>
      typeof s.heartRateBpm === 'number' && Number.isFinite(s.heartRateBpm) && s.heartRateBpm >= 40 && s.heartRateBpm <= 230
  );

  // Tier 1: Garmin native 2-min recovery HR event inside .FIT
  if (
    typeof nativeRecoveryHrBpm === 'number' &&
    Number.isFinite(nativeRecoveryHrBpm) &&
    nativeRecoveryHrBpm >= 40 &&
    nativeRecoveryHrBpm <= 210 &&
    validHrSamples.length > 0
  ) {
    const endMs = validHrSamples[validHrSamples.length - 1].timestampMs;
    const lastMinute = validHrSamples.filter((s) => s.timestampMs >= endMs - 60_000);
    const peakHr = Math.round(Math.max(...lastMinute.map((s) => s.heartRateBpm)));
    const hrr120 = peakHr - Math.round(nativeRecoveryHrBpm);
    if (hrr120 >= 5 && hrr120 <= 120) {
      return {
        peakHrBpm: peakHr,
        hrr120Bpm: hrr120,
        endHrBpm: Math.round(nativeRecoveryHrBpm),
        recoveryRateBpmPerMin: Number((hrr120 / 2).toFixed(1)),
        baselineHrBpm,
        source: 'fit_event',
        confidence: 'high',
        notes: 'Garmin 2-min Recovery HR event',
      };
    }
  }

  // Tier 2: 1 Hz cooldown/stop decay at the end of .FIT
  if (validHrSamples.length >= 90) {
    const endMs = validHrSamples[validHrSamples.length - 1].timestampMs;
    // Search peak HR in the last 10 minutes of the activity
    const tail = validHrSamples.filter((s) => s.timestampMs >= endMs - 10 * 60_000);
    if (tail.length >= 30) {
      // Pick the LAST occurrence of the peak HR in the tail so recovery starts when HR actually begins dropping
      let peakIdx = 0;
      for (let i = 1; i < tail.length; i++) {
        if (tail[i].heartRateBpm >= tail[peakIdx].heartRateBpm) peakIdx = i;
      }
      const peak = tail[peakIdx];
      const postPeakSec = (endMs - peak.timestampMs) / 1000;
      const hrAtEnd = tail[tail.length - 1].heartRateBpm;
      const minThreshold = (maxHrBpm || 185) * 0.65;

      // Require >= 60s after peak, peak genuinely elevated, and real HR drop (>= 8 bpm)
      if (postPeakSec >= 60 && peak.heartRateBpm >= minThreshold && peak.heartRateBpm - hrAtEnd >= 8) {
        const postSeries = tail.slice(peakIdx).map((s) => ({
          tSec: (s.timestampMs - peak.timestampMs) / 1000,
          hr: s.heartRateBpm,
        }));
        const hr60 = interpolateHrAtOffset(postSeries, 60, 20);
        const hr120 = interpolateHrAtOffset(postSeries, 120, 30);
        const hr300 = interpolateHrAtOffset(postSeries, 300, 45);
        const hrr60 = hr60 !== undefined ? Math.round(peak.heartRateBpm - hr60) : undefined;
        const hrr120 = hr120 !== undefined ? Math.round(peak.heartRateBpm - hr120) : undefined;
        const hrr300 = hr300 !== undefined ? Math.round(peak.heartRateBpm - hr300) : undefined;

        const refDrop = hrr120 ?? hrr60;
        const refMin = hrr120 !== undefined ? 2 : 1;
        const recoveryRate =
          refDrop !== undefined && refDrop > 0 ? Number((refDrop / refMin).toFixed(1)) : undefined;

        const decay =
          baselineHrBpm && baselineHrBpm > 35 && postSeries.length >= 15
            ? fitExponentialDecay(postSeries, baselineHrBpm)
            : {};

        if ((hrr60 !== undefined && hrr60 >= 5) || (hrr120 !== undefined && hrr120 >= 8)) {
          return {
            peakHrBpm: Math.round(peak.heartRateBpm),
            hrr60Bpm: hrr60 !== undefined && hrr60 >= 0 ? hrr60 : undefined,
            hrr120Bpm: hrr120 !== undefined && hrr120 >= 0 ? hrr120 : undefined,
            hrr300Bpm: hrr300 !== undefined && hrr300 >= 0 ? hrr300 : undefined,
            recoveryRateBpmPerMin: recoveryRate,
            tauSeconds: decay.tauSeconds,
            minutesToBaseline: decay.minutesToBaseline,
            baselineHrBpm,
            endHrBpm: Math.round(hrAtEnd),
            fitR2: decay.fitR2,
            source: 'fit_cooldown',
            confidence: 'high',
            notes: `1 Hz cooldown window (${Math.round(postPeakSec)}s post-peak)`,
          };
        }
      }
    }
  }

  // Tier 3: Rest laps after vigorous interval laps
  if (laps.length >= 2) {
    const restDrops: number[] = [];
    const peakHrs: number[] = [];
    for (let i = 1; i < laps.length; i++) {
      const prev = laps[i - 1];
      const curr = laps[i];
      const isRest = curr.intensity === 'rest' || curr.intensity === 'recovery' || curr.intensity === 'cooldown';
      const prevPeak = prev.maxHrBpm ?? prev.avgHrBpm;
      if (isRest && curr.durationSeconds >= 50 && prevPeak && curr.avgHrBpm && prevPeak - curr.avgHrBpm >= 10) {
        const dropPerMin = ((prevPeak - curr.avgHrBpm) / Math.max(1, curr.durationSeconds / 60)) * 2;
        restDrops.push(Math.round(Math.min(90, Math.max(5, dropPerMin))));
        peakHrs.push(prevPeak);
      }
    }
    if (restDrops.length > 0) {
      restDrops.sort((a, b) => a - b);
      const medDrop = restDrops[Math.floor(restDrops.length / 2)];
      const avgPeak = Math.round(peakHrs.reduce((a, b) => a + b, 0) / peakHrs.length);
      return {
        peakHrBpm: avgPeak,
        hrr120Bpm: medDrop,
        recoveryRateBpmPerMin: Number((medDrop / 2).toFixed(1)),
        baselineHrBpm,
        source: 'interval_rest',
        confidence: 'medium',
        notes: `Median of ${restDrops.length} interval recovery lap${restDrops.length === 1 ? '' : 's'}`,
      };
    }
  }

  // Tier 4: All-day ~2-min epoch HR stream after session endTime
  if (dailyHrPoints.length >= 5 && typeof endTimeMs === 'number' && Number.isFinite(endTimeMs)) {
    const windowPoints = dailyHrPoints
      .filter(
        ([ts, hr]) =>
          Number.isFinite(ts) &&
          Number.isFinite(hr) &&
          hr >= 35 &&
          hr <= 230 &&
          ts >= endTimeMs - 4 * 60_000 &&
          ts <= endTimeMs + 45 * 60_000
      )
      .sort((a, b) => a[0] - b[0]);

    if (windowPoints.length >= 4) {
      // Find peak HR around end of session (-4 min to +2 min)
      const peakCandidates = windowPoints.filter(([ts]) => ts <= endTimeMs + 2 * 60_000);
      if (peakCandidates.length > 0) {
        let peakEntry = peakCandidates[0];
        for (const p of peakCandidates) {
          if (p[1] >= peakEntry[1]) peakEntry = p;
        }
        const [peakTs, peakHr] = peakEntry;
        const postSeries = windowPoints
          .filter(([ts]) => ts >= peakTs)
          .map(([ts, hr]) => ({ tSec: (ts - peakTs) / 1000, hr }));

        const baseline =
          baselineHrBpm && baselineHrBpm >= 35
            ? baselineHrBpm
            : Math.min(...dailyHrPoints.map((p) => p[1]).filter((h) => h >= 35 && h <= 120));

        if (postSeries.length >= 3 && peakHr >= 100) {
          const hr120 = interpolateHrAtOffset(postSeries, 120, 180);
          const hr300 = interpolateHrAtOffset(postSeries, 300, 240);
          const hrr120 = hr120 !== undefined ? Math.round(peakHr - hr120) : undefined;
          const hrr300 = hr300 !== undefined ? Math.round(peakHr - hr300) : undefined;

          // Observed time to reach baseline + 10 bpm
          let observedMinToBase: number | undefined;
          if (Number.isFinite(baseline) && baseline > 35) {
            const targetHr = baseline + 10;
            const hit = postSeries.find((p) => p.tSec >= 60 && p.hr <= targetHr);
            if (hit) observedMinToBase = Number((hit.tSec / 60).toFixed(1));
          }

          const decay =
            Number.isFinite(baseline) && baseline > 35 ? fitExponentialDecay(postSeries, baseline) : {};

          const rate =
            hrr120 !== undefined && hrr120 > 0
              ? Number((hrr120 / 2).toFixed(1))
              : hrr300 !== undefined && hrr300 > 0
                ? Number((hrr300 / 5).toFixed(1))
                : undefined;

          if ((hrr120 !== undefined && hrr120 >= 6) || (hrr300 !== undefined && hrr300 >= 10)) {
            return {
              peakHrBpm: Math.round(peakHr),
              hrr120Bpm: hrr120 !== undefined && hrr120 >= 0 ? hrr120 : undefined,
              hrr300Bpm: hrr300 !== undefined && hrr300 >= 0 ? hrr300 : undefined,
              recoveryRateBpmPerMin: rate,
              tauSeconds: decay.tauSeconds,
              minutesToBaseline: observedMinToBase ?? decay.minutesToBaseline,
              baselineHrBpm: Number.isFinite(baseline) ? Math.round(baseline) : undefined,
              endHrBpm: Math.round(postSeries[postSeries.length - 1].hr),
              fitR2: decay.fitR2,
              source: 'daily_hr_stream',
              confidence: 'low',
              notes: 'Estimated from Garmin 24/7 ~2-min HR stream post-workout',
            };
          }
        }
      }
    }
  }

  return undefined;
}

/**
 * Aggregate Pace-by-Zone, LT1/LT2 estimates, Aerobic Decoupling, and HRR trend across cardio sessions.
 */
export function estimateCardioThresholds(
  sessions: CardioSession[],
  options: {
    modality?: string;
    hrZoneBounds?: HeartRateZoneRange[];
    vo2Max?: number;
  } = {}
): CardioPhysiologySummary {
  const sortedAsc = [...sessions]
    .filter((s) => !s.linkedSessionId)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const modalitySessions =
    options.modality && options.modality !== 'all'
      ? sortedAsc.filter(
          (s) =>
            (s.activity || s.type) === options.modality ||
            (options.modality === 'cycling' && (s.activity || s.type) === 'stationary_bike')
        )
      : sortedAsc;

  const zoneSums = new Map<
    1 | 2 | 3 | 4 | 5,
    {
      seconds: number;
      paceWeighted: number;
      paceWeight: number;
      speedWeighted: number;
      speedWeight: number;
      hrWeighted: number;
      hrWeight: number;
      cadenceWeighted: number;
      cadenceWeight: number;
      powerWeighted: number;
      powerWeight: number;
      sessionCount: number;
    }
  >();
  for (const z of [1, 2, 3, 4, 5] as const) {
    zoneSums.set(z, {
      seconds: 0,
      paceWeighted: 0,
      paceWeight: 0,
      speedWeighted: 0,
      speedWeight: 0,
      hrWeighted: 0,
      hrWeight: 0,
      cadenceWeighted: 0,
      cadenceWeight: 0,
      powerWeighted: 0,
      powerWeight: 0,
      sessionCount: 0,
    });
  }

  let latestBounds = options.hrZoneBounds;
  let enrichedSessionCount = 0;

  const z2PaceTrend: CardioPhysiologySummary['z2PaceTrend'] = [];
  const decouplingTrend: CardioPhysiologySummary['decouplingTrend'] = [];
  const hrrTrend: HrrTrendPoint[] = [];

  for (const s of modalitySessions) {
    const hasEnrichment = Boolean(
      (s.zoneBreakdown && s.zoneBreakdown.length > 0) ||
        s.aerobicDecouplingPct !== undefined ||
        s.best20MinPaceSecPerKm !== undefined ||
        s.hrr !== undefined
    );
    if (hasEnrichment) enrichedSessionCount += 1;
    if (!latestBounds && s.hrZoneBounds?.length) latestBounds = s.hrZoneBounds;

    if (s.zoneBreakdown?.length) {
      for (const zb of s.zoneBreakdown) {
        const agg = zoneSums.get(zb.zone);
        if (!agg || zb.seconds <= 0) continue;
        agg.seconds += zb.seconds;
        agg.sessionCount += 1;
        if (zb.avgPaceSecPerKm && zb.avgPaceSecPerKm > 0) {
          agg.paceWeighted += zb.avgPaceSecPerKm * zb.seconds;
          agg.paceWeight += zb.seconds;
        }
        if (zb.avgSpeedKmh && zb.avgSpeedKmh > 0) {
          agg.speedWeighted += zb.avgSpeedKmh * zb.seconds;
          agg.speedWeight += zb.seconds;
        }
        if (zb.avgHrBpm && zb.avgHrBpm > 0) {
          agg.hrWeighted += zb.avgHrBpm * zb.seconds;
          agg.hrWeight += zb.seconds;
        }
        if (zb.avgCadenceSpm && zb.avgCadenceSpm > 0) {
          agg.cadenceWeighted += zb.avgCadenceSpm * zb.seconds;
          agg.cadenceWeight += zb.seconds;
        }
        if (zb.avgPowerWatts && zb.avgPowerWatts > 0) {
          agg.powerWeighted += zb.avgPowerWatts * zb.seconds;
          agg.powerWeight += zb.seconds;
        }
      }

      const z2 = s.zoneBreakdown.find((z) => z.zone === 2);
      if (z2 && z2.seconds >= 300 && z2.avgPaceSecPerKm) {
        z2PaceTrend.push({
          date: s.date.slice(0, 10),
          xLabel: s.date.slice(5, 10),
          paceSecPerKm: z2.avgPaceSecPerKm,
          avgHrBpm: z2.avgHrBpm,
        });
      }
    }

    if (typeof s.aerobicDecouplingPct === 'number' && Number.isFinite(s.aerobicDecouplingPct)) {
      decouplingTrend.push({
        date: s.date.slice(0, 10),
        xLabel: s.date.slice(5, 10),
        decouplingPct: s.aerobicDecouplingPct,
        efficiencyFactor: s.efficiencyFactor,
      });
    }

    if (s.hrr) {
      hrrTrend.push({
        date: s.date.slice(0, 10),
        label: s.date.slice(5, 10),
        hrr60Bpm: s.hrr.hrr60Bpm,
        hrr120Bpm: s.hrr.hrr120Bpm,
        recoveryRateBpmPerMin: s.hrr.recoveryRateBpmPerMin,
        minutesToBaseline: s.hrr.minutesToBaseline,
        tauSeconds: s.hrr.tauSeconds,
        source: s.hrr.source,
        confidence: s.hrr.confidence,
        sessionName: s.name || s.type,
      });
    }
  }

  const totalZoneSeconds = Array.from(zoneSums.values()).reduce((acc, z) => acc + z.seconds, 0);
  const zoneAggregates: ZonePaceAggregate[] = ([1, 2, 3, 4, 5] as const).map((z) => {
    const agg = zoneSums.get(z)!;
    const bound = latestBounds?.find((b) => b.zone === z);
    return {
      zone: z,
      minBpm: bound?.minBpm,
      maxBpm: bound?.maxBpm,
      totalSeconds: agg.seconds,
      pctOfTotal: totalZoneSeconds > 0 ? Math.round((agg.seconds / totalZoneSeconds) * 100) : 0,
      avgPaceSecPerKm: agg.paceWeight > 0 ? Math.round(agg.paceWeighted / agg.paceWeight) : undefined,
      avgSpeedKmh: agg.speedWeight > 0 ? Number((agg.speedWeighted / agg.speedWeight).toFixed(1)) : undefined,
      avgHrBpm: agg.hrWeight > 0 ? Math.round(agg.hrWeighted / agg.hrWeight) : undefined,
      avgCadenceSpm: agg.cadenceWeight > 0 ? Math.round(agg.cadenceWeighted / agg.cadenceWeight) : undefined,
      avgPowerWatts: agg.powerWeight > 0 ? Math.round(agg.powerWeighted / agg.powerWeight) : undefined,
      sessionCount: agg.sessionCount,
    };
  });

  // LT2 Estimate (Anaerobic / Lactate Threshold):
  // Prefer best 30-min sustained effort -> best 20-min × 0.95 (Friel) -> Z4 zone average
  let lt2: ThresholdEstimate | null = null;
  const best30 = modalitySessions
    .filter((s) => (s.best30MinPaceSecPerKm || 0) > 0)
    .sort((a, b) => (a.best30MinPaceSecPerKm || 9999) - (b.best30MinPaceSecPerKm || 9999))[0];
  const best20 = modalitySessions
    .filter((s) => (s.best20MinPaceSecPerKm || 0) > 0)
    .sort((a, b) => (a.best20MinPaceSecPerKm || 9999) - (b.best20MinPaceSecPerKm || 9999))[0];

  if (best30 && best30.best30MinPaceSecPerKm) {
    lt2 = {
      hrBpm: best30.best30MinHrBpm,
      paceSecPerKm: best30.best30MinPaceSecPerKm,
      speedKmh: Number((3600 / best30.best30MinPaceSecPerKm).toFixed(1)),
      confidence: best30.best30MinHrBpm ? 'medium' : 'low',
      method: 'Best 30-min sustained effort (Friel TT)',
      sampleCount: modalitySessions.filter((s) => (s.best30MinPaceSecPerKm || 0) > 0).length,
    };
  } else if (best20 && best20.best20MinPaceSecPerKm) {
    const estPace = Math.round(best20.best20MinPaceSecPerKm * 1.03); // 20-min ~3% faster than 60-min threshold
    const estHr = best20.best20MinHrBpm ? Math.round(best20.best20MinHrBpm * 0.97) : undefined;
    lt2 = {
      hrBpm: estHr,
      paceSecPerKm: estPace,
      speedKmh: Number((3600 / estPace).toFixed(1)),
      confidence: 'low',
      method: 'Best 20-min sustained effort (adj. ~97%)',
      sampleCount: modalitySessions.filter((s) => (s.best20MinPaceSecPerKm || 0) > 0).length,
    };
  } else {
    const z4 = zoneAggregates.find((z) => z.zone === 4);
    if (z4 && z4.totalSeconds >= 300 && (z4.avgHrBpm || z4.avgPaceSecPerKm)) {
      lt2 = {
        hrBpm: z4.avgHrBpm,
        paceSecPerKm: z4.avgPaceSecPerKm,
        speedKmh: z4.avgSpeedKmh,
        confidence: 'low',
        method: 'Zone 4 weighted average (preliminary)',
        sampleCount: z4.sessionCount,
      };
    }
  }

  // LT1 Estimate (Aerobic Threshold):
  // Prefer highest avg HR among steady runs >= 30 min with decoupling <= 5%
  let lt1: ThresholdEstimate | null = null;
  const coupledRuns = modalitySessions.filter(
    (s) =>
      typeof s.aerobicDecouplingPct === 'number' &&
      s.aerobicDecouplingPct <= 5 &&
      s.durationMinutes >= 28 &&
      (s.avgHeartRateBpm || 0) > 90
  );
  if (coupledRuns.length > 0) {
    const topCoupled = [...coupledRuns].sort((a, b) => (b.avgHeartRateBpm || 0) - (a.avgHeartRateBpm || 0))[0];
    lt1 = {
      hrBpm: topCoupled.avgHeartRateBpm,
      paceSecPerKm: topCoupled.avgPaceSecPerKm,
      speedKmh: topCoupled.avgPaceSecPerKm ? Number((3600 / topCoupled.avgPaceSecPerKm).toFixed(1)) : undefined,
      confidence: coupledRuns.length >= 3 ? 'medium' : 'low',
      method: `Steady coupled runs (Pa:Hr ≤ 5%, n=${coupledRuns.length})`,
      sampleCount: coupledRuns.length,
    };
  } else if (lt2?.hrBpm) {
    const z2 = zoneAggregates.find((z) => z.zone === 2);
    lt1 = {
      hrBpm: Math.round(lt2.hrBpm * 0.8),
      paceSecPerKm: z2?.avgPaceSecPerKm,
      speedKmh: z2?.avgSpeedKmh,
      confidence: 'low',
      method: 'Heuristic (~80% of est. LT2 HR)',
      sampleCount: 1,
    };
  } else {
    const z2 = zoneAggregates.find((z) => z.zone === 2);
    if (z2 && z2.totalSeconds >= 600 && z2.avgHrBpm) {
      lt1 = {
        hrBpm: z2.avgHrBpm,
        paceSecPerKm: z2.avgPaceSecPerKm,
        speedKmh: z2.avgSpeedKmh,
        confidence: 'low',
        method: 'Zone 2 weighted average',
        sampleCount: z2.sessionCount,
      };
    }
  }

  // HRR summary stats
  const meanOf = (vals: number[]) =>
    vals.length > 0 ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)) : undefined;

  const hrr60Vals = hrrTrend.map((p) => p.hrr60Bpm).filter((v): v is number => typeof v === 'number');
  const hrr120Vals = hrrTrend.map((p) => p.hrr120Bpm).filter((v): v is number => typeof v === 'number');
  const rateVals = hrrTrend.map((p) => p.recoveryRateBpmPerMin).filter((v): v is number => typeof v === 'number');
  const minToBaseVals = hrrTrend.map((p) => p.minutesToBaseline).filter((v): v is number => typeof v === 'number');

  return {
    zoneAggregates,
    totalZoneSeconds,
    lt1,
    lt2,
    z2PaceTrend,
    decouplingTrend,
    hrrSummary: {
      latest: hrrTrend.length > 0 ? hrrTrend[hrrTrend.length - 1] : null,
      avgHrr60Bpm: meanOf(hrr60Vals) !== undefined ? Math.round(meanOf(hrr60Vals)!) : undefined,
      avgHrr120Bpm: meanOf(hrr120Vals) !== undefined ? Math.round(meanOf(hrr120Vals)!) : undefined,
      avgRateBpmPerMin: meanOf(rateVals),
      avgMinutesToBaseline: meanOf(minToBaseVals),
      bestHrr60Bpm: hrr60Vals.length > 0 ? Math.max(...hrr60Vals) : undefined,
      bestHrr120Bpm: hrr120Vals.length > 0 ? Math.max(...hrr120Vals) : undefined,
      trend: hrrTrend,
      highConfidenceCount: hrrTrend.filter((p) => p.confidence === 'high').length,
      totalCount: hrrTrend.length,
    },
    enrichedSessionCount,
  };
}
