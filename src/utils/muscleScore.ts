import { CompletedWorkout, ExerciseDefinition, WeightRecord } from '../types';
import {
  calculate1RM,
  calculateEffectiveLoadKg,
  isSubstantiveWorkout,
  resolveCurrentBodyWeightKg,
} from './engine';
import { filterByDateRange, ProgressTimeRange } from './progressAnalytics';

type BroadMuscleGroup = ExerciseDefinition['muscleGroup'];

export const ANATOMICAL_MUSCLES = [
  'Upper Pec',
  'Mid/Lower Pec',
  'Anterior Delts',
  'Lateral Delts',
  'Posterior Delts',
  'Triceps',
  'Anconeus',
  'Biceps',
  'Brachialis',
  'Brachioradialis',
  'Latissimus Dorsi',
  'Rhomboids',
  'Trapezius',
  'Erector Spinae',
  'Rectus Abdominis',
  'Obliques',
  'Gluteus Maximus',
  'Gluteus Medius',
  'Gluteus Minimus',
  'TFL',
  'Quadriceps',
  'Hamstrings',
  'Adductors',
  'Gracilis',
  'Pectineus',
  'Gastrocnemius',
  'Soleus',
] as const;

export type AnatomicalMuscle = (typeof ANATOMICAL_MUSCLES)[number];
export type MuscleRecruitmentWeights = Partial<Record<AnatomicalMuscle, number>>;

interface ExerciseRecruitmentRule {
  patterns: RegExp[];
  weights: MuscleRecruitmentWeights;
}

/**
 * Exact 24+ anatomical muscle recruitment matrix calibrated to the user's legacy PPL sheet
 * plus standard barbell/dumbbell compound & isolation lifts.
 * Weights per exercise sum to 1.0 so Output Score is energy/volume-conserving.
 */
const EXERCISE_RECRUITMENT_RULES: ExerciseRecruitmentRule[] = [
  // User's exact PPL machine mappings
  {
    patterns: [/incline.*(chest|bench|press)/i, /supino.*inclinado/i],
    weights: { 'Upper Pec': 0.6, 'Anterior Delts': 0.25, Triceps: 0.15 },
  },
  {
    patterns: [/(shoulder|overhead|military|arnold).*press/i, /desenvolvimento/i],
    weights: { 'Anterior Delts': 0.35, 'Lateral Delts': 0.35, Triceps: 0.2, Trapezius: 0.1 },
  },
  {
    patterns: [/tricep.*(ext|pushdown|pressdown|kickback|skull|french)/i, /tr[ií]ceps/i, /skull\s*crusher/i],
    weights: { Triceps: 0.9, Anconeus: 0.1 },
  },
  {
    patterns: [/ab\s*crunch/i, /crunch/i, /abdominal/i, /sit[\s-]?up/i, /leg\s*raise/i, /plank/i],
    weights: { 'Rectus Abdominis': 0.8, Obliques: 0.2 },
  },
  {
    patterns: [/(machine|cable|pec|chest|dumbbell).*fly/i, /pec\s*deck/i, /crucifixo/i],
    weights: { 'Upper Pec': 0.7, 'Anterior Delts': 0.2, Biceps: 0.1 },
  },
  {
    patterns: [/lat\s*pulldown/i, /puxada/i, /pull[\s-]?up/i, /chin[\s-]?up/i],
    weights: { 'Latissimus Dorsi': 0.6, Biceps: 0.2, Trapezius: 0.1, Rhomboids: 0.1 },
  },
  {
    patterns: [/(seated|cable|barbell|dumbbell|t-bar|chest[\s-]supported|machine).*row/i, /remada/i],
    weights: { 'Latissimus Dorsi': 0.4, Rhomboids: 0.3, Trapezius: 0.2, Biceps: 0.1 },
  },
  {
    patterns: [/preacher.*curl/i, /bicep.*curl/i, /barbell.*curl/i, /dumbbell.*curl/i, /rosca/i],
    weights: { Biceps: 0.8, Brachialis: 0.15, Brachioradialis: 0.05 },
  },
  {
    patterns: [/hammer.*curl/i, /rosca\s*martelo/i],
    weights: { Brachialis: 0.45, Biceps: 0.35, Brachioradialis: 0.2 },
  },
  {
    patterns: [/reverse.*(fly|pec)/i, /rear\s*delt/i, /face\s*pull/i, /crucifixo\s*inverso/i],
    weights: { 'Posterior Delts': 0.5, Rhomboids: 0.3, Trapezius: 0.2 },
  },
  {
    patterns: [/back\s*extension/i, /hyperextension/i, /extens[aã]o\s*lombar/i, /good\s*morning/i],
    weights: { 'Erector Spinae': 0.7, 'Gluteus Maximus': 0.2, Hamstrings: 0.1 },
  },
  {
    patterns: [/abduction/i, /abdutora/i, /hip\s*abduct/i],
    weights: { 'Gluteus Medius': 0.6, 'Gluteus Minimus': 0.2, TFL: 0.2 },
  },
  {
    patterns: [/adduction/i, /adutora/i, /hip\s*adduct/i],
    weights: { Adductors: 0.7, Gracilis: 0.15, Pectineus: 0.15 },
  },
  {
    patterns: [/kickback/i, /glute.*(kick|bridge|thrust)/i, /hip\s*thrust/i, /eleva[cç][aã]o\s*p[eé]lvica/i],
    weights: { 'Gluteus Maximus': 0.7, Hamstrings: 0.2, 'Erector Spinae': 0.1 },
  },
  {
    patterns: [/leg\s*press/i, /hack\s*squat/i, /squat/i, /agachamento/i, /lunge/i, /bulgarian/i],
    weights: { Quadriceps: 0.5, 'Gluteus Maximus': 0.3, Hamstrings: 0.2 },
  },
  {
    patterns: [/calf/i, /panturrilha/i],
    weights: { Gastrocnemius: 0.6, Soleus: 0.4 },
  },
  {
    patterns: [/leg\s*curl/i, /hamstring.*curl/i, /flexora/i],
    weights: { Hamstrings: 0.8, Gastrocnemius: 0.2 },
  },
  {
    patterns: [/leg\s*extension/i, /extensora/i],
    weights: { Quadriceps: 1.0 },
  },
  // Additional standard compounds
  {
    patterns: [/bench\s*press/i, /chest\s*press/i, /push[\s-]?up/i, /dip/i, /supino/i],
    weights: { 'Mid/Lower Pec': 0.5, 'Upper Pec': 0.15, 'Anterior Delts': 0.2, Triceps: 0.15 },
  },
  {
    patterns: [/lateral\s*raise/i, /eleva[cç][aã]o\s*lateral/i],
    weights: { 'Lateral Delts': 0.85, Trapezius: 0.15 },
  },
  {
    patterns: [/deadlift/i, /rdl/i, /romanian/i, /stiff/i, /levantamento\s*terra/i],
    weights: { Hamstrings: 0.35, 'Gluteus Maximus': 0.3, 'Erector Spinae': 0.25, Trapezius: 0.1 },
  },
  {
    patterns: [/shrug/i, /encolhimento/i],
    weights: { Trapezius: 0.85, Rhomboids: 0.15 },
  },
];

const FALLBACK_BY_GROUP: Record<BroadMuscleGroup, MuscleRecruitmentWeights> = {
  Chest: { 'Mid/Lower Pec': 0.55, 'Upper Pec': 0.2, 'Anterior Delts': 0.15, Triceps: 0.1 },
  Back: { 'Latissimus Dorsi': 0.45, Rhomboids: 0.2, Trapezius: 0.2, Biceps: 0.15 },
  Shoulders: { 'Anterior Delts': 0.35, 'Lateral Delts': 0.4, 'Posterior Delts': 0.15, Trapezius: 0.1 },
  Arms: { Biceps: 0.45, Triceps: 0.45, Brachialis: 0.1 },
  Legs: { Quadriceps: 0.45, 'Gluteus Maximus': 0.25, Hamstrings: 0.2, Gastrocnemius: 0.1 },
  Core: { 'Rectus Abdominis': 0.75, Obliques: 0.25 },
};

/**
 * Resolves the anatomical muscle recruitment map for an exercise by name,
 * falling back cleanly to its broad muscleGroup when unmapped.
 */
export function resolveMuscleRecruitment(
  exerciseName: string,
  fallbackGroup?: BroadMuscleGroup
): MuscleRecruitmentWeights {
  const clean = (exerciseName || '').trim();
  for (const rule of EXERCISE_RECRUITMENT_RULES) {
    if (rule.patterns.some((p) => p.test(clean))) {
      return rule.weights;
    }
  }
  if (fallbackGroup && FALLBACK_BY_GROUP[fallbackGroup]) {
    return FALLBACK_BY_GROUP[fallbackGroup];
  }
  return {};
}

export interface MuscleOutputSummary {
  muscle: AnatomicalMuscle;
  totalOutput: number;
  sessionCount: number;
  avgOutputPerSession: number;
  latestSessionOutput: number;
  weightedSets: number;
}

export interface MuscleOutputTrendPoint {
  date: string;
  xLabel: string;
  outputScore: number;
}

/**
 * Computes per-muscle Output Score using the relative-intensity weighted formula:
 *   e1RM = max(effectiveWeight * (1 + reps/30)) across historical sessions (running peak)
 *   RI   = clamp(avgEffectiveWeight / peakE1rm, 0.25, 1.0)
 *   ExerciseOutput = WorkingVolume * RI
 *   MuscleOutput   = Σ(ExerciseOutput * recruitmentWeight)
 *
 * Skips linked wearable duplicates and 0-volume empty imports.
 */
export function computeMuscleOutputAnalysis(
  workouts: CompletedWorkout[],
  exercises: ExerciseDefinition[],
  weights: WeightRecord[],
  fallbackBodyWeightKg: number | undefined,
  range: ProgressTimeRange
): {
  ranked: MuscleOutputSummary[];
  trendsByMuscle: Partial<Record<AnatomicalMuscle, MuscleOutputTrendPoint[]>>;
} {
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const bwKg = resolveCurrentBodyWeightKg(weights, fallbackBodyWeightKg);

  // Use all substantive, non-duplicate workouts sorted chronologically to establish accurate peak e1RM
  const chronological = [...workouts]
    .filter((w) => !w.linkedSessionId && isSubstantiveWorkout(w))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  // Running historical peak e1RM per exerciseId
  const peakE1rmByExercise = new Map<string, number>();

  interface SessionMuscleScore {
    date: string;
    scores: Partial<Record<AnatomicalMuscle, { output: number; weightedSets: number }>>;
  }

  const allSessionScores: SessionMuscleScore[] = [];

  for (const workout of chronological) {
    const date = (workout.startTime || '').slice(0, 10);
    if (!date) continue;
    const sessionMap: Partial<Record<AnatomicalMuscle, { output: number; weightedSets: number }>> = {};

    for (const ex of workout.exercises) {
      const def = exMap.get(ex.exerciseId);
      const exName = def?.name || ex.exerciseName || '';
      const weightsMap = resolveMuscleRecruitment(exName, def?.muscleGroup);
      const muscles = Object.entries(weightsMap) as Array<[AnatomicalMuscle, number]>;
      if (muscles.length === 0) continue;

      const workingSets = ex.sets.filter(
        (s) => s.isCompleted && s.setType !== 'warmup' && s.actualReps > 0
      );
      if (workingSets.length === 0) continue;

      const isAssisted = Boolean(
        ex.isBodyweightAssisted || def?.isBodyweightAssisted || def?.assistanceMode === 'bodyweight_minus_load'
      );

      let totalVolume = 0;
      let totalEffectiveWeight = 0;
      let sessionBestE1rm = 0;

      for (const set of workingSets) {
        const effKg = isAssisted
          ? calculateEffectiveLoadKg(bwKg, set.actualWeightKg)
          : set.actualWeightKg;
        if (effKg <= 0) continue;
        totalVolume += effKg * set.actualReps;
        totalEffectiveWeight += effKg;
        const set1rm = calculate1RM(effKg, set.actualReps);
        if (set1rm > sessionBestE1rm) sessionBestE1rm = set1rm;
      }

      if (totalVolume <= 0) continue;

      const prevPeak = peakE1rmByExercise.get(ex.exerciseId) || 0;
      const peakE1rm = Math.max(prevPeak, sessionBestE1rm);
      if (peakE1rm > 0) peakE1rmByExercise.set(ex.exerciseId, peakE1rm);

      const avgWeight = totalEffectiveWeight / workingSets.length;
      const rawRi = peakE1rm > 0 ? avgWeight / peakE1rm : 0.75;
      const ri = Math.max(0.25, Math.min(1, rawRi));
      const exerciseOutput = totalVolume * ri;

      for (const [muscle, w] of muscles) {
        if (!w || w <= 0) continue;
        const cur = sessionMap[muscle] || { output: 0, weightedSets: 0 };
        cur.output += exerciseOutput * w;
        cur.weightedSets += workingSets.length * w;
        sessionMap[muscle] = cur;
      }
    }

    if (Object.keys(sessionMap).length > 0) {
      allSessionScores.push({ date, scores: sessionMap });
    }
  }

  const inRange = filterByDateRange(allSessionScores, (s) => s.date, range);

  // Aggregate by date for trends (if 2 sessions happen on same day, sum them)
  const byMuscleDate = new Map<AnatomicalMuscle, Map<string, number>>();
  const summaryMap = new Map<
    AnatomicalMuscle,
    { totalOutput: number; sessionCount: number; latestOutput: number; weightedSets: number }
  >();

  for (const sess of inRange) {
    for (const [muscleKey, vals] of Object.entries(sess.scores)) {
      if (!vals || vals.output <= 0) continue;
      const muscle = muscleKey as AnatomicalMuscle;

      const prev = summaryMap.get(muscle) || {
        totalOutput: 0,
        sessionCount: 0,
        latestOutput: 0,
        weightedSets: 0,
      };
      prev.totalOutput += vals.output;
      prev.sessionCount += 1;
      prev.latestOutput = vals.output;
      prev.weightedSets += vals.weightedSets;
      summaryMap.set(muscle, prev);

      let dateMap = byMuscleDate.get(muscle);
      if (!dateMap) {
        dateMap = new Map<string, number>();
        byMuscleDate.set(muscle, dateMap);
      }
      dateMap.set(sess.date, (dateMap.get(sess.date) || 0) + vals.output);
    }
  }

  const ranked: MuscleOutputSummary[] = Array.from(summaryMap.entries())
    .map(([muscle, s]) => ({
      muscle,
      totalOutput: Math.round(s.totalOutput),
      sessionCount: s.sessionCount,
      avgOutputPerSession: Math.round(s.totalOutput / Math.max(1, s.sessionCount)),
      latestSessionOutput: Math.round(s.latestOutput),
      weightedSets: Number(s.weightedSets.toFixed(1)),
    }))
    .sort((a, b) => b.totalOutput - a.totalOutput);

  const trendsByMuscle: Partial<Record<AnatomicalMuscle, MuscleOutputTrendPoint[]>> = {};
  for (const [muscle, dateMap] of byMuscleDate.entries()) {
    trendsByMuscle[muscle] = Array.from(dateMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, score]) => ({
        date,
        xLabel: date.slice(5),
        outputScore: Math.round(score),
      }));
  }

  return { ranked, trendsByMuscle };
}
