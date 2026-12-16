import type { FitnessState } from '../context/FitnessContext';
import type { DailyAggregatedMetrics } from '../services/appleHealth/types';
import { calculateWeightTrend } from './engine';

export interface MlColumnSchema {
  name: string;
  type: 'string' | 'number' | 'boolean';
}

export interface MlTableSchema {
  name: string;
  file: string;
  rowCount: number;
  columns: MlColumnSchema[];
}

export interface MlSchemaManifest {
  version: string;
  exportedAt: string;
  tables: MlTableSchema[];
}

export type SanitizedFitnessState = Omit<FitnessState, 'profile'> & {
  profile: Omit<FitnessState['profile'], 'geminiApiKey' | 'aiApiKey'>;
};

export interface MlExportBundle {
  files: Record<string, string>;
  schema: MlSchemaManifest;
  sanitizedSnapshot: SanitizedFitnessState;
  summary: {
    tables: number;
    totalRows: number;
    dateRange: [string, string] | null;
  };
}

export interface MlExportOptions {
  dailyMetrics?: DailyAggregatedMetrics[];
  exportedAt?: string;
}

type CellValue = string | number | boolean | null | undefined;

export function escapeCsvCell(value: CellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    return String(value);
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function rowsToCsv(headers: string[], rows: CellValue[][]): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\n') + '\n';
}

export function parseRfc4180Csv(text: string): { headers: string[]; rows: string[][] } {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  const nonEmpty = rows.filter((r) => !(r.length === 1 && r[0] === ''));
  const headers = nonEmpty[0] || [];
  return { headers, rows: nonEmpty.slice(1) };
}

function isoDatePart(value?: string | null): string {
  if (!value || typeof value !== 'string') return '';
  const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function safeNum(val: unknown): number | '' {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '';
  return val;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function sanitizeStateForExport(state: FitnessState): SanitizedFitnessState {
  const cloned = JSON.parse(JSON.stringify(state || {})) as Record<string, any>;
  if (cloned.profile && typeof cloned.profile === 'object') {
    delete cloned.profile.geminiApiKey;
    delete cloned.profile.aiApiKey;
  }
  return cloned as SanitizedFitnessState;
}

function buildReadme(schema: MlSchemaManifest, summary: MlExportBundle['summary']): string {
  const tableLines = schema.tables
    .map((t) => `- \`${t.file}\` (\`${t.name}\`): ${t.rowCount} rows — ${t.columns.map((c) => c.name).join(', ')}`)
    .join('\n');

  return `# Eunoia ML-Ready Dataset

Exported: \`${schema.exportedAt}\`
Schema Version: \`${schema.version}\`
Tables: ${summary.tables} | Total Rows: ${summary.totalRows} | Date Range: ${
    summary.dateRange ? `${summary.dateRange[0]} to ${summary.dateRange[1]}` : 'N/A'
  }

## Quick Start (Python / Pandas / SQLite)

\`\`\`python
import pandas as pd
import sqlite3

# Load unified daily ML feature matrix directly from CSV
daily = pd.read_csv("data/daily_summary.csv", parse_dates=["date"])

# Or query the normalized SQLite database
conn = sqlite3.connect("data/eunoia.sqlite")
fasts = pd.read_sql_query("SELECT * FROM fasting_logs", conn)
\`\`\`

## Tables

${tableLines}

## Privacy & Redaction

Sensitive credentials such as \`profile.geminiApiKey\` are stripped from \`eunoia_snapshot.json\` and never written to any CSV or SQLite table.
`;
}

export function buildMlExportBundle(
  state: FitnessState,
  options?: MlExportOptions
): MlExportBundle {
  const exportedAt = options?.exportedAt || new Date().toISOString();
  const sanitizedSnapshot = sanitizeStateForExport(state);
  const dailyMetrics = Array.isArray(options?.dailyMetrics) ? options.dailyMetrics : [];

  const weights = Array.isArray(sanitizedSnapshot.weights) ? sanitizedSnapshot.weights : [];
  const loggedFoods = Array.isArray(sanitizedSnapshot.loggedFoods) ? sanitizedSnapshot.loggedFoods : [];
  const completedWorkouts = Array.isArray(sanitizedSnapshot.completedWorkouts)
    ? sanitizedSnapshot.completedWorkouts
    : [];
  const cardioSessions = Array.isArray(sanitizedSnapshot.cardioSessions)
    ? sanitizedSnapshot.cardioSessions
    : [];
  const fastingLogs = Array.isArray(sanitizedSnapshot.fastingLogs)
    ? sanitizedSnapshot.fastingLogs
    : [];
  const sleepRecords = Array.isArray(sanitizedSnapshot.sleepRecords)
    ? sanitizedSnapshot.sleepRecords
    : [];
  const hydrationLogs =
    sanitizedSnapshot.hydrationLogs && typeof sanitizedSnapshot.hydrationLogs === 'object'
      ? sanitizedSnapshot.hydrationLogs
      : {};
  const habits = Array.isArray(sanitizedSnapshot.habits) ? sanitizedSnapshot.habits : [];
  const reflections = Array.isArray(sanitizedSnapshot.reflections) ? sanitizedSnapshot.reflections : [];
  const goals = Array.isArray(sanitizedSnapshot.goals) ? sanitizedSnapshot.goals : [];
  const projects = Array.isArray(sanitizedSnapshot.projects) ? sanitizedSnapshot.projects : [];
  const tasks = Array.isArray(sanitizedSnapshot.tasks) ? sanitizedSnapshot.tasks : [];
  const frictionInterventions = Array.isArray(sanitizedSnapshot.frictionInterventions)
    ? sanitizedSnapshot.frictionInterventions
    : [];
  const relationships = Array.isArray(sanitizedSnapshot.relationships)
    ? sanitizedSnapshot.relationships
    : [];
  const learningItems = Array.isArray(sanitizedSnapshot.learningItems)
    ? sanitizedSnapshot.learningItems
    : [];
  const reviews = Array.isArray(sanitizedSnapshot.reviews) ? sanitizedSnapshot.reviews : [];

  const files: Record<string, string> = {};
  const tables: MlTableSchema[] = [];

  const registerTable = (
    name: string,
    columns: MlColumnSchema[],
    rows: CellValue[][]
  ) => {
    const file = `${name}.csv`;
    files[file] = rowsToCsv(
      columns.map((c) => c.name),
      rows
    );
    tables.push({ name, file, rowCount: rows.length, columns });
  };

  // 1. weights
  registerTable(
    'weights',
    [
      { name: 'date', type: 'string' },
      { name: 'weight_kg', type: 'number' },
      { name: 'waist_cm', type: 'number' },
      { name: 'body_fat_pct', type: 'number' },
      { name: 'notes', type: 'string' },
    ],
    weights.map((w) => [
      isoDatePart(w.date),
      safeNum(w.weightKg),
      safeNum(w.waistCm),
      safeNum(w.bodyFatPct),
      w.notes ?? '',
    ])
  );

  // 2. nutrition_logs
  registerTable(
    'nutrition_logs',
    [
      { name: 'id', type: 'string' },
      { name: 'date', type: 'string' },
      { name: 'logged_at', type: 'string' },
      { name: 'meal_type', type: 'string' },
      { name: 'food_id', type: 'string' },
      { name: 'name', type: 'string' },
      { name: 'serving_count', type: 'number' },
      { name: 'serving_size', type: 'number' },
      { name: 'serving_unit', type: 'string' },
      { name: 'calories', type: 'number' },
      { name: 'protein_g', type: 'number' },
      { name: 'carbs_g', type: 'number' },
      { name: 'fat_g', type: 'number' },
    ],
    loggedFoods.map((f) => [
      f.id,
      isoDatePart(f.loggedAt),
      f.loggedAt,
      f.mealType,
      f.foodId,
      f.name,
      safeNum(f.servingCount),
      safeNum(f.servingSize),
      f.servingUnit,
      safeNum(f.calories),
      safeNum(f.protein),
      safeNum(f.carbs),
      safeNum(f.fat),
    ])
  );

  // 3. workouts & 4. workout_sets
  registerTable(
    'workouts',
    [
      { name: 'id', type: 'string' },
      { name: 'date', type: 'string' },
      { name: 'start_time', type: 'string' },
      { name: 'end_time', type: 'string' },
      { name: 'name', type: 'string' },
      { name: 'duration_seconds', type: 'number' },
      { name: 'total_volume_kg', type: 'number' },
      { name: 'exercise_count', type: 'number' },
      { name: 'notes', type: 'string' },
    ],
    completedWorkouts.map((w) => [
      w.id,
      isoDatePart(w.startTime),
      w.startTime,
      w.endTime,
      w.name,
      safeNum(w.durationSeconds),
      safeNum(w.totalVolumeKg),
      Array.isArray(w.exercises) ? w.exercises.length : 0,
      w.notes ?? '',
    ])
  );

  const workoutSetRows: CellValue[][] = [];
  for (const w of completedWorkouts) {
    const wDate = isoDatePart(w.startTime);
    for (const ex of w.exercises || []) {
      for (const s of ex.sets || []) {
        workoutSetRows.push([
          w.id,
          wDate,
          ex.exerciseId,
          ex.exerciseName,
          safeNum(s.setNumber),
          safeNum(s.targetWeightKg),
          safeNum(s.targetReps),
          safeNum(s.actualWeightKg),
          safeNum(s.actualReps),
          Boolean(s.isCompleted),
          safeNum(s.rpe),
        ]);
      }
    }
  }
  registerTable(
    'workout_sets',
    [
      { name: 'workout_id', type: 'string' },
      { name: 'date', type: 'string' },
      { name: 'exercise_id', type: 'string' },
      { name: 'exercise_name', type: 'string' },
      { name: 'set_number', type: 'number' },
      { name: 'target_weight_kg', type: 'number' },
      { name: 'target_reps', type: 'number' },
      { name: 'actual_weight_kg', type: 'number' },
      { name: 'actual_reps', type: 'number' },
      { name: 'is_completed', type: 'boolean' },
      { name: 'rpe', type: 'number' },
    ],
    workoutSetRows
  );

  // 5. cardio_sessions
  registerTable(
    'cardio_sessions',
    [
      { name: 'id', type: 'string' },
      { name: 'date', type: 'string' },
      { name: 'type', type: 'string' },
      { name: 'name', type: 'string' },
      { name: 'duration_minutes', type: 'number' },
      { name: 'distance_km', type: 'number' },
      { name: 'avg_pace_min_per_km', type: 'string' },
      { name: 'calories_burned', type: 'number' },
      { name: 'avg_heart_rate_bpm', type: 'number' },
      { name: 'elevation_meters', type: 'number' },
      { name: 'notes', type: 'string' },
    ],
    cardioSessions.map((c) => [
      c.id,
      isoDatePart(c.date),
      c.type,
      c.name ?? '',
      safeNum(c.durationMinutes),
      safeNum(c.distanceKm),
      c.avgPaceMinPerKm ?? '',
      safeNum(c.caloriesBurned),
      safeNum(c.avgHeartRateBpm),
      safeNum(c.elevationMeters),
      c.notes ?? '',
    ])
  );

  // 6. fasting_logs
  registerTable(
    'fasting_logs',
    [
      { name: 'id', type: 'string' },
      { name: 'date', type: 'string' },
      { name: 'protocol', type: 'string' },
      { name: 'target_duration_minutes', type: 'number' },
      { name: 'started_at', type: 'string' },
      { name: 'ended_at', type: 'string' },
      { name: 'actual_duration_minutes', type: 'number' },
      { name: 'completed_target', type: 'boolean' },
      { name: 'status', type: 'string' },
      { name: 'notes', type: 'string' },
    ],
    fastingLogs.map((f) => [
      f.id,
      isoDatePart(f.endedAt || f.startedAt),
      f.protocol,
      safeNum(f.targetDurationMinutes),
      f.startedAt,
      f.endedAt,
      safeNum(f.actualDurationMinutes),
      Boolean(f.completedTarget),
      f.status,
      f.notes ?? '',
    ])
  );

  // 7. sleep_records
  registerTable(
    'sleep_records',
    [
      { name: 'id', type: 'string' },
      { name: 'date', type: 'string' },
      { name: 'bed_time', type: 'string' },
      { name: 'wake_time', type: 'string' },
      { name: 'duration_minutes', type: 'number' },
      { name: 'quality_rating', type: 'number' },
      { name: 'restfulness', type: 'string' },
      { name: 'notes', type: 'string' },
    ],
    sleepRecords.map((s) => [
      s.id,
      isoDatePart(s.date),
      s.bedTime ?? '',
      s.wakeTime ?? '',
      safeNum(s.durationMinutes),
      safeNum(s.qualityRating),
      s.restfulness ?? '',
      s.notes ?? '',
    ])
  );

  // 8. hydration_logs
  const hydrationEntries = Object.entries(hydrationLogs).sort(([a], [b]) => a.localeCompare(b));
  registerTable(
    'hydration_logs',
    [
      { name: 'date', type: 'string' },
      { name: 'water_ml', type: 'number' },
    ],
    hydrationEntries.map(([date, ml]) => [isoDatePart(date), safeNum(ml)])
  );

  // 9. habits & 10. habit_completions
  registerTable(
    'habits',
    [
      { name: 'id', type: 'string' },
      { name: 'title', type: 'string' },
      { name: 'purpose', type: 'string' },
      { name: 'area', type: 'string' },
      { name: 'frequency', type: 'string' },
      { name: 'archived', type: 'boolean' },
      { name: 'completed_count', type: 'number' },
      { name: 'created_at', type: 'string' },
    ],
    habits.map((h) => [
      h.id,
      h.title,
      h.purpose ?? '',
      h.area,
      h.frequency,
      Boolean(h.archived),
      Array.isArray(h.completedDates) ? h.completedDates.length : 0,
      h.createdAt,
    ])
  );

  const habitCompletionRows: CellValue[][] = [];
  for (const h of habits) {
    for (const d of h.completedDates || []) {
      const dateStr = isoDatePart(d);
      if (dateStr) habitCompletionRows.push([h.id, h.title, dateStr]);
    }
  }
  registerTable(
    'habit_completions',
    [
      { name: 'habit_id', type: 'string' },
      { name: 'habit_title', type: 'string' },
      { name: 'date', type: 'string' },
    ],
    habitCompletionRows
  );

  // 11. reflections
  registerTable(
    'reflections',
    [
      { name: 'id', type: 'string' },
      { name: 'date', type: 'string' },
      { name: 'type', type: 'string' },
      { name: 'emotional_state', type: 'string' },
      { name: 'specific_emotion', type: 'string' },
      { name: 'affective_weather', type: 'string' },
      { name: 'affective_tags', type: 'string' },
      { name: 'freeform_content', type: 'string' },
      { name: 'created_at', type: 'string' },
    ],
    reflections.map((r) => [
      r.id,
      isoDatePart(r.date),
      r.type,
      r.emotionalState ?? '',
      r.specificEmotion ?? '',
      r.affectiveWeather ?? '',
      Array.isArray(r.affectiveTags) ? r.affectiveTags.join('|') : '',
      r.freeformContent ?? '',
      r.createdAt,
    ])
  );

  // 12. goals, 13. projects, 14. tasks, 15. friction_interventions, 16. relationships, 17. learning_items, 18. weekly_reviews
  registerTable(
    'goals',
    [
      { name: 'id', type: 'string' },
      { name: 'area', type: 'string' },
      { name: 'title', type: 'string' },
      { name: 'status', type: 'string' },
      { name: 'target_date', type: 'string' },
      { name: 'metric_target', type: 'number' },
      { name: 'metric_current', type: 'number' },
      { name: 'metric_unit', type: 'string' },
      { name: 'progress_percentage', type: 'number' },
      { name: 'created_at', type: 'string' },
    ],
    goals.map((g) => [
      g.id,
      g.area,
      g.title,
      g.status,
      g.targetDate ?? '',
      safeNum(g.metricTarget),
      safeNum(g.metricCurrent),
      g.metricUnit ?? '',
      safeNum(g.progressPercentage),
      g.createdAt,
    ])
  );

  registerTable(
    'projects',
    [
      { name: 'id', type: 'string' },
      { name: 'goal_id', type: 'string' },
      { name: 'area', type: 'string' },
      { name: 'title', type: 'string' },
      { name: 'status', type: 'string' },
      { name: 'priority', type: 'string' },
      { name: 'due_date', type: 'string' },
      { name: 'progress_percentage', type: 'number' },
      { name: 'created_at', type: 'string' },
    ],
    projects.map((p) => [
      p.id,
      p.goalId ?? '',
      p.area,
      p.title,
      p.status,
      p.priority,
      p.dueDate ?? '',
      safeNum(p.progressPercentage),
      p.createdAt,
    ])
  );

  registerTable(
    'tasks',
    [
      { name: 'id', type: 'string' },
      { name: 'project_id', type: 'string' },
      { name: 'goal_id', type: 'string' },
      { name: 'area', type: 'string' },
      { name: 'title', type: 'string' },
      { name: 'is_completed', type: 'boolean' },
      { name: 'completed_at', type: 'string' },
      { name: 'due_date', type: 'string' },
      { name: 'priority', type: 'string' },
      { name: 'created_at', type: 'string' },
    ],
    tasks.map((t) => [
      t.id,
      t.projectId ?? '',
      t.goalId ?? '',
      t.area ?? '',
      t.title,
      Boolean(t.isCompleted),
      t.completedAt ?? '',
      t.dueDate ?? '',
      t.priority,
      t.createdAt,
    ])
  );

  registerTable(
    'friction_interventions',
    [
      { name: 'id', type: 'string' },
      { name: 'title', type: 'string' },
      { name: 'category', type: 'string' },
      { name: 'action_type', type: 'string' },
      { name: 'target_behavior', type: 'string' },
      { name: 'mechanism', type: 'string' },
      { name: 'status', type: 'string' },
      { name: 'start_date', type: 'string' },
      { name: 'review_date', type: 'string' },
      { name: 'perceived_effectiveness', type: 'number' },
    ],
    frictionInterventions.map((fi) => [
      fi.id,
      fi.title,
      fi.category,
      fi.actionType,
      fi.targetBehavior,
      fi.mechanism,
      fi.status,
      fi.startDate,
      fi.reviewDate,
      safeNum(fi.perceivedEffectiveness),
    ])
  );

  registerTable(
    'relationships',
    [
      { name: 'id', type: 'string' },
      { name: 'name', type: 'string' },
      { name: 'relationship_type', type: 'string' },
      { name: 'intention', type: 'string' },
      { name: 'desired_frequency_days', type: 'number' },
      { name: 'last_contact_date', type: 'string' },
    ],
    relationships.map((r) => [
      r.id,
      r.name,
      r.relationshipType,
      r.intention,
      safeNum(r.desiredFrequencyDays),
      r.lastContactDate ?? '',
    ])
  );

  registerTable(
    'learning_items',
    [
      { name: 'id', type: 'string' },
      { name: 'title', type: 'string' },
      { name: 'author_or_source', type: 'string' },
      { name: 'type', type: 'string' },
      { name: 'status', type: 'string' },
      { name: 'area', type: 'string' },
      { name: 'current_progress', type: 'number' },
      { name: 'total_progress', type: 'number' },
      { name: 'updated_at', type: 'string' },
    ],
    learningItems.map((l) => [
      l.id,
      l.title,
      l.authorOrSource ?? '',
      l.type,
      l.status,
      l.area,
      safeNum(l.currentProgress),
      safeNum(l.totalProgress),
      l.updatedAt,
    ])
  );

  registerTable(
    'weekly_reviews',
    [
      { name: 'id', type: 'string' },
      { name: 'week_end_date', type: 'string' },
      { name: 'avg_calorie_intake', type: 'number' },
      { name: 'avg_protein_intake', type: 'number' },
      { name: 'avg_weight_trend_kg', type: 'number' },
      { name: 'weight_delta_kg', type: 'number' },
      { name: 'estimated_tdee', type: 'number' },
      { name: 'confidence_score', type: 'number' },
      { name: 'proposed_calorie_target', type: 'number' },
      { name: 'current_calorie_target', type: 'number' },
      { name: 'adjustment_delta', type: 'number' },
      { name: 'status', type: 'string' },
    ],
    reviews.map((r) => [
      r.id,
      isoDatePart(r.weekEndDate),
      safeNum(r.avgCalorieIntake),
      safeNum(r.avgProteinIntake),
      safeNum(r.avgWeightTrendKg),
      safeNum(r.weightDeltaKg),
      safeNum(r.estimatedTdee),
      safeNum(r.confidenceScore),
      safeNum(r.proposedCalorieTarget),
      safeNum(r.currentCalorieTarget),
      safeNum(r.adjustmentDelta),
      r.status,
    ])
  );

  // 19. daily_biometrics
  const sortedBiometrics = [...dailyMetrics].sort((a, b) => a.date.localeCompare(b.date));
  registerTable(
    'daily_biometrics',
    [
      { name: 'date', type: 'string' },
      { name: 'steps', type: 'number' },
      { name: 'active_energy_kcal', type: 'number' },
      { name: 'resting_hr_bpm', type: 'number' },
      { name: 'hrv_sdnn_ms', type: 'number' },
    ],
    sortedBiometrics.map((m) => [
      isoDatePart(m.date),
      safeNum(m.steps),
      safeNum(m.activeEnergyKcal),
      safeNum(m.restingHeartRateBpm),
      safeNum(m.hrvSdnnMs),
    ])
  );

  // 20. daily_summary (unified ML feature matrix)
  const dateSet = new Set<string>();
  const weightTrendMap = new Map(
    calculateWeightTrend(weights).map((w) => [isoDatePart(w.date), w])
  );
  const weightMap = new Map(weights.map((w) => [isoDatePart(w.date), w]));
  const biometricsMap = new Map(sortedBiometrics.map((m) => [isoDatePart(m.date), m]));
  const sleepMap = new Map(sleepRecords.map((s) => [isoDatePart(s.date), s]));

  for (const w of weights) {
    const d = isoDatePart(w.date);
    if (d) dateSet.add(d);
  }
  for (const f of loggedFoods) {
    const d = isoDatePart(f.loggedAt);
    if (d) dateSet.add(d);
  }
  for (const w of completedWorkouts) {
    const d = isoDatePart(w.startTime);
    if (d) dateSet.add(d);
  }
  for (const c of cardioSessions) {
    const d = isoDatePart(c.date);
    if (d) dateSet.add(d);
  }
  for (const fl of fastingLogs) {
    const d = isoDatePart(fl.endedAt || fl.startedAt);
    if (d) dateSet.add(d);
  }
  for (const s of sleepRecords) {
    const d = isoDatePart(s.date);
    if (d) dateSet.add(d);
  }
  for (const [d] of hydrationEntries) {
    const iso = isoDatePart(d);
    if (iso) dateSet.add(iso);
  }
  for (const r of reflections) {
    const d = isoDatePart(r.date);
    if (d) dateSet.add(d);
  }
  for (const m of sortedBiometrics) {
    const d = isoDatePart(m.date);
    if (d) dateSet.add(d);
  }
  for (const hc of habitCompletionRows) {
    const d = String(hc[2] || '');
    if (d) dateSet.add(d);
  }

  const sortedDates = Array.from(dateSet).sort();
  const dailySummaryRows: CellValue[][] = sortedDates.map((date) => {
    const w = weightMap.get(date);
    const wt = weightTrendMap.get(date);
    const dayFoods = loggedFoods.filter((f) => isoDatePart(f.loggedAt) === date);
    const dayWorkouts = completedWorkouts.filter((wk) => isoDatePart(wk.startTime) === date);
    const dayCardio = cardioSessions.filter((c) => isoDatePart(c.date) === date);
    const dayFasts = fastingLogs.filter((fl) => isoDatePart(fl.endedAt || fl.startedAt) === date);
    const sleep = sleepMap.get(date);
    const bio = biometricsMap.get(date);
    const dayHabits = habitCompletionRows.filter((hc) => hc[2] === date).length;
    const dayReflections = reflections.filter((r) => isoDatePart(r.date) === date).length;

    const cals = dayFoods.reduce((s, f) => s + (Number.isFinite(f.calories) ? f.calories : 0), 0);
    const prot = dayFoods.reduce((s, f) => s + (Number.isFinite(f.protein) ? f.protein : 0), 0);
    const carbs = dayFoods.reduce((s, f) => s + (Number.isFinite(f.carbs) ? f.carbs : 0), 0);
    const fat = dayFoods.reduce((s, f) => s + (Number.isFinite(f.fat) ? f.fat : 0), 0);

    const workoutVol = dayWorkouts.reduce(
      (s, wk) => s + (Number.isFinite(wk.totalVolumeKg) ? wk.totalVolumeKg : 0),
      0
    );
    const workoutMin = dayWorkouts.reduce(
      (s, wk) => s + (Number.isFinite(wk.durationSeconds) ? wk.durationSeconds / 60 : 0),
      0
    );

    const cardioMin = dayCardio.reduce(
      (s, c) => s + (Number.isFinite(c.durationMinutes) ? c.durationMinutes : 0),
      0
    );
    const cardioDist = dayCardio.reduce(
      (s, c) => s + (Number.isFinite(c.distanceKm) ? c.distanceKm! : 0),
      0
    );
    const cardioCals = dayCardio.reduce(
      (s, c) => s + (Number.isFinite(c.caloriesBurned) ? c.caloriesBurned : 0),
      0
    );

    const fastMin = dayFasts.reduce(
      (s, fl) => s + (Number.isFinite(fl.actualDurationMinutes) ? fl.actualDurationMinutes : 0),
      0
    );
    const fastCompleted = dayFasts.filter((fl) => fl.completedTarget).length;

    return [
      date,
      safeNum(w?.weightKg),
      safeNum(wt?.trendWeightKg),
      safeNum(w?.waistCm),
      safeNum(w?.bodyFatPct),
      dayFoods.length > 0 ? round2(cals) : '',
      dayFoods.length > 0 ? round2(prot) : '',
      dayFoods.length > 0 ? round2(carbs) : '',
      dayFoods.length > 0 ? round2(fat) : '',
      safeNum(hydrationLogs[date]),
      dayWorkouts.length,
      round2(workoutVol),
      round2(workoutMin),
      dayCardio.length,
      round2(cardioMin),
      round2(cardioDist),
      round2(cardioCals),
      dayFasts.length,
      fastCompleted,
      round2(fastMin),
      safeNum(sleep?.durationMinutes),
      safeNum(sleep?.qualityRating),
      dayHabits,
      dayReflections,
      safeNum(bio?.steps),
      safeNum(bio?.activeEnergyKcal),
      safeNum(bio?.restingHeartRateBpm),
      safeNum(bio?.hrvSdnnMs),
    ];
  });

  registerTable(
    'daily_summary',
    [
      { name: 'date', type: 'string' },
      { name: 'weight_kg', type: 'number' },
      { name: 'trend_weight_kg', type: 'number' },
      { name: 'waist_cm', type: 'number' },
      { name: 'body_fat_pct', type: 'number' },
      { name: 'calories_kcal', type: 'number' },
      { name: 'protein_g', type: 'number' },
      { name: 'carbs_g', type: 'number' },
      { name: 'fat_g', type: 'number' },
      { name: 'water_ml', type: 'number' },
      { name: 'workout_count', type: 'number' },
      { name: 'workout_volume_kg', type: 'number' },
      { name: 'workout_duration_min', type: 'number' },
      { name: 'cardio_count', type: 'number' },
      { name: 'cardio_duration_min', type: 'number' },
      { name: 'cardio_distance_km', type: 'number' },
      { name: 'cardio_calories_kcal', type: 'number' },
      { name: 'fasting_count', type: 'number' },
      { name: 'fasting_completed_count', type: 'number' },
      { name: 'fasted_minutes', type: 'number' },
      { name: 'sleep_duration_min', type: 'number' },
      { name: 'sleep_quality', type: 'number' },
      { name: 'habits_completed_count', type: 'number' },
      { name: 'reflections_count', type: 'number' },
      { name: 'steps', type: 'number' },
      { name: 'active_energy_kcal', type: 'number' },
      { name: 'resting_hr_bpm', type: 'number' },
      { name: 'hrv_sdnn_ms', type: 'number' },
    ],
    dailySummaryRows
  );

  const totalRows = tables.reduce((acc, t) => acc + t.rowCount, 0);
  const dateRange: [string, string] | null =
    sortedDates.length > 0 ? [sortedDates[0], sortedDates[sortedDates.length - 1]] : null;

  const schema: MlSchemaManifest = {
    version: '1.0.0',
    exportedAt,
    tables,
  };

  const summary = {
    tables: tables.length,
    totalRows,
    dateRange,
  };

  files['schema.json'] = JSON.stringify(schema, null, 2) + '\n';
  files['eunoia_snapshot.json'] = JSON.stringify(sanitizedSnapshot, null, 2) + '\n';
  files['README.md'] = buildReadme(schema, summary);

  return {
    files,
    schema,
    sanitizedSnapshot,
    summary,
  };
}

export function validateMlExportBundle(bundle: MlExportBundle): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!bundle || !bundle.files || !bundle.schema) {
    return { valid: false, errors: ['Bundle is missing files or schema'] };
  }

  if ((bundle.sanitizedSnapshot as any)?.profile?.geminiApiKey !== undefined) {
    errors.push('sanitizedSnapshot leaked profile.geminiApiKey');
  }
  if ((bundle.sanitizedSnapshot as any)?.profile?.aiApiKey !== undefined) {
    errors.push('sanitizedSnapshot leaked profile.aiApiKey');
  }

  // Secret leak check across all files
  for (const [filename, content] of Object.entries(bundle.files)) {
    if (typeof content !== 'string') {
      errors.push(`File ${filename} is not a string`);
      continue;
    }
    if (filename === 'eunoia_snapshot.json') {
      try {
        const snap = JSON.parse(content);
        if (snap?.profile?.geminiApiKey !== undefined) {
          errors.push('eunoia_snapshot.json leaked profile.geminiApiKey');
        }
      } catch {
        errors.push('eunoia_snapshot.json is not valid JSON');
      }
    }
    if (/AIzaSy[A-Za-z0-9_-]{10,}/.test(content)) {
      errors.push(`Potential API key leaked in ${filename}`);
    }
  }

  // Validate schema.json consistency
  if (!bundle.files['schema.json']) {
    errors.push('Missing schema.json');
  } else {
    try {
      const parsedSchema = JSON.parse(bundle.files['schema.json']) as MlSchemaManifest;
      if (!Array.isArray(parsedSchema.tables) || parsedSchema.tables.length === 0) {
        errors.push('schema.json has no tables');
      }
    } catch {
      errors.push('schema.json is not valid JSON');
    }
  }

  for (const table of bundle.schema.tables || []) {
    const csv = bundle.files[table.file];
    if (typeof csv !== 'string') {
      errors.push(`Missing CSV file ${table.file}`);
      continue;
    }
    const parsed = parseRfc4180Csv(csv);
    const expectedCols = table.columns.map((c) => c.name);
    if (parsed.headers.join(',') !== expectedCols.join(',')) {
      errors.push(`Header mismatch in ${table.file}`);
    }
    if (parsed.rows.length !== table.rowCount) {
      errors.push(
        `Row count mismatch in ${table.file}: expected ${table.rowCount}, got ${parsed.rows.length}`
      );
    }
    for (let rIdx = 0; rIdx < parsed.rows.length; rIdx++) {
      const row = parsed.rows[rIdx];
      if (row.length !== expectedCols.length) {
        errors.push(`Column count mismatch in ${table.file} row ${rIdx + 1}`);
        break;
      }
      for (let cIdx = 0; cIdx < row.length; cIdx++) {
        const colType = table.columns[cIdx]?.type;
        const val = row[cIdx];
        if (
          colType === 'number' &&
          val !== '' &&
          (val === 'NaN' || val === 'Infinity' || val === '-Infinity' || val === 'undefined' || !Number.isFinite(Number(val)))
        ) {
          errors.push(`Invalid numeric value "${val}" in ${table.file} row ${rIdx + 1} col ${expectedCols[cIdx]}`);
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
