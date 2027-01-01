import {
  CalisthenicsChallengeState,
  CalisthenicsDailyLog,
  CalisthenicsExerciseConfig,
  CalisthenicsSplitMode,
  CardioSession,
  CompletedWorkout,
  WorkoutTemplate,
} from '../types';

export const SAO_PAULO_TIMEZONE = 'America/Sao_Paulo';
export const PLAN_2027_VERSION = '2027-v1';
export const CALISTHENICS_2027_TEMPLATE_ID = 'tmpl-calisthenics-2027';

export const QUEUE_TEMPLATE_IDS = [
  'tmpl-push',
  'tmpl-pull',
  'tmpl-legs-ant',
  'tmpl-legs-post',
] as const;

export type QueueTemplateId = (typeof QUEUE_TEMPLATE_IDS)[number];

export type AdherenceGearId = 'piso' | 'base' | 'bonus';

export interface AdherenceGearSpec {
  id: AdherenceGearId;
  label: string;
  subtitle: string;
  summary: string;
}

export const ADHERENCE_GEARS: AdherenceGearSpec[] = [
  {
    id: 'piso',
    label: 'Piso',
    subtitle: 'Dias corridos · 10–20 min',
    summary: 'Treino Express 20 min (2 exercícios principais) ou casa 10–15 min (Calistenia 2027, mobilidade ou yoga noturna).',
  },
  {
    id: 'base',
    label: 'Base',
    subtitle: '4× força/sem + cardio aliado',
    summary: 'Fila contínua (Push → Pull → Pernas Ant. → Pernas Post.) + Fartlek (superiores) ou Z2 (pernas).',
  },
  {
    id: 'bonus',
    label: 'Bônus',
    subtitle: 'Extras opcionais',
    summary: 'Natação (≥ 3 dias após Pull), experimentos de calistenia, yoga ativa e opcionais (adutora / abdutora).',
  },
];

export const PLAN_2027_TEMPLATES: WorkoutTemplate[] = [
  {
    id: 'tmpl-push',
    sessionCode: '01',
    planVersion: PLAN_2027_VERSION,
    isQueueSession: true,
    queueOrder: 1,
    name: 'Sessão 01 — Push',
    estimatedDuration: '~35–45 min',
    targetSplit: 'Fila Contínua 2027',
    description: 'Dupla progressão · Zero cabos · Cadência excêntrica-pausa-concêntrica-pausa.',
    alliedCardio: 'Fartlek A (pernas frescas)',
    microWarmup: [
      'Rotação torácica (6–8/lado)',
      'Suporte escapular na paralela (2×8–10)',
    ],
    exercises: [
      {
        exerciseId: 'ex-17',
        displayName: 'Supino na Máquina',
        defaultSets: 3,
        defaultReps: 10,
        repRange: '8–12',
        tempo: '3-0-1-0',
        isExpress: true,
        swapOptionLabel: 'Flexão inclinada no Smith',
        swapOptionExerciseId: 'ex-smith-incline-pushup',
      },
      {
        exerciseId: 'ex-mach-12',
        displayName: 'Assisted Dip Machine',
        defaultSets: 3,
        defaultReps: 10,
        repRange: '8–12',
        tempo: '3-0-1-0',
        isExpress: true,
      },
      {
        exerciseId: 'ex-mach-3',
        displayName: 'Peck Deck',
        defaultSets: 3,
        defaultReps: 12,
        repRange: '10–12',
        tempo: '2-0-1-0',
        swapOptionLabel: 'Flexão inclinada no Smith',
        swapOptionExerciseId: 'ex-smith-incline-pushup',
      },
      {
        exerciseId: 'ex-43',
        displayName: 'Desenvolvimento c/ Halteres Sentado',
        defaultSets: 3,
        defaultReps: 10,
        repRange: '8–12',
        tempo: '2-0-1-0',
      },
      {
        exerciseId: 'ex-44',
        displayName: 'Elevação Lateral c/ Halteres',
        defaultSets: 3,
        defaultReps: 15,
        repRange: '12–15',
        tempo: '2-0-1-1',
      },
      {
        exerciseId: 'ex-mach-20',
        displayName: 'Machine Tricep Dip Seated',
        defaultSets: 3,
        defaultReps: 10,
        repRange: '8–12',
        tempo: '3-0-1-0',
      },
      {
        exerciseId: 'ex-mach-34',
        displayName: 'Abdominal na Máquina',
        defaultSets: 3,
        defaultReps: 12,
        repRange: '10–15',
        tempo: '2-0-1-1',
      },
    ],
  },
  {
    id: 'tmpl-pull',
    sessionCode: '02',
    planVersion: PLAN_2027_VERSION,
    isQueueSession: true,
    queueOrder: 2,
    name: 'Sessão 02 — Pull',
    estimatedDuration: '~40–45 min',
    targetSplit: 'Fila Contínua 2027',
    description: 'Costas, deltoide posterior, bíceps e core dinâmico · Dupla progressão.',
    alliedCardio: 'Fartlek B (pernas frescas)',
    cardioRule: 'Natação apenas ≥ 3 dias após Pull',
    microWarmup: [
      'Rotação torácica (6–8/lado)',
      'Puxada escapular na barra (2×8–10)',
    ],
    postSessionOptional: '20–30 s dead hang leve',
    exercises: [
      {
        exerciseId: 'ex-26',
        displayName: 'Chest-Supported T-Bar Row',
        defaultSets: 3,
        defaultReps: 10,
        repRange: '8–12',
        tempo: '3-0-1-1',
        isExpress: true,
        swapOptionLabel: 'Remada invertida no Smith',
        swapOptionExerciseId: 'ex-smith-inverted-row',
      },
      {
        exerciseId: 'ex-24',
        displayName: 'Wide-Grip Lat Pulldown',
        defaultSets: 3,
        defaultReps: 10,
        repRange: '8–12',
        tempo: '3-0-1-0',
        isExpress: true,
      },
      {
        exerciseId: 'ex-mach-11',
        displayName: 'Assisted Pull-Up Machine',
        defaultSets: 3,
        defaultReps: 10,
        repRange: '8–10',
        tempo: '3-0-1-0',
      },
      {
        exerciseId: 'ex-mach-17',
        displayName: 'Reverse Pec Deck',
        defaultSets: 3,
        defaultReps: 15,
        repRange: '12–15',
        tempo: '2-0-1-1',
      },
      {
        exerciseId: 'ex-db-bicep-curl',
        displayName: 'Rosca c/ Halteres ou Scott Máquina',
        defaultSets: 3,
        defaultReps: 12,
        repRange: '10–12',
        tempo: '3-0-1-0',
        swapOptionLabel: 'Scott Máquina',
        swapOptionExerciseId: 'ex-mach-21',
      },
      {
        exerciseId: 'ex-roman-knee-raise',
        displayName: 'Elevação de Joelhos na Cadeira Romana',
        defaultSets: 3,
        defaultReps: 12,
        repRange: '10–15',
        tempo: '2-0-1-1',
      },
    ],
  },
  {
    id: 'tmpl-legs-ant',
    sessionCode: '03',
    planVersion: PLAN_2027_VERSION,
    isQueueSession: true,
    queueOrder: 3,
    name: 'Sessão 03 — Pernas Anterior',
    estimatedDuration: '~45–50 min',
    targetSplit: 'Fila Contínua 2027',
    description: 'Quadríceps, tendão patelar, sóleo e core dinâmico · Adutora opcional (Bônus).',
    alliedCardio: 'Sempre Z2 (corrida ≤ ~145 bpm ou bike Z2)',
    microWarmup: [
      'Tibial na parede (1–2×12–15)',
      'Dorsiflexão na parede (2×8/pé)',
      'Apoio unipodal / short foot (30 s/lado)',
    ],
    exercises: [
      {
        exerciseId: 'ex-11',
        displayName: 'Leg Press 45°',
        defaultSets: 3,
        defaultReps: 10,
        repRange: '8–12',
        tempo: '3-0-1-0',
        isExpress: true,
      },
      {
        exerciseId: 'ex-35',
        displayName: 'Cadeira Extensora',
        defaultSets: 3,
        defaultReps: 12,
        repRange: '10–12',
        tempo: '3-0-1-0',
        isExpress: true,
        cueBadge: 'foco tendão patelar',
      },
      {
        exerciseId: 'ex-32',
        displayName: 'Afundo Búlgaro (2 apoios)',
        defaultSets: 3,
        defaultReps: 10,
        repRange: '8–12/perna',
        tempo: '3-0-1-0',
      },
      {
        exerciseId: 'ex-38',
        displayName: 'Panturrilha Sentada',
        defaultSets: 3,
        defaultReps: 15,
        repRange: '12–15',
        tempo: '3-1-1-0',
        cueBadge: '3 s descida + 1 s pausa inferior',
      },
      {
        exerciseId: 'ex-mach-34',
        displayName: 'Abdominal na Máquina',
        defaultSets: 3,
        defaultReps: 12,
        repRange: '10–15',
        tempo: '2-0-1-1',
      },
      {
        exerciseId: 'ex-mach-33',
        displayName: 'Cadeira Adutora',
        defaultSets: 3,
        defaultReps: 15,
        repRange: '12–15',
        tempo: '2-0-1-1',
        isOptional: true,
      },
    ],
  },
  {
    id: 'tmpl-legs-post',
    sessionCode: '04',
    planVersion: PLAN_2027_VERSION,
    isQueueSession: true,
    queueOrder: 4,
    name: 'Sessão 04 — Pernas Posterior',
    estimatedDuration: '~45–50 min',
    targetSplit: 'Fila Contínua 2027',
    description: 'Isquiotibiais, glúteo máximo, gastrocnêmio e core dinâmico · Abdutora opcional (Bônus).',
    alliedCardio: 'Sempre Z2 (corrida ≤ ~145 bpm ou bike Z2)',
    microWarmup: [
      'Tibial na parede (1–2×12–15)',
      'Dorsiflexão na parede (2×8/pé)',
      'Avanço c/ rotação de tronco (4/lado)',
    ],
    exercises: [
      {
        exerciseId: 'ex-41',
        displayName: 'Stiff c/ Halteres',
        defaultSets: 3,
        defaultReps: 10,
        repRange: '8–12',
        tempo: '3-0-1-0',
        isExpress: true,
      },
      {
        exerciseId: 'ex-33',
        displayName: 'Cadeira Flexora',
        defaultSets: 3,
        defaultReps: 12,
        repRange: '10–12',
        tempo: '3-0-1-0',
        isExpress: true,
      },
      {
        exerciseId: 'ex-glute-kickback',
        displayName: 'Máquina de Kickback',
        defaultSets: 3,
        defaultReps: 12,
        repRange: '10–12/perna',
        tempo: '2-0-1-1',
      },
      {
        exerciseId: 'ex-37',
        displayName: 'Panturrilha em Pé',
        defaultSets: 3,
        defaultReps: 12,
        repRange: '10–15',
        tempo: '3-1-1-0',
        cueBadge: '3 s descida + 1 s pausa inferior',
      },
      {
        exerciseId: 'ex-roman-knee-raise',
        displayName: 'Elevação de Joelhos na Cadeira Romana',
        defaultSets: 3,
        defaultReps: 12,
        repRange: '10–15',
        tempo: '2-0-1-1',
      },
      {
        exerciseId: 'ex-mach-32',
        displayName: 'Cadeira Abdutora',
        defaultSets: 3,
        defaultReps: 15,
        repRange: '12–15',
        tempo: '2-0-1-1',
        isOptional: true,
      },
    ],
  },
];

export const DEFAULT_CALISTHENICS_EXERCISES: CalisthenicsExerciseConfig[] = [
  {
    id: 'cal-1',
    order: 1,
    name: 'Flexão',
    cue: 'Punho fechado (polegar por fora) ou inclinada; cotovelos ~45°, prancha firme, peito próximo ao chão.',
  },
  {
    id: 'cal-2',
    order: 2,
    name: 'Remada na porta c/ toalha/lençol',
    cue: "Puxar porta contra o batente (fechando); pés paralelos em piso firme; iniciar pelas escápulas. Alt.: puxada em 'W' deitado de bruços ou remada curvada com mochila.",
  },
  {
    id: 'cal-3',
    order: 3,
    name: 'Tibial na parede',
    cue: 'Costas/glúteo na parede, pés paralelos; calcanhares colados no chão o tempo todo, subir só a ponta dos pés (não elevar calcanhar).',
  },
  {
    id: 'cal-4',
    order: 4,
    name: 'Panturrilha em pé bilateral (chão plano)',
    cue: 'Sem degrau, resistência leve contínua (não usar pausa pesada da academia). Se unilateral, dividir W/2 por perna. Alerta: se houver rigidez matinal no Aquiles, pausar ou alternar dias com tibial.',
  },
  {
    id: 'cal-5',
    order: 5,
    name: 'Agachamento controlado',
    cue: 'Calcanhares no chão, joelhos na linha dos dedos; descida ~3 s até Q2 e ~2 s em Q3–Q4.',
  },
  {
    id: 'cal-6',
    order: 6,
    name: 'Reverse crunch estrito',
    cue: "Subir só sacro e ponta da lombar, palmas para cima sem empurrar o chão, sem transformar em 'vela'.",
  },
];

/** Optional A/B split: Dia A = Flexão + Agachamento controlado + Remada; Dia B = Tibial + Panturrilha + Reverse crunch */
export const CALISTHENICS_SPLIT_A_IDS = ['cal-1', 'cal-5', 'cal-2'] as const;
export const CALISTHENICS_SPLIT_B_IDS = ['cal-3', 'cal-4', 'cal-6'] as const;

export const DEFAULT_CALISTHENICS_STATE: CalisthenicsChallengeState = {
  manualWeekOverride: null,
  splitABMode: 'all',
  exercises: DEFAULT_CALISTHENICS_EXERCISES,
  dailyLogs: {},
};

export const ANNUAL_CALISTHENICS_TARGET_PER_EXERCISE = 9698;
export const ANNUAL_CALISTHENICS_TARGET_TOTAL = 58188;

export interface HrZoneSpec2027 {
  zone: 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5';
  title: string;
  role: string;
  defaultRangeLabel: string;
  caution?: string;
}

export const DEFAULT_HR_ZONES_2027: HrZoneSpec2027[] = [
  {
    zone: 'Z1',
    title: 'Muito leve',
    role: 'Soltura e caminhada ativa',
    defaultRangeLabel: '< 125 bpm',
  },
  {
    zone: 'Z2',
    title: 'Base aeróbica',
    role: 'Fala frases completas · prioridade',
    defaultRangeLabel: '125–145 bpm',
  },
  {
    zone: 'Z3',
    title: 'Transição',
    role: 'Zona cinzenta',
    defaultRangeLabel: '146–158 bpm',
    caution: 'minimizar',
  },
  {
    zone: 'Z4',
    title: 'Limiar',
    role: 'Picos Fartlek (pernas frescas)',
    defaultRangeLabel: '159–174 bpm',
  },
  {
    zone: 'Z5',
    title: 'Pico',
    role: 'Esforço máximo breve',
    defaultRangeLabel: '≥ 175 bpm',
  },
];

export const CARDIO_PAIRING_RULES_2027 = [
  { session: 'Push', rule: 'Fartlek A (pernas frescas)' },
  { session: 'Pull', rule: 'Fartlek B (pernas frescas)' },
  { session: 'Pernas Anterior / Posterior', rule: 'Sempre Z2 (corrida ou bike)' },
  { session: 'Natação (Bônus)', rule: '≥ 3 dias após Pull · preferencialmente próx. a Pernas' },
  { session: 'Descanso', rule: 'Dia Móvel (1–2× semana, recuperação ativa)' },
  { session: 'Bike indoor', rule: 'Estacionada (substituto livre de Z2; sem setup de sensores agora)' },
] as const;

export const RECOVERY_YOGA_SEQUENCE_2027 = [
  { pose: 'Balasana', duration: '1 min' },
  { pose: 'Thread the Needle', duration: '1 min/lado' },
  { pose: 'Low Lunge', duration: '1 min/lado' },
  { pose: 'Supine Twist', duration: '1 min/lado' },
  { pose: 'Viparita Karani', duration: '1–2 min' },
] as const;

export const BONUS_EXPERIMENTS_2027 = [
  {
    title: 'Dragon Flag regredido',
    detail: '2–3 × 3–5 descidas lentas (3–4 s), apoio nas escápulas; parar se a lombar arquear.',
  },
  {
    title: 'Mobilidade ativa enxuta',
    detail: 'Cócoras apoiada · 90/90 quadril · dorsiflexão na parede.',
  },
  {
    title: 'Pré-rucking leve',
    detail: '3–4 sem. antes de viagem: 20–30 min com mochila a 5–8% do peso corporal.',
  },
] as const;

export function getVisibleCalisthenicsExercises(
  challenge: CalisthenicsChallengeState
): CalisthenicsExerciseConfig[] {
  const base = challenge.exercises.length > 0 ? challenge.exercises : DEFAULT_CALISTHENICS_EXERCISES;
  const mode = challenge.splitABMode || 'all';
  if (mode === 'A') {
    const byId = new Map(base.map((e) => [e.id, e]));
    return CALISTHENICS_SPLIT_A_IDS.map((id) => byId.get(id)).filter(
      (e): e is CalisthenicsExerciseConfig => Boolean(e)
    );
  }
  if (mode === 'B') {
    const byId = new Map(base.map((e) => [e.id, e]));
    return CALISTHENICS_SPLIT_B_IDS.map((id) => byId.get(id)).filter(
      (e): e is CalisthenicsExerciseConfig => Boolean(e)
    );
  }
  return base;
}

export function suggestCalisthenicsSubsets(week: number): string | null {
  const w = Math.max(1, Math.min(52, Math.round(week)));
  if (w < 12) return null;
  const halfLow = Math.floor(w / 2);
  const halfHigh = Math.ceil(w / 2);
  const twoSet = halfLow === halfHigh ? `2×${halfLow}` : `2×${halfLow}–${halfHigh}`;
  const thirdLow = Math.floor(w / 3);
  const thirdHigh = Math.ceil(w / 3);
  const threeSet = thirdLow === thirdHigh ? `3×${thirdLow}` : `3×${thirdLow}–${thirdHigh}`;
  return `${twoSet} ou ${threeSet}`;
}

let cachedSaoPauloFormatter: Intl.DateTimeFormat | null | undefined;

function getSaoPauloFormatter(): Intl.DateTimeFormat | null {
  if (cachedSaoPauloFormatter !== undefined) return cachedSaoPauloFormatter;
  try {
    cachedSaoPauloFormatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: SAO_PAULO_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    cachedSaoPauloFormatter = null;
  }
  return cachedSaoPauloFormatter;
}

function formatUtcMinus3Fallback(date: Date): string {
  const shifted = new Date(date.getTime() - 3 * 3_600_000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns YYYY-MM-DD in America/Sao_Paulo timezone (avoiding UTC day-shift bugs).
 * Never throws on Invalid Date or missing ICU timezone data.
 */
export function getSaoPauloDateString(date: Date = new Date()): string {
  const safeDate = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const formatter = getSaoPauloFormatter();
  if (!formatter) {
    return formatUtcMinus3Fallback(safeDate);
  }
  try {
    const parts = formatter.formatToParts(safeDate);
    const year = parts.find((p) => p.type === 'year')?.value ?? '2027';
    const month = parts.find((p) => p.type === 'month')?.value ?? '01';
    const day = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${year}-${month}-${day}`;
  } catch {
    return formatUtcMinus3Fallback(safeDate);
  }
}

function parseYmdToUtcDayNumber(ymd: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

const ANCHOR_2027_UTC_DAY = parseYmdToUtcDayNumber('2027-01-01')!;

export interface CalisthenicsWeekInfo {
  week: number;
  saoPauloDate: string;
  daysSinceAnchor: number;
  isBeforeAnchor: boolean;
  dailyTargetPerExercise: number;
  dailyTargetTotal: number;
}

/**
 * Computes week W (1..52) for the 2027 Calisthenics Challenge anchored on 2027-01-01 in America/Sao_Paulo.
 * Dates before 2027-01-01 default to W = 1; day 365 (2027-12-31) clamps to W = 52.
 */
export function computeCalisthenicsWeek2027(
  input: Date | string = new Date(),
  exerciseCount = 6
): CalisthenicsWeekInfo {
  const saoPauloDate =
    typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())
      ? input.trim()
      : getSaoPauloDateString(typeof input === 'string' ? new Date(input) : input);

  const dayNum = parseYmdToUtcDayNumber(saoPauloDate);
  if (dayNum === null) {
    return {
      week: 1,
      saoPauloDate: '2027-01-01',
      daysSinceAnchor: 0,
      isBeforeAnchor: false,
      dailyTargetPerExercise: 1,
      dailyTargetTotal: exerciseCount,
    };
  }

  const daysSinceAnchor = dayNum - ANCHOR_2027_UTC_DAY;
  const isBeforeAnchor = daysSinceAnchor < 0;
  const week = isBeforeAnchor
    ? 1
    : Math.min(52, Math.max(1, Math.floor(daysSinceAnchor / 7) + 1));

  return {
    week,
    saoPauloDate,
    daysSinceAnchor,
    isBeforeAnchor,
    dailyTargetPerExercise: week,
    dailyTargetTotal: week * exerciseCount,
  };
}

export interface AnnualCycleBlockInfo {
  block: 1 | 2 | 3 | 4;
  weekInBlock: number;
  isDeload: boolean;
  phaseLabel: string;
  guidance: string;
}

/**
 * 52-week cycle divided into 4 quarterly blocks of 13 weeks (~11–12 construction + 1 deload week).
 */
export function getAnnualCycleBlock2027(week: number): AnnualCycleBlockInfo {
  const clamped = Math.min(52, Math.max(1, Math.round(week)));
  const block = (Math.floor((clamped - 1) / 13) + 1) as 1 | 2 | 3 | 4;
  const weekInBlock = ((clamped - 1) % 13) + 1;
  const isDeload = weekInBlock === 13;

  return {
    block,
    weekInBlock,
    isDeload,
    phaseLabel: isDeload ? 'Semana de Deload' : 'Construção',
    guidance: isDeload
      ? 'Reduza ~40–50% das séries ou priorize mobilidade e Z2 leve.'
      : 'Dupla progressão: bata o topo da faixa de reps com boa execução antes de subir carga.',
  };
}

/**
 * Resolves a completed workout to one of the 4 core gym queue template IDs,
 * ignoring Calisthenics Challenge sessions, linked wearable duplicates, or non-queue workouts.
 */
export function resolveQueueTemplateId(workout: CompletedWorkout): QueueTemplateId | null {
  if (!workout || workout.linkedSessionId) return null;
  if (workout.templateId === CALISTHENICS_2027_TEMPLATE_ID) return null;

  if (
    workout.templateId &&
    (QUEUE_TEMPLATE_IDS as readonly string[]).includes(workout.templateId)
  ) {
    return workout.templateId as QueueTemplateId;
  }

  const normalized = (workout.name || '').toLowerCase();
  if (!normalized || normalized.includes('calistenia')) return null;
  if (normalized.includes('pernas anterior') || normalized.includes('legs anterior')) {
    return 'tmpl-legs-ant';
  }
  if (normalized.includes('pernas posterior') || normalized.includes('legs posterior')) {
    return 'tmpl-legs-post';
  }
  if (/\bpush\b/.test(normalized)) return 'tmpl-push';
  if (/\bpull\b/.test(normalized)) return 'tmpl-pull';
  return null;
}

export interface ContinuousQueueState {
  orderedQueue: WorkoutTemplate[];
  nextTemplate: WorkoutTemplate | null;
  nextIndex: number;
  lastCompletedTemplate: WorkoutTemplate | null;
  lastCompletedAt: string | null;
}

/**
 * Computes the next strength session in the continuous queue:
 * Push -> Pull -> Pernas Anterior -> Pernas Posterior -> Push ...
 * Never locked to days of the week; Calisthenics sessions do not shift the queue.
 */
export function getContinuousQueueState(
  templates: WorkoutTemplate[],
  completedWorkouts: CompletedWorkout[]
): ContinuousQueueState {
  const safeTemplates = Array.isArray(templates)
    ? templates.filter((t): t is WorkoutTemplate => Boolean(t && typeof t.id === 'string'))
    : [];
  const byId = new Map(safeTemplates.map((t) => [t.id, t]));
  const orderedQueue = QUEUE_TEMPLATE_IDS.map((id) => byId.get(id)).filter(
    (t): t is WorkoutTemplate => Boolean(t)
  );

  if (orderedQueue.length === 0) {
    return {
      orderedQueue: [],
      nextTemplate: safeTemplates[0] || null,
      nextIndex: 0,
      lastCompletedTemplate: null,
      lastCompletedAt: null,
    };
  }

  const safeTime = (iso?: string): number => {
    const ms = iso ? Date.parse(iso) : NaN;
    return Number.isFinite(ms) ? ms : -Infinity;
  };
  const sortedWorkouts = [...(Array.isArray(completedWorkouts) ? completedWorkouts : [])].sort(
    (a, b) => safeTime(b?.startTime) - safeTime(a?.startTime)
  );

  let lastQueueId: QueueTemplateId | null = null;
  let lastCompletedAt: string | null = null;
  for (const w of sortedWorkouts) {
    const matched = resolveQueueTemplateId(w);
    if (matched) {
      lastQueueId = matched;
      lastCompletedAt = w.startTime;
      break;
    }
  }

  if (!lastQueueId) {
    return {
      orderedQueue,
      nextTemplate: orderedQueue[0],
      nextIndex: 0,
      lastCompletedTemplate: null,
      lastCompletedAt: null,
    };
  }

  const lastIdx = orderedQueue.findIndex((t) => t.id === lastQueueId);
  if (lastIdx === -1) {
    return {
      orderedQueue,
      nextTemplate: orderedQueue[0],
      nextIndex: 0,
      lastCompletedTemplate: null,
      lastCompletedAt,
    };
  }

  const nextIndex = (lastIdx + 1) % orderedQueue.length;
  return {
    orderedQueue,
    nextTemplate: orderedQueue[nextIndex],
    nextIndex,
    lastCompletedTemplate: orderedQueue[lastIdx],
    lastCompletedAt,
  };
}

export interface SwimEligibilityInfo {
  lastPullDate: string | null;
  daysSincePull: number | null;
  canSwimToday: boolean;
  daysRemaining: number;
}

/**
 * Rule from Sessão 02 — Pull: swimming only >= 3 days after Pull.
 */
export function getSwimEligibilityAfterPull(
  completedWorkouts: CompletedWorkout[],
  now: Date = new Date()
): SwimEligibilityInfo {
  const safeTime = (iso?: string): number => {
    const ms = iso ? Date.parse(iso) : NaN;
    return Number.isFinite(ms) ? ms : NaN;
  };
  const sortedPulls = [...(Array.isArray(completedWorkouts) ? completedWorkouts : [])]
    .filter((w) => resolveQueueTemplateId(w) === 'tmpl-pull' && Number.isFinite(safeTime(w.startTime)))
    .sort((a, b) => safeTime(b.startTime) - safeTime(a.startTime));

  const latestPull = sortedPulls[0];
  if (!latestPull) {
    return { lastPullDate: null, daysSincePull: null, canSwimToday: true, daysRemaining: 0 };
  }

  const pullDateObj = new Date(latestPull.startTime);
  if (Number.isNaN(pullDateObj.getTime())) {
    return { lastPullDate: null, daysSincePull: null, canSwimToday: true, daysRemaining: 0 };
  }

  const pullSpDate = getSaoPauloDateString(pullDateObj);
  const todaySpDate = getSaoPauloDateString(now);
  const pullDay = parseYmdToUtcDayNumber(pullSpDate);
  const todayDay = parseYmdToUtcDayNumber(todaySpDate);
  if (pullDay === null || todayDay === null) {
    return { lastPullDate: pullSpDate, daysSincePull: null, canSwimToday: true, daysRemaining: 0 };
  }

  const daysSincePull = Math.max(0, todayDay - pullDay);
  const canSwimToday = daysSincePull >= 3;
  return {
    lastPullDate: pullSpDate,
    daysSincePull,
    canSwimToday,
    daysRemaining: canSwimToday ? 0 : 3 - daysSincePull,
  };
}

export interface WeeklyAdherenceSnapshot {
  strengthSessionsLast7d: number;
  cardioSessionsLast7d: number;
  calisthenicsDaysLast7d: number;
  activeGear: AdherenceGearId | 'none';
}

export function getWeeklyAdherenceSnapshot(
  completedWorkouts: CompletedWorkout[],
  cardioSessions: CardioSession[],
  calisthenics: CalisthenicsChallengeState | undefined,
  now: Date = new Date()
): WeeklyAdherenceSnapshot {
  const cutoffMs = now.getTime() - 7 * 86_400_000;
  const strengthSessionsLast7d = (completedWorkouts || []).filter((w) => {
    if (w.linkedSessionId) return false;
    if (w.templateId === CALISTHENICS_2027_TEMPLATE_ID) return false;
    return new Date(w.startTime).getTime() >= cutoffMs;
  }).length;

  const cardioSessionsLast7d = (cardioSessions || []).filter((c) => {
    if (c.linkedSessionId) return false;
    return new Date(c.date).getTime() >= cutoffMs;
  }).length;

  const todayDay = parseYmdToUtcDayNumber(getSaoPauloDateString(now));
  const calisthenicsDaysLast7d = Object.values(calisthenics?.dailyLogs || {}).filter((log) => {
    const logDay = parseYmdToUtcDayNumber(log.date);
    if (logDay === null || todayDay === null) return false;
    const diff = todayDay - logDay;
    if (diff < 0 || diff >= 7) return false;
    const totalReps = Object.values(log.repsByExerciseId || {}).reduce((acc, n) => acc + (n || 0), 0);
    return totalReps > 0;
  }).length;

  let activeGear: AdherenceGearId | 'none' = 'none';
  if (strengthSessionsLast7d >= 4 && cardioSessionsLast7d >= 2 && (calisthenicsDaysLast7d >= 3 || cardioSessionsLast7d >= 3)) {
    activeGear = 'bonus';
  } else if (strengthSessionsLast7d >= 4) {
    activeGear = 'base';
  } else if (strengthSessionsLast7d > 0 || calisthenicsDaysLast7d > 0 || cardioSessionsLast7d > 0) {
    activeGear = 'piso';
  }

  return {
    strengthSessionsLast7d,
    cardioSessionsLast7d,
    calisthenicsDaysLast7d,
    activeGear,
  };
}

export function hasPlan2027Templates(templates: WorkoutTemplate[]): boolean {
  return QUEUE_TEMPLATE_IDS.every((id) => {
    const found = templates.find((t) => t.id === id);
    return Boolean(found && found.planVersion === PLAN_2027_VERSION);
  });
}

/**
 * Non-destructively updates the 4 core queue sessions to Plano de Treino 2027
 * while preserving all custom user-created templates untouched.
 */
export function applyPlan2027Templates(existingTemplates: WorkoutTemplate[]): WorkoutTemplate[] {
  const queueIdSet = new Set<string>(QUEUE_TEMPLATE_IDS);
  const customTemplates = (existingTemplates || []).filter((t) => !queueIdSet.has(t.id));
  return [...PLAN_2027_TEMPLATES, ...customTemplates];
}

export function getEffectiveCalisthenicsWeek(
  challenge: CalisthenicsChallengeState | undefined,
  now: Date = new Date()
): { effectiveWeek: number; autoInfo: CalisthenicsWeekInfo; isManualOverride: boolean } {
  const autoInfo = computeCalisthenicsWeek2027(now, challenge?.exercises.length || 6);
  const override = challenge?.manualWeekOverride;
  if (typeof override === 'number' && Number.isInteger(override) && override >= 1 && override <= 52) {
    return { effectiveWeek: override, autoInfo, isManualOverride: true };
  }
  return { effectiveWeek: autoInfo.week, autoInfo, isManualOverride: false };
}

export interface CalisthenicsTotals {
  todayDate: string;
  todayRepsDone: number;
  todayTargetTotal: number;
  todayCompletedExercises: number;
  todayAllComplete: boolean;
  yearTotalReps: number;
  yearTargetTotal: number;
  loggedDaysCount: number;
}

export function computeCalisthenicsTotals(
  challenge: CalisthenicsChallengeState,
  now: Date = new Date()
): CalisthenicsTotals {
  const { effectiveWeek, autoInfo } = getEffectiveCalisthenicsWeek(challenge, now);
  const todayDate = autoInfo.saoPauloDate;
  const visibleExercises = getVisibleCalisthenicsExercises(challenge);
  const todayLog = challenge.dailyLogs[todayDate];

  let todayRepsDone = 0;
  let todayCompletedExercises = 0;
  for (const ex of visibleExercises) {
    const reps = Math.max(0, todayLog?.repsByExerciseId?.[ex.id] || 0);
    todayRepsDone += reps;
    if (reps >= effectiveWeek) {
      todayCompletedExercises += 1;
    }
  }

  let yearTotalReps = 0;
  let loggedDaysCount = 0;
  for (const log of Object.values(challenge.dailyLogs || {})) {
    const sum = Object.values(log.repsByExerciseId || {}).reduce((acc, n) => acc + Math.max(0, n || 0), 0);
    if (sum > 0) {
      loggedDaysCount += 1;
      yearTotalReps += sum;
    }
  }

  return {
    todayDate,
    todayRepsDone,
    todayTargetTotal: effectiveWeek * visibleExercises.length,
    todayCompletedExercises,
    todayAllComplete: visibleExercises.length > 0 && todayCompletedExercises >= visibleExercises.length,
    yearTotalReps,
    yearTargetTotal: ANNUAL_CALISTHENICS_TARGET_TOTAL,
    loggedDaysCount,
  };
}

export function sanitizeCalisthenicsChallenge(raw: unknown): CalisthenicsChallengeState {
  if (!raw || typeof raw !== 'object') {
    return {
      manualWeekOverride: null,
      splitABMode: 'all',
      exercises: DEFAULT_CALISTHENICS_EXERCISES.map((e) => ({ ...e })),
      dailyLogs: {},
    };
  }

  const src = raw as Partial<CalisthenicsChallengeState>;
  const manualWeekOverride =
    typeof src.manualWeekOverride === 'number' &&
    Number.isInteger(src.manualWeekOverride) &&
    src.manualWeekOverride >= 1 &&
    src.manualWeekOverride <= 52
      ? src.manualWeekOverride
      : null;

  const splitABMode: CalisthenicsSplitMode =
    src.splitABMode === 'A' || src.splitABMode === 'B' ? src.splitABMode : 'all';

  const rawExercises = Array.isArray(src.exercises) ? src.exercises : [];
  const rawById = new Map<string, CalisthenicsExerciseConfig>();
  for (const item of rawExercises) {
    if (item && typeof item.id === 'string' && typeof item.name === 'string') {
      rawById.set(item.id, item);
    }
  }

  const exercises: CalisthenicsExerciseConfig[] = DEFAULT_CALISTHENICS_EXERCISES.map((def) => {
    const saved = rawById.get(def.id);
    // Auto-upgrade any legacy placeholder slots to the canonical 2027 exercise spec
    if (
      !saved ||
      saved.isPlaceholder === true ||
      /^Exerc[ií]cio\s+[56]\s*\(configurar\)$/i.test(saved.name.trim())
    ) {
      return { ...def };
    }
    const cleanName = saved.name.trim() || def.name;
    const cleanCue = typeof saved.cue === 'string' ? saved.cue.trim() : def.cue;
    return {
      id: def.id,
      order: def.order,
      name: cleanName,
      cue: cleanCue || def.cue,
    };
  });

  const dailyLogs: Record<string, CalisthenicsDailyLog> = {};
  if (src.dailyLogs && typeof src.dailyLogs === 'object') {
    for (const [dateKey, entry] of Object.entries(src.dailyLogs)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !entry || typeof entry !== 'object') continue;
      const repsMap: Record<string, number> = {};
      if (entry.repsByExerciseId && typeof entry.repsByExerciseId === 'object') {
        for (const [exId, val] of Object.entries(entry.repsByExerciseId)) {
          const num = Number(val);
          if (Number.isFinite(num) && num >= 0) {
            repsMap[exId] = Math.min(500, Math.round(num));
          }
        }
      }
      const weekNum =
        typeof entry.weekNumber === 'number' && Number.isFinite(entry.weekNumber)
          ? Math.min(52, Math.max(1, Math.round(entry.weekNumber)))
          : computeCalisthenicsWeek2027(dateKey).week;
      const targetReps =
        typeof entry.targetRepsPerExercise === 'number' && Number.isFinite(entry.targetRepsPerExercise)
          ? Math.min(52, Math.max(1, Math.round(entry.targetRepsPerExercise)))
          : weekNum;
      dailyLogs[dateKey] = {
        date: dateKey,
        weekNumber: weekNum,
        targetRepsPerExercise: targetReps,
        repsByExerciseId: repsMap,
        ...(typeof entry.completedAt === 'string' ? { completedAt: entry.completedAt } : {}),
      };
    }
  }

  return { manualWeekOverride, splitABMode, exercises, dailyLogs };
}

export function mergeCalisthenicsChallenge(
  local: CalisthenicsChallengeState | undefined,
  cloud: CalisthenicsChallengeState | undefined
): CalisthenicsChallengeState {
  const safeLocal = sanitizeCalisthenicsChallenge(local);
  const safeCloud = sanitizeCalisthenicsChallenge(cloud);

  const mergedExercises: CalisthenicsExerciseConfig[] = safeLocal.exercises.map((locEx, idx) => {
    const cldEx = safeCloud.exercises[idx];
    if (!cldEx) return locEx;
    return locEx;
  });

  const mergedLogs: Record<string, CalisthenicsDailyLog> = { ...safeCloud.dailyLogs };
  for (const [dateKey, locLog] of Object.entries(safeLocal.dailyLogs)) {
    const cldLog = mergedLogs[dateKey];
    if (!cldLog) {
      mergedLogs[dateKey] = locLog;
      continue;
    }
    const reps: Record<string, number> = { ...cldLog.repsByExerciseId };
    for (const [exId, val] of Object.entries(locLog.repsByExerciseId)) {
      reps[exId] = Math.max(reps[exId] || 0, val || 0);
    }
    mergedLogs[dateKey] = {
      ...cldLog,
      ...locLog,
      repsByExerciseId: reps,
      completedAt: locLog.completedAt || cldLog.completedAt,
    };
  }

  return {
    manualWeekOverride:
      safeLocal.manualWeekOverride !== null ? safeLocal.manualWeekOverride : safeCloud.manualWeekOverride,
    splitABMode:
      safeLocal.splitABMode && safeLocal.splitABMode !== 'all'
        ? safeLocal.splitABMode
        : safeCloud.splitABMode || 'all',
    exercises: mergedExercises,
    dailyLogs: mergedLogs,
  };
}
