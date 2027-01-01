import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import {
  UserProfile,
  WeightRecord,
  LoggedFood,
  FoodItem,
  ExerciseDefinition,
  WorkoutTemplate,
  CompletedWorkout,
  ActiveWorkoutSession,
  WeeklyReviewRecord,
  CardioSession,
  WeeklyRoutineDay,
  LifeGoal,
  LifeProject,
  LifeTask,
  EunoiaHabit,
  FrictionIntervention,
  SleepRecord,
  ReflectionEntry,
  RelationshipTouchpoint,
  LearningItem,
  FastingConfig,
  ActiveFastSession,
  FastingLogRecord,
  FastingProtocolId,
  MedicationItem,
  VerifiedCorrelationInsight,
  CalisthenicsChallengeState,
  CalisthenicsSplitMode,
} from '../types';
import {
  initialProfile,
  mockFoodLibrary,
  mockExercises,
  mockTemplates,
  defaultWeeklySchedule,
  generateMockHistory,
  buildInitialWeeklyReview,
} from '../utils/mockData';
import {
  defaultStarterHabits,
  defaultStarterFrictionInterventions,
  defaultStarterGoals,
  defaultStarterProjects,
  defaultStarterTasks,
  defaultStarterRelationships,
  defaultStarterLearning,
} from '../utils/eunoiaDefaults';
import {
  calculateWorkoutVolume,
  calculate1RM,
  calculateEffectiveLoadKg,
  resolveCurrentBodyWeightKg,
  getLocalDateString,
  getPreferredTheme,
} from '../utils/engine';
import { sanitizeLoadedActiveWorkout } from '../utils/workoutSession';
import {
  sanitizeFastingConfig,
  sanitizeActiveFast,
  sanitizeFastingLogs,
  createActiveFastSession,
  completeFastSession,
} from '../utils/fasting';
import { buildMlExportBundle, sanitizeStateForExport } from '../utils/mlExport';
import {
  applyPlan2027Templates,
  CALISTHENICS_2027_TEMPLATE_ID,
  mergeCalisthenicsChallenge,
  sanitizeCalisthenicsChallenge,
} from '../utils/trainingPlan2027';

export const STORAGE_KEY = 'eunoia_os_v1';
export const LEGACY_STORAGE_KEYS = [
  'eunoia_os_v1',
  'kinetic_fitness_app_v3',
  'kinetic_fitness_app_v2',
  'kinetic_fitness_app_v1',
  'kinetic_fitness_app',
];

/**
 * Merges system default library items non-destructively into the user's library:
 * - Preserves all user-created items (custom foods, custom exercises, custom templates).
 * - Preserves any user modifications to existing items.
 * - Appends any newly introduced system default items that the user doesn't already have.
 */
export function mergeLibraries<
  T extends {
    id: string;
    name: string;
    aliases?: string[];
    isBodyweightAssisted?: boolean;
    assistanceMode?: 'bodyweight_minus_load';
  },
>(userItems: T[] | undefined, defaultItems: T[]): T[] {
  if (!userItems || !Array.isArray(userItems) || userItems.length === 0) {
    return [...defaultItems];
  }

  const defaultMap = new Map(defaultItems.map((item) => [item.id, item]));
  const existingIds = new Set(userItems.map((item) => item.id));
  const existingNames = new Set(userItems.map((item) => item.name.trim().toLowerCase()));

  // For existing items that match a system default, sync system aliases, assisted flags,
  // and unmodified food portion defaults so library updates propagate cleanly.
  const syncedUserItems = userItems.map((userItem) => {
    const sysDefault = defaultMap.get(userItem.id);
    if (sysDefault) {
      const hasAliases = Boolean(sysDefault.aliases && sysDefault.aliases.length > 0);
      const hasAssisted =
        sysDefault.isBodyweightAssisted !== undefined || sysDefault.assistanceMode !== undefined;
      const isUnmodifiedSystemFood =
        'calories' in sysDefault &&
        'servingSize' in sysDefault &&
        userItem.name === sysDefault.name &&
        (userItem as any).source === (sysDefault as any).source;
      if (hasAliases || hasAssisted || isUnmodifiedSystemFood) {
        return {
          ...userItem,
          ...(isUnmodifiedSystemFood
            ? {
                servingSize: (sysDefault as any).servingSize,
                servingUnit: (sysDefault as any).servingUnit,
                calories: (sysDefault as any).calories,
                protein: (sysDefault as any).protein,
                carbs: (sysDefault as any).carbs,
                fat: (sysDefault as any).fat,
                ...((sysDefault as any).fiber !== undefined
                  ? { fiber: (sysDefault as any).fiber }
                  : {}),
              }
            : {}),
          ...(hasAliases ? { aliases: sysDefault.aliases } : {}),
          ...(sysDefault.isBodyweightAssisted !== undefined
            ? { isBodyweightAssisted: sysDefault.isBodyweightAssisted }
            : {}),
          ...(sysDefault.assistanceMode !== undefined
            ? { assistanceMode: sysDefault.assistanceMode }
            : {}),
        };
      }
    }
    return userItem;
  });

  const newDefaultsToAdd = defaultItems.filter(
    (item) => !existingIds.has(item.id) && !existingNames.has(item.name.trim().toLowerCase())
  );

  return [...syncedUserItems, ...newDefaultsToAdd];
}

export interface SyncMeta {
  activeFastClearedAt?: string;
  activeWorkoutClearedAt?: string;
  deletedTemplateIds?: string[];
}

export interface FitnessState {
  profile: UserProfile;
  weights: WeightRecord[];
  loggedFoods: LoggedFood[];
  foodLibrary: FoodItem[];
  exercises: ExerciseDefinition[];
  templates: WorkoutTemplate[];
  completedWorkouts: CompletedWorkout[];
  cardioSessions: CardioSession[];
  activeWorkout: ActiveWorkoutSession | null;
  reviews: WeeklyReviewRecord[];
  waterMlToday: number;
  hydrationLogs: Record<string, number>;
  weeklySchedule: WeeklyRoutineDay[];

  // Eunoia Flourishing System
  goals: LifeGoal[];
  projects: LifeProject[];
  tasks: LifeTask[];
  habits: EunoiaHabit[];
  frictionInterventions: FrictionIntervention[];
  sleepRecords: SleepRecord[];
  reflections: ReflectionEntry[];
  relationships: RelationshipTouchpoint[];
  learningItems: LearningItem[];

  // Intermittent Fasting
  fastingConfig: FastingConfig;
  activeFast: ActiveFastSession | null;
  fastingLogs: FastingLogRecord[];

  // Eunoia v3.2: Medications & Offline Verified Insights
  medications: MedicationItem[];
  correlationInsights: VerifiedCorrelationInsight[];
  calisthenicsChallenge: CalisthenicsChallengeState;
  syncMeta: SyncMeta;
}

export interface FitnessContextType {
  state: FitnessState;
  updateProfile: (updater: Partial<UserProfile> | ((prev: UserProfile) => UserProfile)) => void;
  setDailyIntention: (intention: string) => void;
  addWeightRecord: (record: WeightRecord) => void;
  addLoggedFood: (food: LoggedFood) => void;
  updateLoggedFood: (food: LoggedFood) => void;
  removeLoggedFood: (id: string) => void;
  duplicateLoggedFood: (id: string) => void;
  addFoodToLibrary: (food: FoodItem) => void;
  toggleFoodFavorite: (id: string) => void;
  addWater: (ml: number, date?: string) => void;
  getWaterForDate: (date: string) => number;
  updateWeeklyScheduleDay: (dayIndex: number, updater: Partial<WeeklyRoutineDay>) => void;
  getScheduledDayForDate: (date?: Date | string) => WeeklyRoutineDay;
  startWorkout: (templateId?: string, options?: { expressOnly?: boolean }) => void;
  updateActiveWorkout: (workout: ActiveWorkoutSession | null) => void;
  finishActiveWorkout: (notes?: string, durationOverrideSeconds?: number) => CompletedWorkout | null;
  cancelActiveWorkout: () => void;
  saveWorkoutTemplate: (template: WorkoutTemplate) => void;
  deleteWorkoutTemplate: (id: string) => void;
  applyPlan2027: () => void;
  setCalisthenicsManualWeek: (week: number | null) => void;
  setCalisthenicsSplitMode: (mode: CalisthenicsSplitMode) => void;
  setCalisthenicsExerciseReps: (
    date: string,
    exerciseId: string,
    reps: number,
    weekNumber: number
  ) => void;
  updateCalisthenicsExerciseConfig: (exerciseId: string, name: string, cue: string) => void;
  completeCalisthenicsChallengeDay: (date: string, weekNumber: number) => CompletedWorkout;
  addCardioSession: (session: CardioSession) => void;
  removeCardioSession: (id: string) => void;
  importHealthBatch: (batch: {
    cardio?: CardioSession[];
    workouts?: CompletedWorkout[];
    weights?: WeightRecord[];
    sleep?: SleepRecord[];
  }) => { addedCardio: number; addedWorkouts: number; addedWeights: number; addedSleep: number };
  resolveReview: (
    reviewId: string,
    decision: 'accepted' | 'rejected',
    customTarget?: number
  ) => void;
  resetAllData: () => void;
  loadDemoData: () => void;
  clearAllHistory: () => void;
  replaceFitnessState: (newState: FitnessState) => void;
  mergeCloudState: (cloudState: Partial<FitnessState>) => void;
  exportAllJson: () => void;
  importAllJson: (payload: string) => { ok: boolean; error?: string };
  exportCsv: (type: 'weights' | 'foods' | 'workouts' | 'cardio' | 'fasting') => void;

  // Eunoia Domain Operations
  addGoal: (goal: LifeGoal) => void;
  updateGoal: (goal: LifeGoal) => void;
  deleteGoal: (id: string) => void;
  addProject: (project: LifeProject) => void;
  updateProject: (project: LifeProject) => void;
  deleteProject: (id: string) => void;
  addTask: (task: LifeTask) => void;
  toggleTaskCompleted: (id: string) => void;
  updateTask: (task: LifeTask) => void;
  deleteTask: (id: string) => void;
  addHabit: (habit: EunoiaHabit) => void;
  toggleHabitDate: (id: string, dateStr?: string) => void;
  updateHabit: (habit: EunoiaHabit) => void;
  deleteHabit: (id: string) => void;
  addFrictionIntervention: (intervention: FrictionIntervention) => void;
  updateFrictionIntervention: (intervention: FrictionIntervention) => void;
  deleteFrictionIntervention: (id: string) => void;
  addSleepRecord: (record: SleepRecord) => void;
  deleteSleepRecord: (id: string) => void;
  addReflectionEntry: (entry: ReflectionEntry) => void;
  deleteReflectionEntry: (id: string) => void;
  addRelationshipTouchpoint: (touchpoint: RelationshipTouchpoint) => void;
  updateRelationshipTouchpoint: (touchpoint: RelationshipTouchpoint) => void;
  logRelationshipContact: (id: string, dateStr?: string) => void;
  deleteRelationshipTouchpoint: (id: string) => void;
  addLearningItem: (item: LearningItem) => void;
  updateLearningItem: (item: LearningItem) => void;
  deleteLearningItem: (id: string) => void;

  // Intermittent Fasting Operations
  updateFastingConfig: (config: Partial<FastingConfig>) => void;
  startFast: (opts?: {
    protocol?: FastingProtocolId;
    fastingHours?: number;
    eatingHours?: number;
    startedAt?: string;
    notes?: string;
  }) => void;
  updateActiveFastStart: (startedAtIso: string) => void;
  endFast: (endedAtIso?: string, notes?: string) => FastingLogRecord | null;
  cancelActiveFast: () => void;
  deleteFastingLog: (id: string) => void;

  // Eunoia v3.2: Wearable Linking, Medications & Verified Insights
  linkWorkoutSessions: (primaryId: string, duplicateId: string) => void;
  unlinkWorkoutSession: (id: string) => void;
  linkCardioSessions: (primaryId: string, duplicateId: string) => void;
  unlinkCardioSession: (id: string) => void;
  addMedication: (med: MedicationItem) => void;
  updateMedication: (med: MedicationItem) => void;
  deleteMedication: (id: string) => void;
  cycleMedicationLog: (id: string, dateStr?: string) => void;
  setCorrelationInsights: (insights: VerifiedCorrelationInsight[]) => void;
}

const FitnessContext = createContext<FitnessContextType | null>(null);

type IdListKey = {
  [K in keyof FitnessState]: FitnessState[K] extends Array<{ id: string }> ? K : never;
}[keyof FitnessState];

function makeListCrud<K extends IdListKey>(
  key: K,
  setState: React.Dispatch<React.SetStateAction<FitnessState>>
) {
  type Item = FitnessState[K][number];
  return {
    add: (item: Item) =>
      setState((prev) => ({ ...prev, [key]: [item, ...(prev[key] as Item[])] })),
    update: (item: Item) =>
      setState((prev) => ({
        ...prev,
        [key]: (prev[key] as Item[]).map((x) => (x.id === item.id ? item : x)),
      })),
    remove: (id: string) =>
      setState((prev) => ({
        ...prev,
        [key]: (prev[key] as Item[]).filter((x) => x.id !== id),
      })),
  };
}

/**
 * Normalizes a partial or legacy FitnessState into a complete, non-destructively migrated state.
 * Empty arrays (`[]`) are preserved verbatim so user-cleared domains do not resurrect starter defaults.
 */
export function normalizeFitnessState(partial?: Partial<FitnessState> | null): FitnessState {
  const todayStr = getLocalDateString();
  const baseProfile: UserProfile = {
    ...initialProfile,
    ...(partial?.profile ?? {}),
    theme: partial?.profile?.theme || getPreferredTheme(),
    targets: {
      ...initialProfile.targets,
      ...(partial?.profile?.targets ?? {}),
    },
    ...(initialProfile.macroCycling || partial?.profile?.macroCycling
      ? {
          macroCycling: {
            enabled: false,
            trainingDaysOffsetCalories: 0,
            restDaysOffsetCalories: 0,
            ...(initialProfile.macroCycling ?? {}),
            ...(partial?.profile?.macroCycling ?? {}),
          },
        }
      : {}),
  };
  if (baseProfile.dailyIntention && !baseProfile.dailyIntentionDate) {
    baseProfile.dailyIntentionDate = todayStr;
  }
  const fallbackWater = typeof partial?.waterMlToday === 'number' ? partial.waterMlToday : 0;
  const hydrationLogs =
    partial?.hydrationLogs && typeof partial.hydrationLogs === 'object'
      ? partial.hydrationLogs
      : { [todayStr]: fallbackWater };
  const waterMlToday = hydrationLogs[todayStr] ?? fallbackWater;

  return {
    profile: baseProfile,
    weights: Array.isArray(partial?.weights) ? partial.weights : [],
    loggedFoods: Array.isArray(partial?.loggedFoods) ? partial.loggedFoods : [],
    foodLibrary: mergeLibraries(partial?.foodLibrary, mockFoodLibrary),
    exercises: mergeLibraries(partial?.exercises, mockExercises),
    templates: Array.isArray(partial?.templates)
      ? partial.templates
          .filter((t): t is WorkoutTemplate => Boolean(t && typeof t === 'object' && typeof t.id === 'string'))
          .map((t) => ({
            ...t,
            name: typeof t.name === 'string' && t.name.trim() ? t.name : 'Workout',
            exercises: Array.isArray(t.exercises) ? t.exercises : [],
          }))
      : mockTemplates,
    completedWorkouts: Array.isArray(partial?.completedWorkouts) ? partial.completedWorkouts : [],
    cardioSessions: Array.isArray(partial?.cardioSessions) ? partial.cardioSessions : [],
    activeWorkout: sanitizeLoadedActiveWorkout(partial?.activeWorkout).session,
    reviews: Array.isArray(partial?.reviews) ? partial.reviews : [],
    waterMlToday,
    hydrationLogs,
    weeklySchedule: Array.isArray(partial?.weeklySchedule) ? partial.weeklySchedule : defaultWeeklySchedule,
    goals: Array.isArray(partial?.goals) ? partial.goals : defaultStarterGoals,
    projects: Array.isArray(partial?.projects) ? partial.projects : defaultStarterProjects,
    tasks: Array.isArray(partial?.tasks) ? partial.tasks : defaultStarterTasks,
    habits: Array.isArray(partial?.habits) ? partial.habits : defaultStarterHabits,
    frictionInterventions: Array.isArray(partial?.frictionInterventions)
      ? partial.frictionInterventions
      : defaultStarterFrictionInterventions,
    sleepRecords: Array.isArray(partial?.sleepRecords) ? partial.sleepRecords : [],
    reflections: Array.isArray(partial?.reflections) ? partial.reflections : [],
    relationships: Array.isArray(partial?.relationships) ? partial.relationships : defaultStarterRelationships,
    learningItems: Array.isArray(partial?.learningItems) ? partial.learningItems : defaultStarterLearning,
    fastingConfig: sanitizeFastingConfig(partial?.fastingConfig),
    activeFast: sanitizeActiveFast(partial?.activeFast),
    fastingLogs: sanitizeFastingLogs(partial?.fastingLogs),
    medications: Array.isArray(partial?.medications) ? partial.medications : [],
    correlationInsights: Array.isArray(partial?.correlationInsights) ? partial.correlationInsights : [],
    calisthenicsChallenge: sanitizeCalisthenicsChallenge(partial?.calisthenicsChallenge),
    syncMeta:
      partial?.syncMeta && typeof partial.syncMeta === 'object'
        ? {
            ...(typeof partial.syncMeta.activeFastClearedAt === 'string'
              ? { activeFastClearedAt: partial.syncMeta.activeFastClearedAt }
              : {}),
            ...(typeof partial.syncMeta.activeWorkoutClearedAt === 'string'
              ? { activeWorkoutClearedAt: partial.syncMeta.activeWorkoutClearedAt }
              : {}),
            ...(Array.isArray(partial.syncMeta.deletedTemplateIds)
              ? {
                  deletedTemplateIds: Array.from(
                    new Set(partial.syncMeta.deletedTemplateIds.filter((id) => typeof id === 'string' && id))
                  ).slice(-200),
                }
              : {}),
          }
        : {},
  };
}

function loadInitialFitnessState(): FitnessState {
  try {
    let raw: string | null = null;
    let foundKey: string | null = null;

    for (const key of LEGACY_STORAGE_KEYS) {
      const data = localStorage.getItem(key);
      if (data) {
        raw = data;
        foundKey = key;
        break;
      }
    }

    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.profile && Array.isArray(parsed.weights)) {
        const migratedState = normalizeFitnessState(parsed);

        // If data was loaded from a legacy key, migrate to the current key
        if (foundKey && foundKey !== STORAGE_KEY) {
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(migratedState));
          } catch (e) {
            console.warn('Failed writing migrated state to STORAGE_KEY', e);
          }
        }

        return migratedState;
      }
    }
  } catch (e) {
    console.warn('Could not parse saved fitness state from localStorage', e);
  }

  // CLEAN INITIAL STATE: Real user first-run with zero artificial mock history
  const freshState = normalizeFitnessState();

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(freshState));
  } catch {
    // fallback
  }

  return freshState;
}

export interface HealthBatchInput {
  cardio?: CardioSession[];
  workouts?: CompletedWorkout[];
  weights?: WeightRecord[];
  sleep?: SleepRecord[];
}

export function mergeHealthBatchIntoState(
  prev: FitnessState,
  batch: HealthBatchInput
): {
  nextState: FitnessState;
  addedCardio: number;
  addedWorkouts: number;
  addedWeights: number;
  addedSleep: number;
} {
  const cardioMap = new Map(prev.cardioSessions.map((c) => [c.id, c]));
  const newCardio: CardioSession[] = [];
  let enrichedCardioCount = 0;
  for (const c of batch.cardio || []) {
    const existing = cardioMap.get(c.id);
    if (!existing) {
      cardioMap.set(c.id, c);
      newCardio.push(c);
    } else {
      // Enrich previously synced session with newly arrived .FIT physiology fields without overwriting user edits
      const hrrBetter =
        c.hrr &&
        (!existing.hrr ||
          (existing.hrr.confidence === 'low' && c.hrr.confidence !== 'low') ||
          (existing.hrr.hrr60Bpm === undefined && c.hrr.hrr60Bpm !== undefined));
      const needsEnrich =
        (!existing.zoneBreakdown?.length && Boolean(c.zoneBreakdown?.length)) ||
        (!existing.hrZoneBounds?.length && Boolean(c.hrZoneBounds?.length)) ||
        (existing.aerobicDecouplingPct === undefined && c.aerobicDecouplingPct !== undefined) ||
        (existing.efficiencyFactor === undefined && c.efficiencyFactor !== undefined) ||
        (existing.best20MinPaceSecPerKm === undefined && c.best20MinPaceSecPerKm !== undefined) ||
        (existing.best30MinPaceSecPerKm === undefined && c.best30MinPaceSecPerKm !== undefined) ||
        (existing.maxHeartRateBpm === undefined && c.maxHeartRateBpm !== undefined) ||
        (existing.avgCadenceSpm === undefined && c.avgCadenceSpm !== undefined) ||
        (existing.avgPowerWatts === undefined && c.avgPowerWatts !== undefined) ||
        (existing.trainingEffectAerobic === undefined && c.trainingEffectAerobic !== undefined) ||
        (!existing.laps?.length && Boolean(c.laps?.length)) ||
        Boolean(hrrBetter);
      if (needsEnrich) {
        cardioMap.set(c.id, {
          ...c,
          ...existing,
          maxHeartRateBpm: existing.maxHeartRateBpm ?? c.maxHeartRateBpm,
          avgCadenceSpm: existing.avgCadenceSpm ?? c.avgCadenceSpm,
          avgPowerWatts: existing.avgPowerWatts ?? c.avgPowerWatts,
          zoneBreakdown: existing.zoneBreakdown?.length ? existing.zoneBreakdown : c.zoneBreakdown,
          hrZoneBounds: existing.hrZoneBounds?.length ? existing.hrZoneBounds : c.hrZoneBounds,
          aerobicDecouplingPct: existing.aerobicDecouplingPct ?? c.aerobicDecouplingPct,
          efficiencyFactor: existing.efficiencyFactor ?? c.efficiencyFactor,
          trainingEffectAerobic: existing.trainingEffectAerobic ?? c.trainingEffectAerobic,
          trainingEffectAnaerobic: existing.trainingEffectAnaerobic ?? c.trainingEffectAnaerobic,
          avgVerticalOscillationMm: existing.avgVerticalOscillationMm ?? c.avgVerticalOscillationMm,
          avgGroundContactTimeMs: existing.avgGroundContactTimeMs ?? c.avgGroundContactTimeMs,
          avgStrideLengthCm: existing.avgStrideLengthCm ?? c.avgStrideLengthCm,
          best20MinPaceSecPerKm: existing.best20MinPaceSecPerKm ?? c.best20MinPaceSecPerKm,
          best20MinHrBpm: existing.best20MinHrBpm ?? c.best20MinHrBpm,
          best30MinPaceSecPerKm: existing.best30MinPaceSecPerKm ?? c.best30MinPaceSecPerKm,
          best30MinHrBpm: existing.best30MinHrBpm ?? c.best30MinHrBpm,
          hrr: hrrBetter ? c.hrr : existing.hrr,
          laps: existing.laps?.length ? existing.laps : c.laps,
        });
        enrichedCardioCount++;
      }
    }
  }

  const workoutMap = new Map(prev.completedWorkouts.map((w) => [w.id, w]));
  const newWorkouts: CompletedWorkout[] = [];
  let enrichedWorkoutCount = 0;
  for (const w of batch.workouts || []) {
    const existing = workoutMap.get(w.id);
    if (!existing) {
      workoutMap.set(w.id, w);
      newWorkouts.push(w);
    } else {
      const hrrBetter =
        w.hrr &&
        (!existing.hrr || (existing.hrr.confidence === 'low' && w.hrr.confidence !== 'low'));
      const needsEnrich =
        (existing.maxHeartRateBpm === undefined && w.maxHeartRateBpm !== undefined) ||
        (existing.activeTimeSeconds === undefined && w.activeTimeSeconds !== undefined) ||
        (existing.restTimeSeconds === undefined && w.restTimeSeconds !== undefined) ||
        (existing.avgRestSeconds === undefined && w.avgRestSeconds !== undefined) ||
        (!existing.garminSetsSummary?.length && Boolean(w.garminSetsSummary?.length)) ||
        Boolean(hrrBetter);
      if (needsEnrich) {
        workoutMap.set(w.id, {
          ...w,
          ...existing,
          maxHeartRateBpm: existing.maxHeartRateBpm ?? w.maxHeartRateBpm,
          hrr: hrrBetter ? w.hrr : existing.hrr,
          activeTimeSeconds: existing.activeTimeSeconds ?? w.activeTimeSeconds,
          restTimeSeconds: existing.restTimeSeconds ?? w.restTimeSeconds,
          avgRestSeconds: existing.avgRestSeconds ?? w.avgRestSeconds,
          garminSetsSummary: existing.garminSetsSummary?.length ? existing.garminSetsSummary : w.garminSetsSummary,
        });
        enrichedWorkoutCount++;
      }
    }
  }

  const weightMap = new Map(prev.weights.map((w) => [w.date.slice(0, 10), w]));
  let addedWeights = 0;
  for (const w of batch.weights || []) {
    const dateKey = typeof w.date === 'string' ? w.date.slice(0, 10) : w.date;
    const normalizedW = { ...w, date: dateKey };
    const existing = weightMap.get(dateKey);
    if (!existing) {
      weightMap.set(dateKey, normalizedW);
      addedWeights++;
    } else {
      // Never overwrite a user's manual weigh-in with an automated wearable sync on the same day
      const existingIsImported =
        typeof existing.notes === 'string' &&
        (existing.notes.startsWith('Imported from') || existing.notes === 'Garmin Personal API');
      const incomingIsImported =
        typeof normalizedW.notes === 'string' &&
        (normalizedW.notes.startsWith('Imported from') || normalizedW.notes === 'Garmin Personal API');
      if (!existingIsImported && incomingIsImported) {
        continue;
      }
      if (
        existing.weightKg !== normalizedW.weightKg ||
        (normalizedW.bodyFatPct !== undefined && existing.bodyFatPct !== normalizedW.bodyFatPct)
      ) {
        weightMap.set(dateKey, {
          ...existing,
          ...normalizedW,
          waistCm: normalizedW.waistCm ?? existing.waistCm,
        });
        addedWeights++;
      }
    }
  }

  const existingSleepDates = new Set((prev.sleepRecords || []).map((s) => s.date));
  const existingSleepIds = new Set((prev.sleepRecords || []).map((s) => s.id));
  const newSleep: SleepRecord[] = [];
  for (const s of batch.sleep || []) {
    if (!existingSleepDates.has(s.date) && !existingSleepIds.has(s.id)) {
      existingSleepDates.add(s.date);
      existingSleepIds.add(s.id);
      newSleep.push(s);
    }
  }

  if (
    newCardio.length === 0 &&
    enrichedCardioCount === 0 &&
    newWorkouts.length === 0 &&
    enrichedWorkoutCount === 0 &&
    addedWeights === 0 &&
    newSleep.length === 0
  ) {
    return {
      nextState: prev,
      addedCardio: 0,
      addedWorkouts: 0,
      addedWeights: 0,
      addedSleep: 0,
    };
  }

  const sortedWeights = Array.from(weightMap.values()).sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  // Safeguard against localStorage quota exhaustion (keep top recent 500 records in state, while IndexedDB has all)
  const mergedWorkouts = Array.from(workoutMap.values())
    .sort((a, b) => b.startTime.localeCompare(a.startTime))
    .slice(0, 500);
  const mergedCardio = Array.from(cardioMap.values())
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 500);
  const mergedSleep = [...newSleep, ...(prev.sleepRecords || [])]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 500);

  return {
    nextState: {
      ...prev,
      cardioSessions: mergedCardio,
      completedWorkouts: mergedWorkouts,
      weights: sortedWeights,
      sleepRecords: mergedSleep,
    },
    addedCardio: newCardio.length,
    addedWorkouts: newWorkouts.length,
    addedWeights,
    addedSleep: newSleep.length,
  };
}

/**
 * Non-destructive union merge of local state and Firestore cloud snapshot.
 * Guarantees locally entered weigh-ins, completed workouts, logged foods, habits,
 * and active sessions are NEVER wiped out by cloud hydration.
 */
export function mergeCloudFitnessState(
  localState: FitnessState,
  cloudPartial?: Partial<FitnessState> | null
): FitnessState {
  if (!cloudPartial || !cloudPartial.profile) return localState;
  const cloud = normalizeFitnessState(cloudPartial);

  const unionById = <T extends { id: string }>(localArr: T[], cloudArr: T[]): T[] => {
    const map = new Map<string, T>();
    for (const item of cloudArr) map.set(item.id, item);
    for (const item of localArr) map.set(item.id, item);
    return Array.from(map.values());
  };

  // Weights: union by YYYY-MM-DD; local wins on same date so manual weigh-ins never vanish
  const weightMap = new Map<string, WeightRecord>();
  for (const w of cloud.weights) {
    const key = typeof w.date === 'string' ? w.date.slice(0, 10) : w.date;
    weightMap.set(key, { ...w, date: key });
  }
  for (const w of localState.weights) {
    const key = typeof w.date === 'string' ? w.date.slice(0, 10) : w.date;
    const prev = weightMap.get(key);
    weightMap.set(key, {
      ...(prev ?? {}),
      ...w,
      date: key,
      waistCm: w.waistCm ?? prev?.waistCm,
      bodyFatPct: w.bodyFatPct ?? prev?.bodyFatPct,
    });
  }
  const mergedWeights = Array.from(weightMap.values()).sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  // Sleep: union by date
  const sleepByDate = new Map<string, SleepRecord>();
  for (const s of cloud.sleepRecords) sleepByDate.set(s.date, s);
  for (const s of localState.sleepRecords) sleepByDate.set(s.date, s);
  const mergedSleep = Array.from(sleepByDate.values()).sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  // Hydration: max ml per day
  const mergedHydration: Record<string, number> = { ...cloud.hydrationLogs };
  for (const [day, ml] of Object.entries(localState.hydrationLogs || {})) {
    mergedHydration[day] = Math.max(ml || 0, mergedHydration[day] || 0);
  }
  const todayStr = getLocalDateString();
  const mergedWaterToday =
    mergedHydration[todayStr] ?? Math.max(localState.waterMlToday || 0, cloud.waterMlToday || 0);

  // Habits: union by id + merge completedDates
  const habitMap = new Map<string, EunoiaHabit>();
  for (const h of cloud.habits) habitMap.set(h.id, h);
  for (const h of localState.habits) {
    const cloudH = habitMap.get(h.id);
    if (cloudH) {
      habitMap.set(h.id, {
        ...h,
        completedDates: Array.from(new Set([...cloudH.completedDates, ...h.completedDates])).sort(),
      });
    } else {
      habitMap.set(h.id, h);
    }
  }

  const localIsFresh =
    localState.weights.length === 0 &&
    localState.loggedFoods.length === 0 &&
    localState.completedWorkouts.length === 0;
  const mergedProfile: UserProfile = localIsFresh
    ? {
        ...cloud.profile,
        geminiApiKey: localState.profile.geminiApiKey || cloud.profile.geminiApiKey,
        aiBaseUrl: localState.profile.aiBaseUrl || cloud.profile.aiBaseUrl,
        aiApiKey: localState.profile.aiApiKey || cloud.profile.aiApiKey,
        aiModel: localState.profile.aiModel || cloud.profile.aiModel,
      }
    : {
        ...cloud.profile,
        ...localState.profile,
        targets: {
          ...cloud.profile.targets,
          ...localState.profile.targets,
        },
        geminiApiKey: localState.profile.geminiApiKey || cloud.profile.geminiApiKey,
        aiBaseUrl: localState.profile.aiBaseUrl || cloud.profile.aiBaseUrl,
        aiApiKey: localState.profile.aiApiKey || cloud.profile.aiApiKey,
        aiModel: localState.profile.aiModel || cloud.profile.aiModel,
      };

  const mergedFastingLogs = unionById(localState.fastingLogs, cloud.fastingLogs).sort(
    (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
  );
  const mergedCompletedWorkouts = unionById(localState.completedWorkouts, cloud.completedWorkouts).sort(
    (a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
  );

  // Merge sync tombstones: keep latest clear timestamps + union deletedTemplateIds
  const maxIso = (a?: string, b?: string): string | undefined => {
    const ta = a ? Date.parse(a) : NaN;
    const tb = b ? Date.parse(b) : NaN;
    if (Number.isFinite(ta) && Number.isFinite(tb)) return ta >= tb ? a : b;
    if (Number.isFinite(ta)) return a;
    if (Number.isFinite(tb)) return b;
    return undefined;
  };
  const deletedTemplateIds = Array.from(
    new Set([
      ...(localState.syncMeta?.deletedTemplateIds || []),
      ...(cloud.syncMeta?.deletedTemplateIds || []),
    ])
  ).slice(-200);
  const deletedTemplateSet = new Set(deletedTemplateIds);
  const activeFastClearedAt = maxIso(
    localState.syncMeta?.activeFastClearedAt,
    cloud.syncMeta?.activeFastClearedAt
  );
  const activeWorkoutClearedAt = maxIso(
    localState.syncMeta?.activeWorkoutClearedAt,
    cloud.syncMeta?.activeWorkoutClearedAt
  );

  // Prevent zombie activeFast resurrection (match by startedAt ±5s because fast-* !== flog-*)
  const isFastResolved = (candidate: ActiveFastSession | null | undefined): boolean => {
    if (!candidate) return true;
    const startMs = Date.parse(candidate.startedAt);
    if (!Number.isFinite(startMs)) return true;
    if (activeFastClearedAt && Date.parse(activeFastClearedAt) >= startMs) return true;
    return mergedFastingLogs.some((log) => {
      const logStartMs = Date.parse(log.startedAt);
      return Number.isFinite(logStartMs) && Math.abs(logStartMs - startMs) <= 5000;
    });
  };
  const fastCandidates = [localState.activeFast, cloud.activeFast].filter(
    (f): f is ActiveFastSession => Boolean(f) && !isFastResolved(f)
  );
  fastCandidates.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  const mergedActiveFast = fastCandidates[0] || null;

  // Prevent zombie activeWorkout resurrection (match by startTime ±5s or cleared tombstone)
  const isWorkoutResolved = (candidate: ActiveWorkoutSession | null | undefined): boolean => {
    if (!candidate) return true;
    const startMs = Date.parse(candidate.startTime);
    if (!Number.isFinite(startMs)) return true;
    if (activeWorkoutClearedAt && Date.parse(activeWorkoutClearedAt) >= startMs) return true;
    return mergedCompletedWorkouts.some((cw) => {
      const cwStartMs = Date.parse(cw.startTime);
      return Number.isFinite(cwStartMs) && Math.abs(cwStartMs - startMs) <= 5000;
    });
  };
  const workoutCandidates = [localState.activeWorkout, cloud.activeWorkout].filter(
    (w): w is ActiveWorkoutSession => Boolean(w) && !isWorkoutResolved(w)
  );
  workoutCandidates.sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime));
  const mergedActiveWorkout = workoutCandidates[0] || null;

  const mergedTemplates = unionById(localState.templates, cloud.templates).filter(
    (t) => !deletedTemplateSet.has(t.id)
  );

  return normalizeFitnessState({
    ...cloud,
    ...localState,
    profile: mergedProfile,
    weights: mergedWeights,
    loggedFoods: unionById(localState.loggedFoods, cloud.loggedFoods).sort(
      (a, b) => new Date(b.loggedAt).getTime() - new Date(a.loggedAt).getTime()
    ),
    completedWorkouts: mergedCompletedWorkouts,
    cardioSessions: unionById(localState.cardioSessions, cloud.cardioSessions).sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    ),
    sleepRecords: mergedSleep,
    reflections: unionById(localState.reflections, cloud.reflections).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    ),
    fastingLogs: mergedFastingLogs,
    templates: mergedTemplates,
    habits: Array.from(habitMap.values()),
    foodLibrary: mergeLibraries(localState.foodLibrary, cloud.foodLibrary),
    exercises: mergeLibraries(localState.exercises, cloud.exercises),
    hydrationLogs: mergedHydration,
    waterMlToday: mergedWaterToday,
    activeWorkout: mergedActiveWorkout,
    activeFast: mergedActiveFast,
    calisthenicsChallenge: mergeCalisthenicsChallenge(
      localState.calisthenicsChallenge,
      cloud.calisthenicsChallenge
    ),
    syncMeta: {
      ...(activeFastClearedAt ? { activeFastClearedAt } : {}),
      ...(activeWorkoutClearedAt ? { activeWorkoutClearedAt } : {}),
      ...(deletedTemplateIds.length > 0 ? { deletedTemplateIds } : {}),
    },
  });
}

export function FitnessProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<FitnessState>(loadInitialFitnessState);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Keep waterMlToday in sync when the calendar day rolls over while the app is open
  useEffect(() => {
    const syncDay = () => {
      const today = getLocalDateString();
      setState((prev) => {
        const logs = prev.hydrationLogs || {};
        if (logs[today] === undefined) {
          // new day: start at 0
          return { ...prev, hydrationLogs: { ...logs, [today]: 0 }, waterMlToday: 0 };
        }
        if (prev.waterMlToday !== logs[today]) {
          return { ...prev, waterMlToday: logs[today] };
        }
        return prev;
      });
    };
    const id = setInterval(syncDay, 60000);
    return () => clearInterval(id);
  }, []);

  const persistTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFirstMountRef = useRef(true);

  const flushStorage = useCallback(() => {
    if (persistTimeoutRef.current !== null) {
      clearTimeout(persistTimeoutRef.current);
      persistTimeoutRef.current = null;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stateRef.current));
    } catch (e) {
      console.warn('Failed caching to localStorage:', e);
    }
  }, []);

  // Debounced persist of state changes to localStorage
  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    if (persistTimeoutRef.current !== null) {
      clearTimeout(persistTimeoutRef.current);
    }
    persistTimeoutRef.current = setTimeout(flushStorage, 250);
  }, [state, flushStorage]);

  const writeStorageImmediate = useCallback((next: FitnessState) => {
    stateRef.current = next;
    if (persistTimeoutRef.current !== null) {
      clearTimeout(persistTimeoutRef.current);
      persistTimeoutRef.current = null;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (e) {
      console.warn('Failed caching to localStorage:', e);
    }
  }, []);

  // Flush pending localStorage writes on unload, pagehide (iOS Safari), or backgrounding
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushStorage();
      }
    };
    window.addEventListener('beforeunload', flushStorage);
    window.addEventListener('pagehide', flushStorage);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', flushStorage);
      window.removeEventListener('pagehide', flushStorage);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      flushStorage();
    };
  }, [flushStorage]);

  const updateProfile = (updater: Partial<UserProfile> | ((prev: UserProfile) => UserProfile)) => {
    setState((prev) => {
      const nextProfile = typeof updater === 'function' ? updater(prev.profile) : { ...prev.profile, ...updater };
      return { ...prev, profile: nextProfile };
    });
  };

  const addWeightRecord = (record: WeightRecord) => {
    const normalizedRecord: WeightRecord = {
      ...record,
      date: typeof record.date === 'string' ? record.date.slice(0, 10) : record.date,
    };
    setState((prev) => {
      const filtered = prev.weights.filter((w) => w.date.slice(0, 10) !== normalizedRecord.date);
      const sortedWeights = [...filtered, normalizedRecord].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      );
      const latestWeight = sortedWeights[sortedWeights.length - 1];
      const next: FitnessState = {
        ...prev,
        weights: sortedWeights,
        profile:
          latestWeight && latestWeight.weightKg > 0
            ? { ...prev.profile, weightKg: latestWeight.weightKg }
            : prev.profile,
      };
      writeStorageImmediate(next);
      return next;
    });
  };

  const loggedFoodsCrud = makeListCrud('loggedFoods', setState);
  const addLoggedFood = loggedFoodsCrud.add;
  const updateLoggedFood = loggedFoodsCrud.update;
  const removeLoggedFood = loggedFoodsCrud.remove;

  const duplicateLoggedFood = (id: string) => {
    setState((prev) => {
      const item = prev.loggedFoods.find((f) => f.id === id);
      if (!item) return prev;
      const copy: LoggedFood = {
        ...item,
        id: `food-dup-${Date.now()}`,
        loggedAt: new Date().toISOString(),
      };
      return { ...prev, loggedFoods: [copy, ...prev.loggedFoods] };
    });
  };

  const addFoodToLibrary = (food: FoodItem) => {
    setState((prev) => ({
      ...prev,
      foodLibrary: [food, ...prev.foodLibrary],
    }));
  };

  const toggleFoodFavorite = (id: string) => {
    setState((prev) => ({
      ...prev,
      foodLibrary: prev.foodLibrary.map((f) =>
        f.id === id ? { ...f, isFavorite: !f.isFavorite } : f
      ),
    }));
  };

  const addWater = (ml: number, date?: string) => {
    const targetDate = date || getLocalDateString();
    setState((prev) => {
      const logs = prev.hydrationLogs || {};
      const current = logs[targetDate] || 0;
      const nextAmount = Math.max(0, current + ml);
      const nextLogs = { ...logs, [targetDate]: nextAmount };
      return {
        ...prev,
        hydrationLogs: nextLogs,
        waterMlToday: targetDate === getLocalDateString() ? nextAmount : prev.waterMlToday,
      };
    });
  };

  const getWaterForDate = (date: string): number => {
    return state.hydrationLogs?.[date] ?? (date === getLocalDateString() ? state.waterMlToday : 0);
  };

  const updateWeeklyScheduleDay = (dayIndex: number, updater: Partial<WeeklyRoutineDay>) => {
    setState((prev) => {
      const schedule = [...(prev.weeklySchedule || defaultWeeklySchedule)];
      const idx = schedule.findIndex((s) => s.dayIndex === dayIndex);
      if (idx !== -1) {
        schedule[idx] = { ...schedule[idx], ...updater };
      }
      return { ...prev, weeklySchedule: schedule };
    });
  };

  const getScheduledDayForDate = (inputDate?: Date | string): WeeklyRoutineDay => {
    let dayIndex = new Date().getDay();
    if (inputDate) {
      if (typeof inputDate === 'string') {
        const [y, m, d] = inputDate.split('-').map(Number);
        dayIndex = new Date(y, m - 1, d).getDay();
      } else {
        dayIndex = inputDate.getDay();
      }
    }
    const schedule = state.weeklySchedule || defaultWeeklySchedule;
    return schedule.find((s) => s.dayIndex === dayIndex) || schedule[0];
  };

  const startWorkout = (templateId?: string, options?: { expressOnly?: boolean }) => {
    setState((prev) => {
      const template = prev.templates.find((t) => t.id === templateId) || prev.templates[0];
      const expressOnly = Boolean(options?.expressOnly);
      const rawExercises = template?.exercises || [];
      const expressExercises = rawExercises.filter((e) => e.isExpress);
      const selectedExercises =
        expressOnly && expressExercises.length > 0
          ? expressExercises
          : expressOnly
            ? rawExercises.slice(0, 2)
            : rawExercises;

      const baseName = template?.name || 'Quick Workout';
      const active: ActiveWorkoutSession = {
        templateId: template?.id,
        name: expressOnly ? `${baseName} · Express 20 min` : baseName,
        startTime: new Date().toISOString(),
        ...(expressOnly ? { isExpressMode: true } : {}),
        ...(template?.microWarmup?.length ? { microWarmup: template.microWarmup } : {}),
        ...(template?.alliedCardio ? { alliedCardio: template.alliedCardio } : {}),
        ...(template?.cardioRule ? { cardioRule: template.cardioRule } : {}),
        ...(template?.postSessionOptional ? { postSessionOptional: template.postSessionOptional } : {}),
        exercises: selectedExercises.map((e) => {
          const exDef = prev.exercises.find((x) => x.id === e.exerciseId);
          return {
            exerciseId: e.exerciseId,
            exerciseName: e.displayName || exDef?.name || 'Exercise',
            ...(exDef?.isBodyweightAssisted || exDef?.assistanceMode === 'bodyweight_minus_load'
              ? { isBodyweightAssisted: true }
              : {}),
            ...(e.repRange ? { repRange: e.repRange } : {}),
            ...(e.tempo ? { tempo: e.tempo } : {}),
            ...(e.isExpress ? { isExpress: true } : {}),
            ...(e.isOptional ? { isOptional: true } : {}),
            ...(e.swapOptionLabel ? { swapOptionLabel: e.swapOptionLabel } : {}),
            ...(e.swapOptionExerciseId ? { swapOptionExerciseId: e.swapOptionExerciseId } : {}),
            ...(e.cueBadge ? { cueBadge: e.cueBadge } : {}),
            sets: Array.from({ length: e.defaultSets }).map((_, idx) => ({
              id: `set-${Date.now()}-${e.exerciseId}-${idx}`,
              setNumber: idx + 1,
              targetWeightKg: exDef?.personalRecord ? Math.round(exDef.personalRecord.weightKg * 0.85) : 60,
              targetReps: e.defaultReps,
              actualWeightKg: exDef?.personalRecord ? Math.round(exDef.personalRecord.weightKg * 0.85) : 60,
              actualReps: e.defaultReps,
              isCompleted: false,
            })),
          };
        }),
        isTimerRunning: false,
        restTimerSecondsRemaining: 90,
      };
      const next = { ...prev, activeWorkout: active };
      writeStorageImmediate(next);
      return next;
    });
  };

  const updateActiveWorkout = (workout: ActiveWorkoutSession | null) => {
    setState((prev) => {
      const next: FitnessState = { ...prev, activeWorkout: workout };
      writeStorageImmediate(next);
      return next;
    });
  };

  const finishActiveWorkout = (
    notes?: string,
    durationOverrideSeconds?: number
  ): CompletedWorkout | null => {
    const snapshot = stateRef.current;
    if (!snapshot.activeWorkout) return null;

    const current = snapshot.activeWorkout;
    const startTime = new Date(current.startTime).getTime();
    const rawDurationSeconds = Math.max(60, Math.round((Date.now() - startTime) / 1000));
    const durationSeconds =
      typeof durationOverrideSeconds === 'number' &&
      Number.isFinite(durationOverrideSeconds) &&
      durationOverrideSeconds >= 60
        ? Math.round(durationOverrideSeconds)
        : rawDurationSeconds;
    const userBodyWeightKg = resolveCurrentBodyWeightKg(snapshot.weights, snapshot.profile.weightKg);
    const exercisesById = Object.fromEntries(snapshot.exercises.map((e) => [e.id, e]));
    const totalVolumeKg = calculateWorkoutVolume(current.exercises, false, {
      userBodyWeightKg,
      exercisesById,
    });

    // Track any new personal records
    const prsAchieved: string[] = [];
    const updatedExercises = [...snapshot.exercises];

    current.exercises.forEach((ex) => {
      const exIndex = updatedExercises.findIndex((def) => def.id === ex.exerciseId);
      if (exIndex !== -1) {
        const def = updatedExercises[exIndex];
        const isAssisted = Boolean(
          ex.isBodyweightAssisted ||
            def.isBodyweightAssisted ||
            def.assistanceMode === 'bodyweight_minus_load'
        );
        ex.sets
          .filter((s) => s.isCompleted)
          .forEach((s) => {
            const effectiveWeight = isAssisted
              ? calculateEffectiveLoadKg(userBodyWeightKg, s.actualWeightKg)
              : s.actualWeightKg;
            const set1RM = calculate1RM(effectiveWeight, s.actualReps);
            const currentRecord1RM = def.personalRecord?.estimated1RMKg || 0;
            if (set1RM > currentRecord1RM) {
              prsAchieved.push(`${def.name}: ${effectiveWeight} kg × ${s.actualReps} reps`);
              updatedExercises[exIndex] = {
                ...def,
                personalRecord: {
                  weightKg: effectiveWeight,
                  reps: s.actualReps,
                  estimated1RMKg: set1RM,
                  date: new Date().toISOString().split('T')[0],
                },
              };
            }
          });
      }
    });

    const endTimeIso =
      typeof durationOverrideSeconds === 'number' && Number.isFinite(durationOverrideSeconds)
        ? new Date(startTime + durationSeconds * 1000).toISOString()
        : new Date().toISOString();

    const completed: CompletedWorkout = {
      id: `cw-${Date.now()}`,
      templateId: current.templateId,
      name: current.name,
      startTime: current.startTime,
      endTime: endTimeIso,
      durationSeconds,
      exercises: current.exercises,
      totalVolumeKg,
      personalRecordsAchieved: prsAchieved.length > 0 ? prsAchieved : undefined,
      notes,
    };

    setState((prev) => {
      const next: FitnessState = {
        ...prev,
        activeWorkout: null,
        completedWorkouts: [completed, ...prev.completedWorkouts],
        exercises: updatedExercises,
        syncMeta: {
          ...prev.syncMeta,
          activeWorkoutClearedAt: new Date().toISOString(),
        },
      };
      writeStorageImmediate(next);
      return next;
    });

    return completed;
  };

  const cancelActiveWorkout = () => {
    setState((prev) => {
      const next: FitnessState = {
        ...prev,
        activeWorkout: null,
        syncMeta: {
          ...prev.syncMeta,
          activeWorkoutClearedAt: new Date().toISOString(),
        },
      };
      writeStorageImmediate(next);
      return next;
    });
  };

  const saveWorkoutTemplate = (template: WorkoutTemplate) => {
    setState((prev) => {
      const exists = prev.templates.some((t) => t.id === template.id);
      const nextTemplates = exists
        ? prev.templates.map((t) => (t.id === template.id ? template : t))
        : [...prev.templates, template];
      const nextDeleted = (prev.syncMeta?.deletedTemplateIds || []).filter((id) => id !== template.id);
      const next: FitnessState = {
        ...prev,
        templates: nextTemplates,
        syncMeta: {
          ...prev.syncMeta,
          deletedTemplateIds: nextDeleted,
        },
      };
      writeStorageImmediate(next);
      return next;
    });
  };

  const deleteWorkoutTemplate = (id: string) => {
    setState((prev) => {
      const nextDeleted = Array.from(
        new Set([...(prev.syncMeta?.deletedTemplateIds || []), id])
      ).slice(-200);
      const next: FitnessState = {
        ...prev,
        templates: prev.templates.filter((t) => t.id !== id),
        syncMeta: {
          ...prev.syncMeta,
          deletedTemplateIds: nextDeleted,
        },
      };
      writeStorageImmediate(next);
      return next;
    });
  };

  const applyPlan2027 = () => {
    setState((prev) => {
      const nextTemplates = applyPlan2027Templates(prev.templates);
      const next: FitnessState = {
        ...prev,
        templates: nextTemplates,
        exercises: mergeLibraries(prev.exercises, mockExercises),
      };
      writeStorageImmediate(next);
      return next;
    });
  };

  const setCalisthenicsManualWeek = (week: number | null) => {
    const normalized =
      typeof week === 'number' && Number.isInteger(week) && week >= 1 && week <= 52 ? week : null;
    setState((prev) => {
      const next: FitnessState = {
        ...prev,
        calisthenicsChallenge: {
          ...prev.calisthenicsChallenge,
          manualWeekOverride: normalized,
        },
      };
      writeStorageImmediate(next);
      return next;
    });
  };

  const setCalisthenicsSplitMode = (mode: CalisthenicsSplitMode) => {
    const normalized: CalisthenicsSplitMode = mode === 'A' || mode === 'B' ? mode : 'all';
    setState((prev) => {
      const next: FitnessState = {
        ...prev,
        calisthenicsChallenge: {
          ...prev.calisthenicsChallenge,
          splitABMode: normalized,
        },
      };
      writeStorageImmediate(next);
      return next;
    });
  };

  const setCalisthenicsExerciseReps = (
    date: string,
    exerciseId: string,
    reps: number,
    weekNumber: number
  ) => {
    const safeReps = Math.max(0, Math.min(500, Math.round(Number.isFinite(reps) ? reps : 0)));
    const safeWeek = Math.max(1, Math.min(52, Math.round(weekNumber)));
    setState((prev) => {
      const cur = prev.calisthenicsChallenge;
      const existingLog = cur.dailyLogs[date] || {
        date,
        weekNumber: safeWeek,
        targetRepsPerExercise: safeWeek,
        repsByExerciseId: {},
      };
      const nextRepsByEx = {
        ...existingLog.repsByExerciseId,
        [exerciseId]: safeReps,
      };
      const allMet = cur.exercises.every((ex) => (nextRepsByEx[ex.id] || 0) >= safeWeek);
      const nextLog = {
        ...existingLog,
        weekNumber: safeWeek,
        targetRepsPerExercise: safeWeek,
        repsByExerciseId: nextRepsByEx,
        ...(allMet ? { completedAt: existingLog.completedAt || new Date().toISOString() } : {}),
      };
      const next: FitnessState = {
        ...prev,
        calisthenicsChallenge: {
          ...cur,
          dailyLogs: {
            ...cur.dailyLogs,
            [date]: nextLog,
          },
        },
      };
      writeStorageImmediate(next);
      return next;
    });
  };

  const updateCalisthenicsExerciseConfig = (exerciseId: string, name: string, cue: string) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    setState((prev) => {
      const cur = prev.calisthenicsChallenge;
      const next: FitnessState = {
        ...prev,
        calisthenicsChallenge: {
          ...cur,
          exercises: cur.exercises.map((ex) =>
            ex.id === exerciseId
              ? {
                  id: ex.id,
                  order: ex.order,
                  name: cleanName,
                  cue: cue.trim() || ex.cue,
                }
              : ex
          ),
        },
      };
      writeStorageImmediate(next);
      return next;
    });
  };

  const completeCalisthenicsChallengeDay = (date: string, weekNumber: number): CompletedWorkout => {
    const safeWeek = Math.max(1, Math.min(52, Math.round(weekNumber)));
    const snapshot = stateRef.current;
    const cur = snapshot.calisthenicsChallenge;
    const existingLog = cur.dailyLogs[date];
    const repsByEx: Record<string, number> = {};
    for (const ex of cur.exercises) {
      const logged = existingLog?.repsByExerciseId?.[ex.id] || 0;
      repsByEx[ex.id] = Math.max(logged, safeWeek);
    }
    const nowIso = new Date().toISOString();
    const workoutExercises = cur.exercises.map((ex) => ({
      exerciseId: ex.id,
      exerciseName: ex.name,
      sets: [
        {
          id: `cal-set-${date}-${ex.id}`,
          setNumber: 1,
          targetWeightKg: 0,
          targetReps: safeWeek,
          actualWeightKg: 0,
          actualReps: repsByEx[ex.id],
          isCompleted: true,
        },
      ],
    }));

    const existingTodayIdx = snapshot.completedWorkouts.findIndex(
      (w) => w.templateId === CALISTHENICS_2027_TEMPLATE_ID && w.startTime.startsWith(date)
    );
    const completedWorkout: CompletedWorkout = {
      id: existingTodayIdx !== -1 ? snapshot.completedWorkouts[existingTodayIdx].id : `cw-cal-${date}`,
      templateId: CALISTHENICS_2027_TEMPLATE_ID,
      name: `Sessão 05 — Calistenia 2027 (Sem. ${safeWeek})`,
      startTime: existingTodayIdx !== -1 ? snapshot.completedWorkouts[existingTodayIdx].startTime : `${date}T12:00:00.000Z`,
      endTime: nowIso,
      durationSeconds: 720,
      exercises: workoutExercises,
      totalVolumeKg: 0,
    };

    setState((prev) => {
      const nextCompleted =
        existingTodayIdx !== -1
          ? prev.completedWorkouts.map((w) => (w.id === completedWorkout.id ? completedWorkout : w))
          : [completedWorkout, ...prev.completedWorkouts];
      const next: FitnessState = {
        ...prev,
        completedWorkouts: nextCompleted,
        calisthenicsChallenge: {
          ...prev.calisthenicsChallenge,
          dailyLogs: {
            ...prev.calisthenicsChallenge.dailyLogs,
            [date]: {
              date,
              weekNumber: safeWeek,
              targetRepsPerExercise: safeWeek,
              repsByExerciseId: repsByEx,
              completedAt: nowIso,
            },
          },
        },
      };
      writeStorageImmediate(next);
      return next;
    });

    return completedWorkout;
  };

  const cardioCrud = makeListCrud('cardioSessions', setState);
  const addCardioSession = cardioCrud.add;
  const removeCardioSession = cardioCrud.remove;

  const importHealthBatch = useCallback((batch: HealthBatchInput) => {
    const preview = mergeHealthBatchIntoState(stateRef.current, batch);
    setState((prev) => {
      const merged = mergeHealthBatchIntoState(prev, batch);
      stateRef.current = merged.nextState;
      return merged.nextState;
    });
    return {
      addedCardio: preview.addedCardio,
      addedWorkouts: preview.addedWorkouts,
      addedWeights: preview.addedWeights,
      addedSleep: preview.addedSleep,
    };
  }, []);

  const resolveReview = (
    reviewId: string,
    decision: 'accepted' | 'rejected',
    customTarget?: number
  ) => {
    setState((prev) => {
      const review = prev.reviews.find((r) => r.id === reviewId);
      if (!review) return prev;

      const finalTarget =
        typeof customTarget === 'number' && Number.isFinite(customTarget) && customTarget > 500
          ? Math.round(customTarget)
          : review.proposedCalorieTarget;

      const updatedReview: WeeklyReviewRecord = {
        ...review,
        status: decision,
        proposedCalorieTarget: decision === 'accepted' ? finalTarget : review.proposedCalorieTarget,
        adjustmentDelta:
          decision === 'accepted' ? finalTarget - review.currentCalorieTarget : review.adjustmentDelta,
      };
      const updatedProfile = { ...prev.profile };

      if (decision === 'accepted') {
        updatedProfile.targets = {
          ...updatedProfile.targets,
          calories: finalTarget,
        };
      }

      return {
        ...prev,
        profile: updatedProfile,
        reviews: prev.reviews.map((r) => (r.id === reviewId ? updatedReview : r)),
      };
    });
  };

  const resetAllData = () => {
    localStorage.removeItem(STORAGE_KEY);
    const freshState = normalizeFitnessState();
    stateRef.current = freshState;
    setState(freshState);
  };

  const loadDemoData = () => {
    const { weights, loggedFoods, completedWorkouts, cardioSessions } = generateMockHistory();
    const freshReview = buildInitialWeeklyReview(weights, loggedFoods, initialProfile);
    const todayStr = getLocalDateString();
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        name: 'Alex Rivera',
        onboardingCompleted: true,
      },
      weights,
      loggedFoods,
      completedWorkouts,
      cardioSessions: cardioSessions || [],
      reviews: [freshReview],
      waterMlToday: 1750,
      hydrationLogs: { [todayStr]: 1750 },
    }));
  };

  const clearAllHistory = () => {
    const todayStr = getLocalDateString();
    setState((prev) => ({
      ...prev,
      weights: [],
      loggedFoods: [],
      completedWorkouts: [],
      cardioSessions: [],
      reviews: [],
      waterMlToday: 0,
      hydrationLogs: { [todayStr]: 0 },
      activeFast: null,
      fastingLogs: [],
    }));
  };

  const replaceFitnessState = useCallback((newState: FitnessState) => {
    if (!newState || !newState.profile) return;
    const normalized = normalizeFitnessState(newState);
    writeStorageImmediate(normalized);
    setState(normalized);
  }, [writeStorageImmediate]);

  const mergeCloudState = useCallback(
    (cloudState: Partial<FitnessState>) => {
      if (!cloudState || !cloudState.profile) return;
      setState((prev) => {
        const merged = mergeCloudFitnessState(prev, cloudState);
        writeStorageImmediate(merged);
        return merged;
      });
    },
    [writeStorageImmediate]
  );

  const triggerBlobDownload = (content: string, mimeType: string, filename: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const dlAnchor = document.createElement('a');
    dlAnchor.href = url;
    dlAnchor.download = filename;
    dlAnchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportAllJson = () => {
    const sanitized = sanitizeStateForExport(state);
    triggerBlobDownload(
      JSON.stringify(sanitized, null, 2),
      'application/json;charset=utf-8',
      `eunoia_export_${new Date().toISOString().split('T')[0]}.json`
    );
  };

  const exportCsv = (type: 'weights' | 'foods' | 'workouts' | 'cardio' | 'fasting') => {
    const bundle = buildMlExportBundle(state);
    const fileMap: Record<typeof type, string> = {
      weights: 'weights.csv',
      foods: 'nutrition_logs.csv',
      workouts: 'workouts.csv',
      cardio: 'cardio_sessions.csv',
      fasting: 'fasting_logs.csv',
    };
    const csvContent = bundle.files[fileMap[type]] || '';
    const filename = `eunoia_${type}_${new Date().toISOString().split('T')[0]}.csv`;
    triggerBlobDownload(csvContent, 'text/csv;charset=utf-8', filename);
  };

  const importAllJson = (payload: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(payload);
      if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'Invalid JSON' };
      if (!parsed.profile || !Array.isArray(parsed.weights)) return { ok: false, error: 'Missing profile or weights' };
      const next = normalizeFitnessState(parsed);
      stateRef.current = next;
      setState(next);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: e?.message || 'Parse error' };
    }
  };

  const setDailyIntention = (intention: string) => {
    updateProfile({ dailyIntention: intention, dailyIntentionDate: getLocalDateString() });
  };

  // --- Eunoia Domain CRUD ---
  const goalsCrud = makeListCrud('goals', setState);
  const addGoal = goalsCrud.add;
  const updateGoal = goalsCrud.update;
  const deleteGoal = goalsCrud.remove;

  const projectsCrud = makeListCrud('projects', setState);
  const addProject = projectsCrud.add;
  const updateProject = projectsCrud.update;
  const deleteProject = projectsCrud.remove;

  const tasksCrud = makeListCrud('tasks', setState);
  const addTask = tasksCrud.add;
  const updateTask = tasksCrud.update;
  const deleteTask = tasksCrud.remove;
  const toggleTaskCompleted = (id: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id
          ? {
              ...t,
              isCompleted: !t.isCompleted,
              completedAt: !t.isCompleted ? new Date().toISOString() : undefined,
            }
          : t
      ),
    }));
  };

  const habitsCrud = makeListCrud('habits', setState);
  const addHabit = habitsCrud.add;
  const updateHabit = habitsCrud.update;
  const deleteHabit = habitsCrud.remove;
  const toggleHabitDate = (id: string, dateStr?: string) => {
    const targetDate = dateStr || getLocalDateString();
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => {
        if (h.id !== id) return h;
        const exists = h.completedDates.includes(targetDate);
        return {
          ...h,
          completedDates: exists
            ? h.completedDates.filter((d) => d !== targetDate)
            : [...h.completedDates, targetDate],
        };
      }),
    }));
  };

  const frictionCrud = makeListCrud('frictionInterventions', setState);
  const addFrictionIntervention = frictionCrud.add;
  const updateFrictionIntervention = frictionCrud.update;
  const deleteFrictionIntervention = frictionCrud.remove;

  const sleepCrud = makeListCrud('sleepRecords', setState);
  const deleteSleepRecord = sleepCrud.remove;
  const addSleepRecord = (record: SleepRecord) => {
    setState((prev) => {
      const filtered = prev.sleepRecords.filter((s) => s.date !== record.date);
      return {
        ...prev,
        sleepRecords: [record, ...filtered].sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        ),
      };
    });
  };

  const reflectionsCrud = makeListCrud('reflections', setState);
  const addReflectionEntry = reflectionsCrud.add;
  const deleteReflectionEntry = reflectionsCrud.remove;

  const relationshipsCrud = makeListCrud('relationships', setState);
  const addRelationshipTouchpoint = relationshipsCrud.add;
  const updateRelationshipTouchpoint = relationshipsCrud.update;
  const deleteRelationshipTouchpoint = relationshipsCrud.remove;
  const logRelationshipContact = (id: string, dateStr?: string) => {
    const contactDate = dateStr || getLocalDateString();
    setState((prev) => ({
      ...prev,
      relationships: prev.relationships.map((r) =>
        r.id === id ? { ...r, lastContactDate: contactDate } : r
      ),
    }));
  };

  const learningCrud = makeListCrud('learningItems', setState);
  const addLearningItem = learningCrud.add;
  const updateLearningItem = learningCrud.update;
  const deleteLearningItem = learningCrud.remove;

  // --- Intermittent Fasting Operations ---
  const updateFastingConfig = (config: Partial<FastingConfig>) => {
    setState((prev) => ({
      ...prev,
      fastingConfig: sanitizeFastingConfig({ ...prev.fastingConfig, ...config }),
    }));
  };

  const startFast = (opts?: {
    protocol?: FastingProtocolId;
    fastingHours?: number;
    eatingHours?: number;
    startedAt?: string;
    notes?: string;
  }) => {
    setState((prev) => {
      const nextConfig =
        opts?.protocol || opts?.fastingHours || opts?.eatingHours
          ? sanitizeFastingConfig({
              ...prev.fastingConfig,
              ...(opts.protocol ? { protocol: opts.protocol } : {}),
              ...(opts.fastingHours !== undefined ? { fastingHours: opts.fastingHours } : {}),
              ...(opts.eatingHours !== undefined ? { eatingHours: opts.eatingHours } : {}),
            })
          : prev.fastingConfig;
      return {
        ...prev,
        fastingConfig: nextConfig,
        activeFast: createActiveFastSession(nextConfig, {
          startedAt: opts?.startedAt,
          notes: opts?.notes,
        }),
      };
    });
  };

  const updateActiveFastStart = (startedAtIso: string) => {
    setState((prev) => {
      if (!prev.activeFast) return prev;
      const sanitized = sanitizeActiveFast({ ...prev.activeFast, startedAt: startedAtIso });
      if (!sanitized) return prev;
      return { ...prev, activeFast: sanitized };
    });
  };

  const endFast = (endedAtIso?: string, notes?: string): FastingLogRecord | null => {
    const active = stateRef.current.activeFast;
    if (!active) return null;
    const record = completeFastSession(active, endedAtIso, notes);
    const clearedAt = new Date().toISOString();
    setState((prev) => {
      const next: FitnessState = {
        ...prev,
        activeFast: null,
        fastingLogs: [record, ...prev.fastingLogs].slice(0, 500),
        syncMeta: {
          ...prev.syncMeta,
          activeFastClearedAt: clearedAt,
        },
      };
      writeStorageImmediate(next);
      return next;
    });
    return record;
  };

  const cancelActiveFast = () => {
    const clearedAt = new Date().toISOString();
    setState((prev) => {
      const next: FitnessState = {
        ...prev,
        activeFast: null,
        syncMeta: {
          ...prev.syncMeta,
          activeFastClearedAt: clearedAt,
        },
      };
      writeStorageImmediate(next);
      return next;
    });
  };

  const deleteFastingLog = (id: string) => {
    setState((prev) => ({
      ...prev,
      fastingLogs: prev.fastingLogs.filter((l) => l.id !== id),
    }));
  };

  // Eunoia v3.2: Reversible Wearable <-> Manual Session Linking
  const linkWorkoutSessions = (primaryId: string, duplicateId: string) => {
    if (!primaryId || !duplicateId || primaryId === duplicateId) return;
    setState((prev) => {
      const primary = prev.completedWorkouts.find((w) => w.id === primaryId);
      const dup = prev.completedWorkouts.find((w) => w.id === duplicateId);
      if (!primary || !dup) return prev;
      return {
        ...prev,
        completedWorkouts: prev.completedWorkouts.map((w) => {
          if (w.id === primaryId) {
            return {
              ...w,
              externalId: w.externalId || dup.externalId || dup.id,
              caloriesBurned: w.caloriesBurned ?? dup.caloriesBurned,
              avgHeartRateBpm: w.avgHeartRateBpm ?? dup.avgHeartRateBpm,
            };
          }
          if (w.id === duplicateId) {
            return { ...w, linkedSessionId: primaryId };
          }
          return w;
        }),
      };
    });
  };

  const unlinkWorkoutSession = (id: string) => {
    setState((prev) => ({
      ...prev,
      completedWorkouts: prev.completedWorkouts.map((w) => {
        if (w.id === id || w.linkedSessionId === id) {
          const next = { ...w };
          delete next.linkedSessionId;
          return next;
        }
        return w;
      }),
    }));
  };

  const linkCardioSessions = (primaryId: string, duplicateId: string) => {
    if (!primaryId || !duplicateId || primaryId === duplicateId) return;
    setState((prev) => {
      const primary = prev.cardioSessions.find((c) => c.id === primaryId);
      const dup = prev.cardioSessions.find((c) => c.id === duplicateId);
      if (!primary || !dup) return prev;
      return {
        ...prev,
        cardioSessions: prev.cardioSessions.map((c) => {
          if (c.id === primaryId) {
            return {
              ...c,
              externalId: c.externalId || dup.externalId || dup.id,
              avgHeartRateBpm: c.avgHeartRateBpm ?? dup.avgHeartRateBpm,
              caloriesBurned: c.caloriesBurned || dup.caloriesBurned,
              elevationMeters: c.elevationMeters ?? dup.elevationMeters,
            };
          }
          if (c.id === duplicateId) {
            return { ...c, linkedSessionId: primaryId };
          }
          return c;
        }),
      };
    });
  };

  const unlinkCardioSession = (id: string) => {
    setState((prev) => ({
      ...prev,
      cardioSessions: prev.cardioSessions.map((c) => {
        if (c.id === id || c.linkedSessionId === id) {
          const next = { ...c };
          delete next.linkedSessionId;
          return next;
        }
        return c;
      }),
    }));
  };

  // Eunoia v3.2: Medications Tracker (unlogged -> taken -> missed -> unlogged)
  const medicationsCrud = makeListCrud('medications', setState);
  const addMedication = medicationsCrud.add;
  const updateMedication = medicationsCrud.update;
  const deleteMedication = medicationsCrud.remove;

  const cycleMedicationLog = (id: string, dateStr?: string) => {
    const targetDate = dateStr || getLocalDateString();
    setState((prev) => ({
      ...prev,
      medications: prev.medications.map((m) => {
        if (m.id !== id) return m;
        const current = m.logs?.[targetDate];
        const nextLogs = { ...(m.logs || {}) };
        if (!current) nextLogs[targetDate] = 'taken';
        else if (current === 'taken') nextLogs[targetDate] = 'missed';
        else delete nextLogs[targetDate];
        return { ...m, logs: nextLogs };
      }),
    }));
  };

  const setCorrelationInsights = (insights: VerifiedCorrelationInsight[]) => {
    setState((prev) => ({
      ...prev,
      correlationInsights: Array.isArray(insights) ? insights : [],
    }));
  };

  return (
    <FitnessContext.Provider
      value={{
        state,
        updateProfile,
        setDailyIntention,
        addWeightRecord,
        addLoggedFood,
        updateLoggedFood,
        removeLoggedFood,
        duplicateLoggedFood,
        addFoodToLibrary,
        toggleFoodFavorite,
        addWater,
        getWaterForDate,
        updateWeeklyScheduleDay,
        getScheduledDayForDate,
        startWorkout,
        updateActiveWorkout,
        finishActiveWorkout,
        cancelActiveWorkout,
        saveWorkoutTemplate,
        deleteWorkoutTemplate,
        applyPlan2027,
        setCalisthenicsManualWeek,
        setCalisthenicsSplitMode,
        setCalisthenicsExerciseReps,
        updateCalisthenicsExerciseConfig,
        completeCalisthenicsChallengeDay,
        addCardioSession,
        removeCardioSession,
        importHealthBatch,
        resolveReview,
        resetAllData,
        loadDemoData,
        clearAllHistory,
        replaceFitnessState,
        mergeCloudState,
        exportAllJson,
        importAllJson,
        exportCsv,

        // Eunoia Domain Operations
        addGoal,
        updateGoal,
        deleteGoal,
        addProject,
        updateProject,
        deleteProject,
        addTask,
        toggleTaskCompleted,
        updateTask,
        deleteTask,
        addHabit,
        toggleHabitDate,
        updateHabit,
        deleteHabit,
        addFrictionIntervention,
        updateFrictionIntervention,
        deleteFrictionIntervention,
        addSleepRecord,
        deleteSleepRecord,
        addReflectionEntry,
        deleteReflectionEntry,
        addRelationshipTouchpoint,
        updateRelationshipTouchpoint,
        logRelationshipContact,
        deleteRelationshipTouchpoint,
        addLearningItem,
        updateLearningItem,
        deleteLearningItem,

        // Intermittent Fasting Operations
        updateFastingConfig,
        startFast,
        updateActiveFastStart,
        endFast,
        cancelActiveFast,
        deleteFastingLog,

        // Eunoia v3.2 Operations
        linkWorkoutSessions,
        unlinkWorkoutSession,
        linkCardioSessions,
        unlinkCardioSession,
        addMedication,
        updateMedication,
        deleteMedication,
        cycleMedicationLog,
        setCorrelationInsights,
      }}
    >
      {children}
    </FitnessContext.Provider>
  );
}

export function useFitness() {
  const context = useContext(FitnessContext);
  if (!context) {
    throw new Error('useFitness must be used within a FitnessProvider');
  }
  return context;
}
