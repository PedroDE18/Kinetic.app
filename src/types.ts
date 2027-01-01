export type UnitSystem = 'metric' | 'imperial';
export type FitnessGoal = 'fat_loss' | 'recomp' | 'maintenance' | 'muscle_gain';

export interface MacroCyclingPlan {
  enabled: boolean;
  trainingDaysOffsetCalories: number;
  restDaysOffsetCalories: number;
}

export interface MacroGoals {
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  waterMl: number;
  fiberGrams?: number;
  sodiumMg?: number;
  cyclingPlan?: MacroCyclingPlan;
}

export interface RecipeIngredient {
  id: string;
  foodId?: string;
  name: string;
  amount: number;
  unit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface FoodItem {
  id: string;
  name: string;
  brand?: string;
  category?: 'Protein' | 'Carbohydrates' | 'Fats' | 'Produce' | 'Dairy' | 'Meals';
  servingSize: number;
  servingUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  sodiumMg?: number;
  source?: string; // e.g. "USDA FoodData Central SR Legacy"
  barcode?: string;
  isFavorite?: boolean;
  isRecent?: boolean;
  aliases?: string[];
  recipeIngredients?: RecipeIngredient[];
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface LoggedFood {
  id: string;
  foodId: string;
  mealType: MealType;
  name: string;
  servingCount: number;
  servingSize: number;
  servingUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  sodiumMg?: number;
  loggedAt: string; // ISO date string
}

export interface ParsedAiFoodItem {
  id: string;
  name: string;
  servingCount: number;
  servingSize: number;
  servingUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface WeightRecord {
  date: string; // YYYY-MM-DD
  weightKg: number;
  waistCm?: number;
  bodyFatPct?: number;
  notes?: string;
}

export interface WeightProjectionPoint {
  date: string; // YYYY-MM-DD
  daysFromNow: number;
  weeksFromNow: number;
  medianKg: number; // p50 expected trajectory
  conservativeKg: number; // p10 lower/slower bound
  aggressiveKg: number; // p90 upper/faster bound
}

export interface WeightTrendProjection {
  currentTrendWeightKg: number;
  targetWeightKg?: number;
  dailyEnergyBalanceKcal: number;
  weeklyRateKg: number;
  estimatedArrivalDate?: string; // YYYY-MM-DD
  daysToGoal?: number;
  weeksToGoal?: number;
  isGoalReached: boolean;
  isMovingTowardGoal: boolean;
  projectionPoints: WeightProjectionPoint[];
}

export type SetType = 'normal' | 'warmup' | 'dropset' | 'failure';

export interface ExerciseSet {
  id: string;
  setNumber: number;
  targetWeightKg: number;
  targetReps: number;
  actualWeightKg: number;
  actualReps: number;
  isCompleted: boolean;
  rpe?: number;
  setType?: SetType;
}

export interface ExerciseDefinition {
  id: string;
  name: string;
  muscleGroup: 'Chest' | 'Back' | 'Legs' | 'Shoulders' | 'Arms' | 'Core';
  primaryMuscles: string[];
  secondaryMuscles: string[];
  equipment: 'Barbell' | 'Dumbbell' | 'Cable' | 'Machine' | 'Bodyweight';
  defaultRestSeconds: number;
  instructions?: string;
  isBodyweightAssisted?: boolean;
  assistanceMode?: 'bodyweight_minus_load';
  personalRecord?: {
    weightKg: number;
    reps: number;
    estimated1RMKg: number;
    date: string;
  };
}

export interface WorkoutExercise {
  exerciseId: string;
  exerciseName: string;
  isBodyweightAssisted?: boolean;
  repRange?: string;
  tempo?: string;
  isExpress?: boolean;
  isOptional?: boolean;
  swapOptionLabel?: string;
  swapOptionExerciseId?: string;
  cueBadge?: string;
  sets: ExerciseSet[];
  notes?: string;
}

export interface WorkoutTemplateExercise {
  exerciseId: string;
  displayName?: string;
  defaultSets: number;
  defaultReps: number;
  targetRpe?: number;
  repRange?: string;
  tempo?: string;
  isExpress?: boolean;
  isOptional?: boolean;
  swapOptionLabel?: string;
  swapOptionExerciseId?: string;
  cueBadge?: string;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  targetSplit: string;
  description?: string;
  exercises: WorkoutTemplateExercise[];
  planVersion?: string;
  sessionCode?: string;
  estimatedDuration?: string;
  alliedCardio?: string;
  cardioRule?: string;
  microWarmup?: string[];
  postSessionOptional?: string;
  isQueueSession?: boolean;
  queueOrder?: number;
}

export interface CalisthenicsExerciseConfig {
  id: string;
  order: number;
  name: string;
  cue: string;
  isPlaceholder?: boolean;
}

export interface CalisthenicsDailyLog {
  date: string; // YYYY-MM-DD in America/Sao_Paulo
  weekNumber: number; // 1..52
  targetRepsPerExercise: number;
  repsByExerciseId: Record<string, number>;
  completedAt?: string;
}

export type CalisthenicsSplitMode = 'all' | 'A' | 'B';

export interface CalisthenicsChallengeState {
  manualWeekOverride: number | null;
  splitABMode?: CalisthenicsSplitMode;
  exercises: CalisthenicsExerciseConfig[];
  dailyLogs: Record<string, CalisthenicsDailyLog>;
}

export interface ActiveWorkoutSession {
  templateId?: string;
  name: string;
  startTime: string; // ISO date string
  isExpressMode?: boolean;
  microWarmup?: string[];
  alliedCardio?: string;
  cardioRule?: string;
  postSessionOptional?: string;
  exercises: WorkoutExercise[];
  restTimerSecondsRemaining?: number;
  isTimerRunning?: boolean;
  activeExerciseIndex?: number;
}

export type SessionSource = 'manual' | 'apple_health' | 'garmin' | 'legacy_import';

export interface HeartRateZoneRange {
  zone: 1 | 2 | 3 | 4 | 5;
  minBpm: number;
  maxBpm: number;
}

export interface HeartRateZoneMetric {
  zone: 1 | 2 | 3 | 4 | 5;
  seconds: number;
  avgPaceSecPerKm?: number;
  avgSpeedKmh?: number;
  avgHrBpm?: number;
  avgCadenceSpm?: number;
  avgPowerWatts?: number;
  sampleCount: number;
}

export interface CardioLapSummary {
  index: number;
  durationSeconds: number;
  distanceMeters?: number;
  avgPaceSecPerKm?: number;
  avgHrBpm?: number;
  maxHrBpm?: number;
  avgCadenceSpm?: number;
  avgPowerWatts?: number;
  intensity?: string;
}

export type HrrSource = 'fit_event' | 'fit_cooldown' | 'daily_hr_stream' | 'interval_rest';

export interface HeartRateRecoveryMetric {
  peakHrBpm: number;
  /** Heart rate drop (bpm) 60s after peak/end of exercise */
  hrr60Bpm?: number;
  /** Heart rate drop (bpm) 120s after peak/end of exercise */
  hrr120Bpm?: number;
  /** Heart rate drop (bpm) 300s (5 min) after peak/end of exercise */
  hrr300Bpm?: number;
  /** Average linear drop rate (bpm/min) across the measured recovery window */
  recoveryRateBpmPerMin?: number;
  /** Exponential decay time constant τ (seconds) when R² >= 0.60 */
  tauSeconds?: number;
  /** Estimated minutes post-exercise to reach baseline threshold (RHR + 10 bpm) */
  minutesToBaseline?: number;
  baselineHrBpm?: number;
  endHrBpm?: number;
  fitR2?: number;
  source: HrrSource;
  confidence: 'high' | 'medium' | 'low';
  notes?: string;
}

export interface GarminStrengthSetSummary {
  category?: string;
  subCategory?: string;
  reps?: number;
  weightKg?: number;
  durationSeconds?: number;
  setType: 'active' | 'rest';
  avgHrBpm?: number;
}

export interface CompletedWorkout {
  id: string;
  templateId?: string;
  name: string;
  startTime: string;
  endTime: string;
  durationSeconds: number;
  exercises: WorkoutExercise[];
  totalVolumeKg: number;
  personalRecordsAchieved?: string[];
  notes?: string;
  source?: SessionSource;
  externalId?: string;
  linkedSessionId?: string;
  caloriesBurned?: number;
  avgHeartRateBpm?: number;
  maxHeartRateBpm?: number;
  hrr?: HeartRateRecoveryMetric;
  activeTimeSeconds?: number;
  restTimeSeconds?: number;
  avgRestSeconds?: number;
  garminSetsSummary?: GarminStrengthSetSummary[];
}

export type CardioActivityType =
  | 'running'
  | 'walking'
  | 'cycling'
  | 'stationary_bike'
  | 'swimming'
  | 'rowing'
  | 'stairmaster'
  | 'elliptical';

export interface CardioSession {
  id: string;
  type: CardioActivityType;
  activity?: CardioActivityType;
  name?: string;
  date: string; // ISO date string
  durationMinutes: number;
  durationSeconds?: number;
  distanceKm?: number;
  avgPaceMinPerKm?: string; // e.g. "5:20"
  avgPaceSecPerKm?: number;
  caloriesBurned: number;
  avgHeartRateBpm?: number;
  maxHeartRateBpm?: number;
  elevationMeters?: number;
  notes?: string;
  source?: SessionSource;
  externalId?: string;
  linkedSessionId?: string;
  avgCadenceSpm?: number;
  avgPowerWatts?: number;
  zoneBreakdown?: HeartRateZoneMetric[];
  hrZoneBounds?: HeartRateZoneRange[];
  aerobicDecouplingPct?: number;
  efficiencyFactor?: number;
  trainingEffectAerobic?: number;
  trainingEffectAnaerobic?: number;
  avgVerticalOscillationMm?: number;
  avgGroundContactTimeMs?: number;
  avgStrideLengthCm?: number;
  best20MinPaceSecPerKm?: number;
  best20MinHrBpm?: number;
  best30MinPaceSecPerKm?: number;
  best30MinHrBpm?: number;
  hrr?: HeartRateRecoveryMetric;
  laps?: CardioLapSummary[];
}

export type AffectiveWeather = 'radiant' | 'clear' | 'overcast' | 'turbulent' | 'stormy';
export type AffectiveTag =
  | 'sleep'
  | 'body'
  | 'deep_work'
  | 'solitude'
  | 'social'
  | 'clarity'
  | 'friction';

export interface WeeklyReviewRecord {
  id: string;
  weekEndDate: string;
  avgCalorieIntake: number;
  avgProteinIntake: number;
  avgWeightTrendKg: number;
  weightDeltaKg: number;
  estimatedTdee: number;
  confidenceScore: number; // 0 to 1
  proposedCalorieTarget: number;
  currentCalorieTarget: number;
  adjustmentDelta: number;
  reason: string;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface WeeklyRoutineDay {
  dayIndex: number; // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  dayName: string; // 'Monday', 'Tuesday', etc.
  type: 'training' | 'active_recovery' | 'rest';
  templateId?: string; // ID of WorkoutTemplate if type === 'training'
  focusName: string; // e.g. "Push: Chest & Shoulders" or "Active Recovery & Mobility"
}

export type SexType = 'male' | 'female' | 'other';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very_active' | 'athlete';
export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';

export interface UserProfile {
  name: string;
  email?: string;
  unitSystem: UnitSystem;
  goal: FitnessGoal;
  targetRateKgPerWeek: number; // e.g. -0.4 for cutting, 0 for maintenance, +0.2 for lean bulk
  heightCm: number;
  weightKg?: number;
  targetWeightKg?: number;
  goalStartDate?: string; // YYYY-MM-DD when user started pursuing current weight target
  goalStartWeightKg?: number; // Optional anchor weight on goalStartDate
  age?: number;
  sex?: SexType;
  activityLevel?: ActivityLevel;
  experienceLevel?: ExperienceLevel;
  targets: MacroGoals;
  theme: 'dark' | 'light';
  language?: 'en' | 'pt-BR' | 'fr' | 'de' | 'it' | 'es';
  startDate: string;
  geminiApiKey?: string;
  aiBaseUrl?: string;
  aiApiKey?: string;
  aiModel?: string;
  onboardingCompleted?: boolean;
  dailyIntention?: string;
  dailyIntentionDate?: string;
  macroCycling?: MacroCyclingPlan;
}

/* =========================================================================
   EUNOIA LIFE-MANAGEMENT DOMAIN MODELS
   ========================================================================= */

export type LifeArea =
  | 'health'
  | 'relationships'
  | 'career'
  | 'finances'
  | 'mind_growth'
  | 'craft_creativity';

export const LIFE_AREAS: { id: LifeArea; label: string }[] = [
  { id: 'health', label: 'Health' },
  { id: 'mind_growth', label: 'Mind & Growth' },
  { id: 'craft_creativity', label: 'Craft' },
  { id: 'relationships', label: 'Relationships' },
  { id: 'career', label: 'Career' },
  { id: 'finances', label: 'Finances' },
];

export interface LifeGoal {
  id: string;
  area: LifeArea;
  title: string;
  description?: string;
  targetDate?: string;
  status: 'active' | 'achieved' | 'paused';
  metricTarget?: number;
  metricCurrent?: number;
  metricUnit?: string;
  progressPercentage?: number;
  createdAt: string;
}

export interface LifeProject {
  id: string;
  goalId?: string;
  area: LifeArea;
  title: string;
  description?: string;
  status: 'not_started' | 'in_progress' | 'completed' | 'on_hold';
  priority: 'low' | 'medium' | 'high';
  dueDate?: string;
  progressPercentage?: number;
  createdAt: string;
}

export interface LifeTask {
  id: string;
  projectId?: string;
  goalId?: string;
  area?: LifeArea;
  title: string;
  isCompleted: boolean;
  completedAt?: string;
  dueDate?: string;
  priority: 'low' | 'medium' | 'high';
  notes?: string;
  createdAt: string;
}

export type HabitFrequency = 'daily' | 'weekdays' | 'weekends' | 'weekly_target' | 'specific_days';

export interface EunoiaHabit {
  id: string;
  title: string;
  purpose: string; // The philosophical "Why"
  area: LifeArea;
  frequency: HabitFrequency;
  targetDaysPerWeek?: number;
  targetDaysOfWeek?: number[]; // [0 = Sunday, 1 = Monday, ..., 6 = Saturday]
  triggerCue: string; // e.g. "After morning tea"
  minimumViableAction: string; // "Read 1 page", "5 pushups"
  timeOfDay: 'morning' | 'afternoon' | 'evening' | 'anytime';
  isNonNegotiable: boolean;
  relatedGoalId?: string;
  completedDates: string[]; // ['2026-11-03', ...]
  archived?: boolean;
  createdAt: string;
}

export type FrictionCategory = 'physical' | 'digital' | 'temporal' | 'social';
export type FrictionActionType = 'add_friction' | 'remove_friction';

export type FeedbackCategory =
  | 'feature_request'
  | 'nutrition_diary'
  | 'workout_logging'
  | 'stoic_reflection'
  | 'habits_systems'
  | 'ui_contrast_layout'
  | 'performance_bug';

export type FrictionSeverity = 'minor_annoyance' | 'high_friction' | 'blocker' | 'enhancement';

export interface FrictionReport {
  id: string;
  timestamp: string;
  category: FeedbackCategory;
  severity: FrictionSeverity;
  title: string;
  description: string;
  suggestedSolution?: string;
  deviceContext: {
    viewport: string;
    userAgent: string;
    isStandalonePwa: boolean;
    theme: string;
  };
  reporter: 'human_user' | 'ai_fake_user';
  status: 'open' | 'triaged' | 'in_progress' | 'resolved';
  resolutionCommit?: string;
}

export interface FrictionIntervention {
  id: string;
  title: string;
  category: FrictionCategory;
  actionType: FrictionActionType;
  targetBehavior: string; // e.g. "Impulsive nighttime phone scrolling"
  mechanism: string; // e.g. "Place charger outside the bedroom"
  implementationSteps: string[];
  status: 'active' | 'experimenting' | 'paused' | 'mastered';
  startDate: string;
  reviewDate: string;
  outcomeNotes?: string;
  perceivedEffectiveness?: number; // 1 to 5
}

export interface SleepRecord {
  id: string;
  date: string; // YYYY-MM-DD
  bedTime: string; // e.g. "22:45"
  wakeTime: string; // e.g. "06:30"
  durationMinutes: number;
  qualityRating: number; // 1-5
  restfulness: 'poor' | 'fair' | 'good' | 'optimal';
  notes?: string;
}

export type ReflectionType = 'morning' | 'evening' | 'freeform' | 'weekly_audit';
export type EmotionalState = 'centered' | 'calm' | 'anxious' | 'scattered' | 'fatigued' | 'energized';

export type BreathworkPatternType = 'box' | 'physiological_sigh' | 'relax_478';

export interface DichotomyOfControlData {
  withinControl: string[];
  outsideControl: string[];
  actionablePivot: string;
}

export interface ReflectionEntry {
  id: string;
  date: string; // YYYY-MM-DD
  type: ReflectionType;
  promptAnswers: Record<string, string>;
  freeformContent?: string;
  emotionalState?: EmotionalState;
  specificEmotion?: string;
  affectiveWeather?: AffectiveWeather;
  affectiveTags?: AffectiveTag[];
  worksheetType?: 'dichotomy_of_control' | 'premeditatio_malorum' | 'view_from_above';
  dichotomyData?: DichotomyOfControlData;
  createdAt: string;
}

export interface RelationshipTouchpoint {
  id: string;
  name: string;
  relationshipType: 'friend' | 'family' | 'mentor' | 'peer' | 'partner';
  intention: string; // "Listen with full presence and check in"
  desiredFrequencyDays: number; // e.g. 7 or 14
  lastContactDate?: string; // YYYY-MM-DD
  notes?: string;
}

export interface LearningItem {
  id: string;
  title: string;
  authorOrSource?: string;
  type: 'book' | 'article' | 'course' | 'skill';
  status: 'backlog' | 'in_progress' | 'completed';
  currentProgress?: number;
  totalProgress?: number;
  keyTakeaway?: string;
  area: LifeArea;
  updatedAt: string;
}

/* =========================================================================
   INTERMITTENT FASTING DOMAIN MODELS
   ========================================================================= */

export type FastingProtocolId = '12:12' | '14:10' | '16:8' | '18:6' | '20:4' | 'custom';

export interface FastingConfig {
  protocol: FastingProtocolId;
  fastingHours: number;
  eatingHours: number;
  preferredStartTime?: string; // e.g. "20:00"
}

export interface ActiveFastSession {
  id: string;
  protocol: FastingProtocolId;
  targetDurationMinutes: number;
  eatingWindowMinutes: number;
  startedAt: string; // ISO timestamp
  notes?: string;
}

export interface FastingLogRecord {
  id: string;
  protocol: FastingProtocolId;
  targetDurationMinutes: number;
  startedAt: string; // ISO timestamp
  endedAt: string; // ISO timestamp
  actualDurationMinutes: number;
  completedTarget: boolean;
  status: 'completed' | 'ended_early';
  notes?: string;
}

/* =========================================================================
   EUNOIA v3.2 — MEDICATIONS, LAB BIOMARKERS, MEASUREMENTS & ML INSIGHTS
   ========================================================================= */

export type MedicationStatus = 'taken' | 'missed';

export interface MedicationItem {
  id: string;
  name: string;
  dose?: string; // e.g. "5000 IU", "20 mg"
  schedule: 'daily' | 'weekly' | 'as_needed';
  timeSlot?: 'morning' | 'afternoon' | 'evening';
  active: boolean;
  /** Date YYYY-MM-DD -> 'taken' | 'missed'. Absent key represents 'unlogged'. */
  logs: Record<string, MedicationStatus>;
  notes?: string;
}

export interface LabPanel {
  id: string;
  date: string; // YYYY-MM-DD
  source?: string;
  markers: Record<string, number>;
  notes?: string;
}

export interface BodyMeasurementRecord {
  id: string;
  date: string; // YYYY-MM-DD
  measurementsCm: Record<string, number>; // e.g. waist, neck, chest, armLeft, thighLeft...
  bodyFatPct?: number;
  leanMassKg?: number;
  fatMassKg?: number;
  visceralFat?: number;
  bodyWaterL?: number;
}

export interface VerifiedCorrelationInsight {
  id: string;
  layer: 'univariate' | 'missingness' | 'multivariate_ridge' | 'decision_tree';
  feature: string;
  target: string;
  direction: 'positive' | 'negative';
  effectSize: number; // Spearman rho, Cohen's d, standardized beta, or lift
  effectLabel: string; // e.g. "ρ = +0.52", "d = -0.68", "β = +0.41"
  qValue?: number; // Benjamini-Hochberg FDR q-value
  cvBalancedAccuracy?: number; // For CART decision tree layer
  baselineAccuracy?: number;
  sampleSize: number;
  summary: string;
  category: 'habits' | 'medications' | 'biometrics' | 'mood' | 'training' | 'labs';
  /** eunoia-insights-v2 provenance & confounding controls */
  activeWindowStart?: string;
  activeWindowEnd?: string;
  transform?: 'raw' | 'detrended' | 'delta_1d' | 'delta_7d';
  timeAdjusted?: boolean;
  collinearityCluster?: string[];
  possibleArtifact?: boolean;
  sporadicUnloggedCount?: number;
  downtimeDaysExcluded?: number;
}
