import {
  ActiveFastSession,
  FastingConfig,
  FastingLogRecord,
  FastingProtocolId,
} from '../types';

export interface FastingProtocolPreset {
  id: FastingProtocolId;
  label: string;
  fastingHours: number;
  eatingHours: number;
}

export const FASTING_PROTOCOLS: FastingProtocolPreset[] = [
  { id: '12:12', label: '12:12', fastingHours: 12, eatingHours: 12 },
  { id: '14:10', label: '14:10', fastingHours: 14, eatingHours: 10 },
  { id: '16:8', label: '16:8', fastingHours: 16, eatingHours: 8 },
  { id: '18:6', label: '18:6', fastingHours: 18, eatingHours: 6 },
  { id: '20:4', label: '20:4', fastingHours: 20, eatingHours: 4 },
  { id: 'custom', label: 'Custom', fastingHours: 16, eatingHours: 8 },
];

export const DEFAULT_FASTING_CONFIG: FastingConfig = {
  protocol: '16:8',
  fastingHours: 16,
  eatingHours: 8,
};

const VALID_PROTOCOLS = new Set<FastingProtocolId>([
  '12:12',
  '14:10',
  '16:8',
  '18:6',
  '20:4',
  'custom',
]);

const MAX_FAST_AGE_MS = 14 * 24 * 3600_000;
const MAX_FUTURE_SKEW_MS = 5 * 60_000;

function clampHours(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n * 10) / 10));
}

export function getPresetForProtocol(protocol: FastingProtocolId): FastingProtocolPreset {
  return FASTING_PROTOCOLS.find((p) => p.id === protocol) ?? FASTING_PROTOCOLS[2];
}

export function sanitizeFastingConfig(raw?: Partial<FastingConfig> | null): FastingConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_FASTING_CONFIG };
  const protocol: FastingProtocolId = VALID_PROTOCOLS.has(raw.protocol as FastingProtocolId)
    ? (raw.protocol as FastingProtocolId)
    : '16:8';

  if (protocol !== 'custom') {
    const preset = getPresetForProtocol(protocol);
    return {
      protocol,
      fastingHours: preset.fastingHours,
      eatingHours: preset.eatingHours,
      ...(typeof raw.preferredStartTime === 'string' && raw.preferredStartTime
        ? { preferredStartTime: raw.preferredStartTime }
        : {}),
    };
  }

  const fastingHours = clampHours(raw.fastingHours, 16, 1, 72);
  const eatingHours = clampHours(raw.eatingHours, Math.max(1, 24 - Math.min(23, fastingHours)), 1, 23);
  return {
    protocol: 'custom',
    fastingHours,
    eatingHours,
    ...(typeof raw.preferredStartTime === 'string' && raw.preferredStartTime
      ? { preferredStartTime: raw.preferredStartTime }
      : {}),
  };
}

export function sanitizeActiveFast(raw: unknown, nowMs = Date.now()): ActiveFastSession | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.startedAt !== 'string' || !obj.startedAt.trim()) return null;
  const startMs = Date.parse(obj.startedAt);
  if (!Number.isFinite(startMs)) return null;
  if (startMs > nowMs + MAX_FUTURE_SKEW_MS) return null;
  if (nowMs - startMs > MAX_FAST_AGE_MS) return null;

  const targetMinutes = Number(obj.targetDurationMinutes);
  if (!Number.isFinite(targetMinutes) || targetMinutes < 60 || targetMinutes > 72 * 60) {
    return null;
  }

  const eatingMinutes = Number(obj.eatingWindowMinutes);
  const safeEatingMinutes =
    Number.isFinite(eatingMinutes) && eatingMinutes >= 60 && eatingMinutes <= 23 * 60
      ? Math.round(eatingMinutes)
      : Math.max(60, 24 * 60 - Math.min(23 * 60, Math.round(targetMinutes)));

  const protocol: FastingProtocolId = VALID_PROTOCOLS.has(obj.protocol as FastingProtocolId)
    ? (obj.protocol as FastingProtocolId)
    : '16:8';

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : `fast-${startMs}`,
    protocol,
    targetDurationMinutes: Math.round(targetMinutes),
    eatingWindowMinutes: safeEatingMinutes,
    startedAt: new Date(startMs).toISOString(),
    ...(typeof obj.notes === 'string' && obj.notes.trim() ? { notes: obj.notes.trim() } : {}),
  };
}

export function sanitizeFastingLogs(raw: unknown): FastingLogRecord[] {
  if (!Array.isArray(raw)) return [];
  const valid: FastingLogRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const startMs = typeof obj.startedAt === 'string' ? Date.parse(obj.startedAt) : NaN;
    const endMs = typeof obj.endedAt === 'string' ? Date.parse(obj.endedAt) : NaN;
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) continue;
    const targetDurationMinutes = Math.max(60, Math.round(Number(obj.targetDurationMinutes) || 960));
    const actualDurationMinutes = Math.max(
      0,
      Number.isFinite(Number(obj.actualDurationMinutes))
        ? Math.round(Number(obj.actualDurationMinutes))
        : Math.round((endMs - startMs) / 60_000)
    );
    const completedTarget =
      typeof obj.completedTarget === 'boolean'
        ? obj.completedTarget
        : actualDurationMinutes >= targetDurationMinutes;
    const status: 'completed' | 'ended_early' = completedTarget ? 'completed' : 'ended_early';
    const protocol: FastingProtocolId = VALID_PROTOCOLS.has(obj.protocol as FastingProtocolId)
      ? (obj.protocol as FastingProtocolId)
      : '16:8';

    valid.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : `flog-${startMs}`,
      protocol,
      targetDurationMinutes,
      startedAt: new Date(startMs).toISOString(),
      endedAt: new Date(endMs).toISOString(),
      actualDurationMinutes,
      completedTarget,
      status,
      ...(typeof obj.notes === 'string' && obj.notes.trim() ? { notes: obj.notes.trim() } : {}),
    });
  }
  return valid.sort((a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt));
}

export interface FastMetrics {
  elapsedMs: number;
  targetMs: number;
  remainingMs: number;
  overtimeMs: number;
  progressPct: number;
  isTargetReached: boolean;
  targetEndAt: string;
}

export function computeFastMetrics(
  activeFast: ActiveFastSession | null | undefined,
  nowMs = Date.now()
): FastMetrics | null {
  if (!activeFast) return null;
  const startMs = Date.parse(activeFast.startedAt);
  const safeStartMs = Number.isFinite(startMs) ? startMs : nowMs;
  const safeNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const targetMs = Math.max(60_000, Math.round(activeFast.targetDurationMinutes) * 60_000);
  const elapsedMs = Math.max(0, safeNowMs - safeStartMs);
  const remainingMs = Math.max(0, targetMs - elapsedMs);
  const overtimeMs = Math.max(0, elapsedMs - targetMs);
  const progressPct = Math.min(100, Math.round((elapsedMs / targetMs) * 100));
  return {
    elapsedMs,
    targetMs,
    remainingMs,
    overtimeMs,
    progressPct,
    isTargetReached: elapsedMs >= targetMs,
    targetEndAt: new Date(safeStartMs + targetMs).toISOString(),
  };
}

export function createActiveFastSession(
  config: FastingConfig,
  opts?: { startedAt?: string; notes?: string; nowMs?: number }
): ActiveFastSession {
  const safeConfig = sanitizeFastingConfig(config);
  const nowMs =
    typeof opts?.nowMs === 'number' && Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const parsedStart = opts?.startedAt ? Date.parse(opts.startedAt) : nowMs;
  const startMs = Number.isFinite(parsedStart) ? Math.min(parsedStart, nowMs) : nowMs;

  return {
    id: `fast-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    protocol: safeConfig.protocol,
    targetDurationMinutes: Math.round(safeConfig.fastingHours * 60),
    eatingWindowMinutes: Math.round(safeConfig.eatingHours * 60),
    startedAt: new Date(startMs).toISOString(),
    ...(opts?.notes?.trim() ? { notes: opts.notes.trim() } : {}),
  };
}

export function completeFastSession(
  session: ActiveFastSession,
  endedAtIso = new Date().toISOString(),
  notes?: string
): FastingLogRecord {
  const startMs = Date.parse(session.startedAt);
  const parsedEnd = Date.parse(endedAtIso);
  const safeStartMs = Number.isFinite(startMs) ? startMs : Date.now();
  const safeEndMs = Number.isFinite(parsedEnd) ? Math.max(safeStartMs, parsedEnd) : safeStartMs;
  const actualDurationMinutes = Math.max(0, Math.round((safeEndMs - safeStartMs) / 60_000));
  const targetDurationMinutes = Math.max(60, Math.round(session.targetDurationMinutes));
  const completedTarget = actualDurationMinutes >= targetDurationMinutes;

  return {
    id: `flog-${safeEndMs}-${Math.random().toString(36).slice(2, 7)}`,
    protocol: session.protocol,
    targetDurationMinutes,
    startedAt: new Date(safeStartMs).toISOString(),
    endedAt: new Date(safeEndMs).toISOString(),
    actualDurationMinutes,
    completedTarget,
    status: completedTarget ? 'completed' : 'ended_early',
    ...(notes?.trim()
      ? { notes: notes.trim() }
      : session.notes
        ? { notes: session.notes }
        : {}),
  };
}

export interface EatingWindowState {
  isEatingWindowOpen: boolean;
  remainingMs: number;
  eatingRemainingMs: number;
  elapsedEatingMs: number;
  eatingWindowMs: number;
  windowEndsAt: string | null;
  nextFastSuggestedAt: string | null;
}

export function computeEatingWindow(
  config: FastingConfig,
  fastingLogs: FastingLogRecord[],
  nowMs = Date.now()
): EatingWindowState {
  const safeConfig = sanitizeFastingConfig(config);
  const eatingWindowMs = Math.max(1, safeConfig.eatingHours) * 3600_000;
  const safeNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();

  const sorted = [...(fastingLogs || [])].sort(
    (a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt)
  );
  const latest = sorted[0];

  if (!latest) {
    return {
      isEatingWindowOpen: true,
      remainingMs: eatingWindowMs,
      eatingRemainingMs: eatingWindowMs,
      elapsedEatingMs: 0,
      eatingWindowMs,
      windowEndsAt: null,
      nextFastSuggestedAt: null,
    };
  }

  const lastEndMs = Date.parse(latest.endedAt);
  if (!Number.isFinite(lastEndMs)) {
    return {
      isEatingWindowOpen: true,
      remainingMs: eatingWindowMs,
      eatingRemainingMs: eatingWindowMs,
      elapsedEatingMs: 0,
      eatingWindowMs,
      windowEndsAt: null,
      nextFastSuggestedAt: null,
    };
  }

  const elapsedEatingMs = Math.max(0, safeNowMs - lastEndMs);
  const remainingMs = Math.max(0, eatingWindowMs - elapsedEatingMs);
  const windowEndsAt = new Date(lastEndMs + eatingWindowMs).toISOString();

  return {
    isEatingWindowOpen: elapsedEatingMs < eatingWindowMs,
    remainingMs,
    eatingRemainingMs: remainingMs,
    elapsedEatingMs,
    eatingWindowMs,
    windowEndsAt,
    nextFastSuggestedAt: windowEndsAt,
  };
}

export function formatFastDuration(ms: number): string {
  const safeMs = Number.isFinite(ms) && ms > 0 ? ms : 0;
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function formatMinutesCompact(minutes: number): string {
  const safe = Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : 0;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function computeFastingStats(logs: FastingLogRecord[]): {
  totalFasts: number;
  completedFasts: number;
  completionRatePct: number;
  avgDurationMinutes: number;
  longestFastMinutes: number;
} {
  if (!logs || logs.length === 0) {
    return {
      totalFasts: 0,
      completedFasts: 0,
      completionRatePct: 0,
      avgDurationMinutes: 0,
      longestFastMinutes: 0,
    };
  }
  const totalFasts = logs.length;
  const completedFasts = logs.filter((l) => l.completedTarget).length;
  const totalMinutes = logs.reduce((acc, l) => acc + Math.max(0, l.actualDurationMinutes), 0);
  const longestFastMinutes = logs.reduce((max, l) => Math.max(max, l.actualDurationMinutes), 0);
  return {
    totalFasts,
    completedFasts,
    completionRatePct: Math.round((completedFasts / totalFasts) * 100),
    avgDurationMinutes: Math.round(totalMinutes / totalFasts),
    longestFastMinutes,
  };
}
