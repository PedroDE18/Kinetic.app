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
  'Biceps',
  'Brachialis',
  'Brachioradialis',
  'Latissimus Dorsi',
  'Rhomboids',
  'Trapezius',
  'Erector Spinae',
  'Serratus Anterior',
  'Rotator Cuff',
  'Rectus Abdominis',
  'Obliques',
  'Iliopsoas',
  'Gluteus Maximus',
  'Gluteus Medius',
  'Gluteus Minimus',
  'TFL',
  'Quadriceps',
  'Hamstrings',
  'Adductors',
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
 * Exact anatomical muscle recruitment matrix from the user's training plan (.md).
 * Weights per exercise sum to 1.0 (100%) so Muscle Output Score is volume-conserving.
 */
const EXERCISE_RECRUITMENT_RULES: ExerciseRecruitmentRule[] = [
  // ---- PUSH ----
  {
    // Supino na Máquina (Machine Chest Press): Peitoral 60%, Deltoide ant. 20%, Tríceps 20%
    patterns: [/machine.*chest\s*press/i, /chest\s*press\s*machine/i, /supino.*m[aá]quina/i],
    weights: { 'Mid/Lower Pec': 0.5, 'Upper Pec': 0.1, 'Anterior Delts': 0.2, Triceps: 0.2 },
  },
  {
    // Supino Inclinado (legacy): Upper Pec 60%, Anterior Delts 25%, Triceps 15%
    patterns: [/incline.*(chest|bench|press)/i, /supino.*inclinado/i],
    weights: { 'Upper Pec': 0.6, 'Anterior Delts': 0.25, Triceps: 0.15 },
  },
  {
    // Peck Deck / Voador na Máquina: Peitoral 80%, Deltoide ant. 15%, Bíceps 5%
    patterns: [/pec\s*deck/i, /peck\s*deck/i, /(machine|chest|cable|dumbbell).*fly/i, /crucifixo(?!.*inverso)/i, /voador/i],
    weights: { 'Mid/Lower Pec': 0.6, 'Upper Pec': 0.2, 'Anterior Delts': 0.15, Biceps: 0.05 },
  },
  {
    // Desenvolvimento com Halteres Sentado: Delt ant. 45%, Delt lat. 25%, Tríceps 20%, Trapézio sup. 5%, Serrátil 5%
    patterns: [/(shoulder|overhead|military|arnold).*press/i, /desenvolvimento/i],
    weights: {
      'Anterior Delts': 0.45,
      'Lateral Delts': 0.25,
      Triceps: 0.2,
      Trapezius: 0.05,
      'Serratus Anterior': 0.05,
    },
  },
  {
    // Elevação Lateral com Halteres: Delt lat. 80%, Trapézio sup. 15%, Supraespinhal (Rotator Cuff) 5%
    patterns: [/lateral\s*raise/i, /eleva[cç][aã]o\s*lateral/i],
    weights: { 'Lateral Delts': 0.8, Trapezius: 0.15, 'Rotator Cuff': 0.05 },
  },
  {
    // Assisted Dip Machine: Peitoral inf. 45%, Tríceps 40%, Delt ant. 15%
    patterns: [/assisted\s*dip/i, /weighted.*dip/i, /chest\s*dip/i, /paralela/i],
    weights: { 'Mid/Lower Pec': 0.45, Triceps: 0.4, 'Anterior Delts': 0.15 },
  },
  {
    // Machine Tricep Dip (Seated): Tríceps 70%, Peitoral inf. 15%, Delt ant. 15%
    patterns: [/tricep.*dip/i, /seated.*dip/i],
    weights: { Triceps: 0.7, 'Mid/Lower Pec': 0.15, 'Anterior Delts': 0.15 },
  },
  {
    // Tríceps Extension (legacy)
    patterns: [/tricep.*(ext|pushdown|pressdown|kickback|skull|french)/i, /tr[ií]ceps/i, /skull\s*crusher/i],
    weights: { Triceps: 0.9, 'Rotator Cuff': 0.1 },
  },
  {
    // Abdominal na Máquina / Crunch: Reto abdominal 80%, Oblíquos 20%
    patterns: [/ab.*crunch/i, /crunch/i, /abdominal/i, /sit[\s-]?up/i, /plank/i],
    weights: { 'Rectus Abdominis': 0.8, Obliques: 0.2 },
  },

  // ---- PULL ----
  {
    // Remada com Apoio no Peito (T-Bar Row): Latíssimo 30%, Romboides 25%, Trapézio 20%, Delt post. 10%, Bíceps/Braquial 15%
    patterns: [/t-bar\s*row/i, /chest[\s-]?supported.*row/i, /remada.*apoio/i],
    weights: {
      'Latissimus Dorsi': 0.3,
      Rhomboids: 0.25,
      Trapezius: 0.2,
      'Posterior Delts': 0.1,
      Biceps: 0.1,
      Brachialis: 0.05,
    },
  },
  {
    // Puxada Aberta (Wide-Grip Lat Pulldown): Latíssimo/Redondo maior 65%, Romboides/Trapézio inf. 15%, Bíceps 20%
    patterns: [/lat\s*pulldown/i, /puxada/i],
    weights: { 'Latissimus Dorsi': 0.65, Rhomboids: 0.1, Trapezius: 0.05, Biceps: 0.2 },
  },
  {
    // Assisted Pull-Up Machine: Latíssimo/Redondo maior 60%, Bíceps/Braquiorradial 20%, Romboides 15%, Core 5%
    patterns: [/pull[\s-]?up/i, /chin[\s-]?up/i, /barra\s*fixa/i],
    weights: {
      'Latissimus Dorsi': 0.6,
      Biceps: 0.15,
      Brachioradialis: 0.05,
      Rhomboids: 0.15,
      'Rectus Abdominis': 0.05,
    },
  },
  {
    // Other rows
    patterns: [/(seated|cable|barbell|dumbbell|machine).*row/i, /remada/i],
    weights: { 'Latissimus Dorsi': 0.4, Rhomboids: 0.3, Trapezius: 0.2, Biceps: 0.1 },
  },
  {
    // Crucifixo Inverso (Reverse Pec Deck): Delt post. 60%, Romboides 20%, Trapézio médio 15%, Infraespinhal 5%
    patterns: [/reverse.*(fly|pec)/i, /rear\s*delt/i, /face\s*pull/i, /crucifixo\s*inverso/i],
    weights: { 'Posterior Delts': 0.6, Rhomboids: 0.2, Trapezius: 0.15, 'Rotator Cuff': 0.05 },
  },
  {
    // Rosca Bíceps com Halteres / Scott Máquina: Bíceps 70%, Braquial 15%, Braquiorradial 15%
    patterns: [/preacher.*curl/i, /bicep.*curl/i, /barbell.*curl/i, /dumbbell.*curl/i, /rosca(?!\s*martelo)/i],
    weights: { Biceps: 0.7, Brachialis: 0.15, Brachioradialis: 0.15 },
  },
  {
    // Hammer curl
    patterns: [/hammer.*curl/i, /rosca\s*martelo/i],
    weights: { Brachialis: 0.45, Biceps: 0.35, Brachioradialis: 0.2 },
  },
  {
    // Elevação de Joelhos na Cadeira Romana: Reto abdominal 60%, Iliopsoas 25%, Oblíquos 15%
    patterns: [/roman\s*chair/i, /knee\s*raise/i, /leg\s*raise/i, /cadeira\s*romana/i, /eleva[cç][aã]o\s*de\s*joelho/i],
    weights: { 'Rectus Abdominis': 0.6, Iliopsoas: 0.25, Obliques: 0.15 },
  },

  // ---- PERNAS ANTERIOR ----
  {
    // Leg Press 45°: Quadríceps 65%, Glúteo máximo 25%, Adutor magno 10%
    patterns: [/leg\s*press/i],
    weights: { Quadriceps: 0.65, 'Gluteus Maximus': 0.25, Adductors: 0.1 },
  },
  {
    // Afundo Búlgaro / Walking Lunge: Quadríceps 45%, Glúteo máx. 30%, Glúteo méd. 10%, Isquiotibiais 10%, Adutores 5%
    patterns: [/bulgarian/i, /split\s*squat/i, /lunge/i, /afundo/i],
    weights: {
      Quadriceps: 0.45,
      'Gluteus Maximus': 0.3,
      'Gluteus Medius': 0.1,
      Hamstrings: 0.1,
      Adductors: 0.05,
    },
  },
  {
    // Cadeira Extensora (Leg Extension): Quadríceps 100%
    patterns: [/leg\s*extension/i, /extensora/i],
    weights: { Quadriceps: 1.0 },
  },
  {
    // Panturrilha Sentada (Seated Calf Raise): Sóleo 80%, Gastrocnêmio 20%
    patterns: [/seated\s*calf/i, /panturrilha\s*sentada/i],
    weights: { Soleus: 0.8, Gastrocnemius: 0.2 },
  },
  {
    // Cadeira Adutora: Adutores 100%
    patterns: [/adduct/i, /adutora/i],
    weights: { Adductors: 1.0 },
  },

  // ---- PERNAS POSTERIOR ----
  {
    // Stiff com Halteres / RDL: Isquiotibiais 50%, Glúteo máx. 25%, Eretores 15%, Trapézio/Antebraços 10%
    patterns: [/stiff/i, /romanian/i, /\brdl\b/i, /deadlift/i, /levantamento\s*terra/i],
    weights: { Hamstrings: 0.5, 'Gluteus Maximus': 0.25, 'Erector Spinae': 0.15, Trapezius: 0.1 },
  },
  {
    // Cadeira Flexora (Seated/Lying Leg Curl): Isquiotibiais 90%, Gastrocnêmio 10%
    patterns: [/leg\s*curl/i, /hamstring.*curl/i, /flexora/i],
    weights: { Hamstrings: 0.9, Gastrocnemius: 0.1 },
  },
  {
    // Máquina de Kickback (Glúteo): Glúteo máx. 80%, Isquiotibiais 15%, Core 5%
    patterns: [/kickback/i, /glute.*(kick|bridge|thrust)/i, /hip\s*thrust/i, /eleva[cç][aã]o\s*p[eé]lvica/i],
    weights: { 'Gluteus Maximus': 0.8, Hamstrings: 0.15, 'Rectus Abdominis': 0.05 },
  },
  {
    // Panturrilha em Pé na Máquina: Gastrocnêmio 75%, Sóleo 25%
    patterns: [/standing\s*calf/i, /calf/i, /panturrilha/i],
    weights: { Gastrocnemius: 0.75, Soleus: 0.25 },
  },
  {
    // Cadeira Abdutora: Glúteo médio 60%, Glúteo mínimo 25%, TFL 15%
    patterns: [/abduct/i, /abdutora/i],
    weights: { 'Gluteus Medius': 0.6, 'Gluteus Minimus': 0.25, TFL: 0.15 },
  },

  // ---- FALLBACK COMPOUNDS ----
  {
    patterns: [/back\s*extension/i, /hyperextension/i, /extens[aã]o\s*lombar/i, /good\s*morning/i],
    weights: { 'Erector Spinae': 0.7, 'Gluteus Maximus': 0.2, Hamstrings: 0.1 },
  },
  {
    patterns: [/bench\s*press/i, /chest\s*press/i, /push[\s-]?up/i, /supino/i],
    weights: { 'Mid/Lower Pec': 0.5, 'Upper Pec': 0.15, 'Anterior Delts': 0.2, Triceps: 0.15 },
  },
  {
    patterns: [/squat/i, /agachamento/i],
    weights: { Quadriceps: 0.55, 'Gluteus Maximus': 0.3, Hamstrings: 0.15 },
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

export interface MuscleExerciseContribution {
  exerciseName: string;
  recruitmentPct: number;
  output: number;
}

/**
 * Computes per-muscle Output Score using the relative-intensity weighted formula:
 *   e1RM = max(effectiveWeight * (1 + reps/30)) across historical sessions (running peak)
 *   RI   = clamp(avgEffectiveWeight / peakE1rm, 0.25, 1.0)
 *   ExerciseOutput = WorkingVolume * RI
 *   MuscleOutput   = Σ(ExerciseOutput * recruitmentWeight)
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
  contributionsByMuscle: Partial<Record<AnatomicalMuscle, MuscleExerciseContribution[]>>;
} {
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const bwKg = resolveCurrentBodyWeightKg(weights, fallbackBodyWeightKg);

  const chronological = [...workouts]
    .filter((w) => !w.linkedSessionId && isSubstantiveWorkout(w))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const peakE1rmByExercise = new Map<string, number>();

  interface SessionMuscleScore {
    date: string;
    scores: Partial<Record<AnatomicalMuscle, { output: number; weightedSets: number }>>;
    contributions: Partial<
      Record<AnatomicalMuscle, Array<{ exerciseName: string; recruitmentPct: number; output: number }>>
    >;
  }

  const allSessionScores: SessionMuscleScore[] = [];

  for (const workout of chronological) {
    const date = (workout.startTime || '').slice(0, 10);
    if (!date) continue;
    const sessionMap: SessionMuscleScore['scores'] = {};
    const sessionContribs: SessionMuscleScore['contributions'] = {};

    for (const ex of workout.exercises) {
      const def = exMap.get(ex.exerciseId);
      const exName = def?.name || ex.exerciseName || 'Exercise';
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
        const mOutput = exerciseOutput * w;
        const cur = sessionMap[muscle] || { output: 0, weightedSets: 0 };
        cur.output += mOutput;
        cur.weightedSets += workingSets.length * w;
        sessionMap[muscle] = cur;

        const list = sessionContribs[muscle] || [];
        list.push({ exerciseName: exName, recruitmentPct: Math.round(w * 100), output: mOutput });
        sessionContribs[muscle] = list;
      }
    }

    if (Object.keys(sessionMap).length > 0) {
      allSessionScores.push({ date, scores: sessionMap, contributions: sessionContribs });
    }
  }

  const inRange = filterByDateRange(allSessionScores, (s) => s.date, range);

  const byMuscleDate = new Map<AnatomicalMuscle, Map<string, number>>();
  const summaryMap = new Map<
    AnatomicalMuscle,
    { totalOutput: number; sessionCount: number; latestOutput: number; weightedSets: number }
  >();
  const contribAgg = new Map<
    AnatomicalMuscle,
    Map<string, { recruitmentPct: number; output: number }>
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

    for (const [muscleKey, items] of Object.entries(sess.contributions)) {
      if (!items) continue;
      const muscle = muscleKey as AnatomicalMuscle;
      let exMapAgg = contribAgg.get(muscle);
      if (!exMapAgg) {
        exMapAgg = new Map();
        contribAgg.set(muscle, exMapAgg);
      }
      for (const item of items) {
        const prev = exMapAgg.get(item.exerciseName) || {
          recruitmentPct: item.recruitmentPct,
          output: 0,
        };
        prev.output += item.output;
        exMapAgg.set(item.exerciseName, prev);
      }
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

  const contributionsByMuscle: Partial<Record<AnatomicalMuscle, MuscleExerciseContribution[]>> = {};
  for (const [muscle, exMapAgg] of contribAgg.entries()) {
    contributionsByMuscle[muscle] = Array.from(exMapAgg.entries())
      .map(([exerciseName, val]) => ({
        exerciseName,
        recruitmentPct: val.recruitmentPct,
        output: Math.round(val.output),
      }))
      .sort((a, b) => b.output - a.output);
  }

  return { ranked, trendsByMuscle, contributionsByMuscle };
}
