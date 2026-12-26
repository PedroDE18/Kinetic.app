import {
  CardioSession,
  CompletedWorkout,
  EunoiaHabit,
  ExerciseDefinition,
  LoggedFood,
  ReflectionEntry,
  WeightRecord,
} from '../types';
import {
  calculate1RM,
  calculateEffectiveLoadKg,
  calculateWeightTrend,
  getLocalDateString,
  isSubstantiveCardio,
  resolveCurrentBodyWeightKg,
} from './engine';
import { resolveMoodCoordinates } from './moodTaxonomy';

export type ProgressTimeRange = '1W' | '1M' | '3M' | '6M' | '1Y' | 'All';

export const PROGRESS_TIME_RANGES: ProgressTimeRange[] = ['1W', '1M', '3M', '6M', '1Y', 'All'];

const RANGE_DAYS: Record<Exclude<ProgressTimeRange, 'All'>, number> = {
  '1W': 7,
  '1M': 30,
  '3M': 90,
  '6M': 180,
  '1Y': 365,
};

/**
 * Compute inclusive YYYY-MM-DD lower cutoff for a Progress time range,
 * or null when range === 'All'.
 */
export function getRangeCutoffDate(range: ProgressTimeRange, todayStr = getLocalDateString()): string | null {
  if (range === 'All') return null;
  const d = new Date(`${todayStr}T12:00:00`);
  d.setDate(d.getDate() - RANGE_DAYS[range] + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function filterByDateRange<T>(
  items: T[],
  getDate: (item: T) => string | undefined,
  range: ProgressTimeRange,
  todayStr = getLocalDateString()
): T[] {
  const cutoff = getRangeCutoffDate(range, todayStr);
  if (!cutoff) return items;
  return items.filter((item) => {
    const raw = getDate(item);
    if (!raw) return false;
    return raw.slice(0, 10) >= cutoff;
  });
}

function getIsoWeekKey(dateStr: string): string {
  const d = new Date(`${dateStr.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr.slice(0, 10);
  // Monday start of week
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}

function getWeekSortKey(dateStr: string): string {
  const d = new Date(`${dateStr.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr.slice(0, 10);
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface DailyMacroPoint {
  date: string;
  label: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

/**
 * Aggregate logged foods into daily calorie + macro totals within range.
 */
export function computeDailyNutritionSeries(
  loggedFoods: LoggedFood[],
  range: ProgressTimeRange,
  todayStr = getLocalDateString()
): DailyMacroPoint[] {
  const byDay = new Map<string, DailyMacroPoint>();
  const filtered = filterByDateRange(loggedFoods, (f) => f.loggedAt, range, todayStr);

  for (const f of filtered) {
    const date = (f.loggedAt || '').slice(0, 10);
    if (!date) continue;
    const prev = byDay.get(date) || {
      date,
      label: date.slice(5),
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
    };
    const cals = Number.isFinite(f.calories) ? f.calories : 0;
    const p = Number.isFinite(f.protein) ? f.protein : 0;
    const c = Number.isFinite(f.carbs) ? f.carbs : 0;
    const fat = Number.isFinite(f.fat) ? f.fat : 0;
    prev.calories += cals;
    prev.protein += p;
    prev.carbs += c;
    prev.fat += fat;
    byDay.set(date, prev);
  }

  return Array.from(byDay.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      ...d,
      calories: Math.round(d.calories),
      protein: Number(d.protein.toFixed(1)),
      carbs: Number(d.carbs.toFixed(1)),
      fat: Number(d.fat.toFixed(1)),
    }));
}

export interface WeeklyWeightRatePoint {
  weekKey: string;
  label: string;
  rateKgPerWeek: number;
}

/**
 * Derive weekly weight change rate (kg/week) from EWMA trend weights.
 */
export function computeWeeklyWeightRateSeries(
  weights: WeightRecord[],
  range: ProgressTimeRange,
  todayStr = getLocalDateString()
): WeeklyWeightRatePoint[] {
  const trend = calculateWeightTrend(weights);
  if (trend.length < 2) return [];

  const byWeek = new Map<string, { label: string; first: number; last: number; firstDate: string; lastDate: string }>();
  const filtered = filterByDateRange(trend, (w) => w.date, range, todayStr);

  for (const pt of filtered) {
    const wk = getWeekSortKey(pt.date);
    const label = getIsoWeekKey(pt.date);
    const prev = byWeek.get(wk);
    if (!prev) {
      byWeek.set(wk, { label, first: pt.trendWeightKg, last: pt.trendWeightKg, firstDate: pt.date, lastDate: pt.date });
    } else {
      prev.last = pt.trendWeightKg;
      prev.lastDate = pt.date;
    }
  }

  const weeks = Array.from(byWeek.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  const out: WeeklyWeightRatePoint[] = [];

  for (let i = 1; i < weeks.length; i++) {
    const [wk, cur] = weeks[i];
    const prev = weeks[i - 1][1];
    const delta = Number((cur.last - prev.last).toFixed(2));
    if (Number.isFinite(delta)) {
      out.push({ weekKey: wk, label: cur.label, rateKgPerWeek: delta });
    }
  }
  return out;
}

export interface ExerciseE1rmPoint {
  date: string;
  xLabel: string;
  e1rmKg: number;
  weightKg: number;
  reps: number;
}

/**
 * Compute per-session best e1RM history for a single exercise (excluding <= 0 sets).
 */
export function computeExerciseE1rmSeries(
  completedWorkouts: CompletedWorkout[],
  exerciseId: string,
  exercises: ExerciseDefinition[],
  weights: WeightRecord[],
  profileWeightKg: number | undefined,
  range: ProgressTimeRange,
  todayStr = getLocalDateString()
): ExerciseE1rmPoint[] {
  const def = exercises.find((e) => e.id === exerciseId);
  const bwKg = resolveCurrentBodyWeightKg(weights, profileWeightKg);
  const filtered = filterByDateRange(completedWorkouts, (w) => w.startTime, range, todayStr);

  return [...filtered]
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map((w) => {
      const ex = w.exercises.find((e) => e.exerciseId === exerciseId);
      if (!ex) return null;
      const isAssisted = Boolean(
        ex.isBodyweightAssisted || def?.isBodyweightAssisted || def?.assistanceMode === 'bodyweight_minus_load'
      );
      let bestE1rm = 0;
      let bestWeight = 0;
      let bestReps = 0;
      for (const s of ex.sets) {
        if (!s.isCompleted || s.setType === 'warmup' || s.actualReps <= 0) continue;
        const effectiveW = isAssisted ? calculateEffectiveLoadKg(bwKg, s.actualWeightKg) : s.actualWeightKg;
        if (effectiveW <= 0) continue;
        const est = calculate1RM(effectiveW, s.actualReps);
        if (est > bestE1rm) {
          bestE1rm = est;
          bestWeight = effectiveW;
          bestReps = s.actualReps;
        }
      }
      if (bestE1rm <= 0) return null;
      return {
        date: w.startTime.slice(0, 10),
        xLabel: w.startTime.slice(5, 10),
        e1rmKg: Number(bestE1rm.toFixed(1)),
        weightKg: bestWeight,
        reps: bestReps,
      };
    })
    .filter((pt): pt is ExerciseE1rmPoint => pt !== null);
}

export interface MuscleVolumePoint {
  muscleGroup: string;
  sets: number;
  volumeKg: number;
}

/**
 * Total effective working sets & volume per muscle group inside the selected time range.
 */
export function computeMuscleGroupVolume(
  completedWorkouts: CompletedWorkout[],
  exercises: ExerciseDefinition[],
  weights: WeightRecord[],
  profileWeightKg: number | undefined,
  range: ProgressTimeRange,
  todayStr = getLocalDateString()
): MuscleVolumePoint[] {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const bwKg = resolveCurrentBodyWeightKg(weights, profileWeightKg);
  const filtered = filterByDateRange(completedWorkouts, (w) => w.startTime, range, todayStr);
  const acc = new Map<string, MuscleVolumePoint>();

  for (const w of filtered) {
    for (const ex of w.exercises) {
      const def = byId.get(ex.exerciseId);
      const group = def?.muscleGroup || 'Other';
      const isAssisted = Boolean(
        ex.isBodyweightAssisted || def?.isBodyweightAssisted || def?.assistanceMode === 'bodyweight_minus_load'
      );
      const entry = acc.get(group) || { muscleGroup: group, sets: 0, volumeKg: 0 };
      for (const s of ex.sets) {
        if (!s.isCompleted || s.setType === 'warmup' || s.actualReps <= 0) continue;
        const effectiveW = isAssisted ? calculateEffectiveLoadKg(bwKg, s.actualWeightKg) : s.actualWeightKg;
        entry.sets += 1;
        entry.volumeKg += Math.max(0, effectiveW) * s.actualReps;
      }
      if (entry.sets > 0) acc.set(group, entry);
    }
  }

  return Array.from(acc.values())
    .map((m) => ({ ...m, volumeKg: Math.round(m.volumeKg) }))
    .sort((a, b) => b.sets - a.sets);
}

export interface ExercisePrSummary {
  exerciseId: string;
  name: string;
  muscleGroup: string;
  e1rmKg: number;
  weightKg: number;
  reps: number;
  date: string;
}

export function computeRecentPrs(
  completedWorkouts: CompletedWorkout[],
  exercises: ExerciseDefinition[],
  weights: WeightRecord[],
  profileWeightKg: number | undefined,
  limit = 6
): ExercisePrSummary[] {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const bwKg = resolveCurrentBodyWeightKg(weights, profileWeightKg);
  const bestByEx = new Map<string, ExercisePrSummary>();

  for (const w of completedWorkouts) {
    for (const ex of w.exercises) {
      const def = byId.get(ex.exerciseId);
      const isAssisted = Boolean(
        ex.isBodyweightAssisted || def?.isBodyweightAssisted || def?.assistanceMode === 'bodyweight_minus_load'
      );
      for (const s of ex.sets) {
        if (!s.isCompleted || s.setType === 'warmup' || s.actualReps <= 0) continue;
        const effectiveW = isAssisted ? calculateEffectiveLoadKg(bwKg, s.actualWeightKg) : s.actualWeightKg;
        if (effectiveW <= 0) continue;
        const est = calculate1RM(effectiveW, s.actualReps);
        const cur = bestByEx.get(ex.exerciseId);
        if (!cur || est > cur.e1rmKg) {
          bestByEx.set(ex.exerciseId, {
            exerciseId: ex.exerciseId,
            name: def?.name || ex.exerciseName || 'Exercise',
            muscleGroup: def?.muscleGroup || 'Other',
            e1rmKg: Number(est.toFixed(1)),
            weightKg: effectiveW,
            reps: s.actualReps,
            date: w.startTime.slice(0, 10),
          });
        }
      }
    }
  }

  return Array.from(bestByEx.values())
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
}

export interface WeeklyCardioPoint {
  weekKey: string;
  label: string;
  distanceKm: number;
  minutes: number;
  sessions: number;
}

export function computeWeeklyCardioVolume(
  sessions: CardioSession[],
  range: ProgressTimeRange,
  todayStr = getLocalDateString(),
  hideZeroImports = true
): WeeklyCardioPoint[] {
  const base = sessions.filter((s) => !s.linkedSessionId && (!hideZeroImports || isSubstantiveCardio(s)));
  const filtered = filterByDateRange(base, (s) => s.date, range, todayStr);
  const byWeek = new Map<string, WeeklyCardioPoint>();

  for (const s of filtered) {
    const wk = getWeekSortKey(s.date);
    const label = getIsoWeekKey(s.date);
    const prev = byWeek.get(wk) || { weekKey: wk, label, distanceKm: 0, minutes: 0, sessions: 0 };
    prev.distanceKm += Number.isFinite(s.distanceKm) ? s.distanceKm || 0 : 0;
    prev.minutes += Number.isFinite(s.durationMinutes) ? s.durationMinutes || 0 : 0;
    prev.sessions += 1;
    byWeek.set(wk, prev);
  }

  return Array.from(byWeek.values())
    .sort((a, b) => a.weekKey.localeCompare(b.weekKey))
    .map((w) => ({
      ...w,
      distanceKm: Number(w.distanceKm.toFixed(2)),
      minutes: Math.round(w.minutes),
    }));
}

export interface WeeklyWeighInPoint {
  weekKey: string;
  label: string;
  daysLogged: number;
}

/**
 * Counts unique weigh-in days per ISO week (0..7) so consistency reflects weekly habit cadence
 * rather than punishing normal once-per-day scale logs on a daily heatmap.
 */
export function computeWeeklyWeighInCounts(
  weights: WeightRecord[],
  range: ProgressTimeRange,
  todayStr = getLocalDateString()
): WeeklyWeighInPoint[] {
  const filtered = filterByDateRange(weights, (w) => w.date, range, todayStr);
  const daysByWeek = new Map<string, { label: string; days: Set<string> }>();

  for (const w of filtered) {
    if (!w.date || !Number.isFinite(w.weightKg) || w.weightKg <= 0) continue;
    const day = w.date.slice(0, 10);
    const wk = getWeekSortKey(day);
    const label = getIsoWeekKey(day);
    const cur = daysByWeek.get(wk) || { label, days: new Set<string>() };
    cur.days.add(day);
    daysByWeek.set(wk, cur);
  }

  return Array.from(daysByWeek.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([weekKey, entry]) => ({
      weekKey,
      label: entry.label,
      daysLogged: Math.min(7, entry.days.size),
    }));
}

export function buildDateCountHeatmap(dates: string[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const raw of dates) {
    if (!raw) continue;
    const key = raw.slice(0, 10);
    map.set(key, (map.get(key) || 0) + 1);
  }
  return map;
}

export function buildHabitHeatmap(habits: EunoiaHabit[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const h of habits) {
    if (h.archived) continue;
    for (const d of h.completedDates || []) {
      const key = d.slice(0, 10);
      map.set(key, (map.get(key) || 0) + 1);
    }
  }
  return map;
}

export interface MoodSeriesPoint {
  date: string;
  xLabel: string;
  score: number; // Pleasantness 1..5
  energy: number; // Energy 1..5
  quadrant: string;
  label: string;
}

export function computeMoodSeries(
  reflections: ReflectionEntry[],
  range: ProgressTimeRange,
  todayStr = getLocalDateString()
): MoodSeriesPoint[] {
  const filtered = filterByDateRange(reflections, (r) => r.date, range, todayStr);
  return filtered
    .filter((r) => r.emotionalState || r.affectiveWeather || r.specificEmotion)
    .map((r) => {
      const coords = resolveMoodCoordinates(r.affectiveWeather, r.specificEmotion, r.emotionalState);
      return {
        date: r.date.slice(0, 10),
        xLabel: r.date.slice(5, 10),
        score: Number(coords.pleasantness.toFixed(1)),
        energy: Number(coords.energy.toFixed(1)),
        quadrant: coords.quadrant,
        label: r.specificEmotion || r.affectiveWeather || r.emotionalState || 'Clear',
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}
