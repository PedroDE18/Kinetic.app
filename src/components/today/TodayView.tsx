import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Flame,
  Droplets,
  Play,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  Dumbbell,
  CheckCircle2,
  BedDouble,
  Scale,
  Repeat,
  Check,
  Clock,
  Pill,
  X,
  Zap,
} from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { TabType } from '../Navigation';
import { getContinuousQueueState } from '../../utils/trainingPlan2027';
import {
  calculateWeightTrend,
  formatWeight,
  getLocalDateString,
  getWeekDates,
  calculateConsecutiveStreak,
  sumNutritionTotals,
} from '../../utils/engine';
import { getTranslations, LOCALE_MAP, resolveInitialLanguage } from '../../utils/i18n';
import { getEffectiveDailyTargets } from '../../utils/profileCalculator';
import { computeEatingWindow, computeFastMetrics, formatFastDuration } from '../../utils/fasting';
import { TrendChart } from '../common/TrendChart';
import { QuickLogBar } from './QuickLogBar';

interface TodayViewProps {
  onOpenFoodModal: () => void;
  onOpenWeighInModal: () => void;
  onNavigateTab: (tab: TabType) => void;
  onOpenSleepModal?: () => void;
}

export function TodayView({
  onOpenFoodModal,
  onOpenWeighInModal,
  onNavigateTab,
  onOpenSleepModal,
}: TodayViewProps) {
  const {
    state,
    addWater,
    startWorkout,
    toggleHabitDate,
    cycleMedicationLog,
  } = useFitness();

  const {
    profile,
    weights,
    loggedFoods,
    waterMlToday,
    templates,
    completedWorkouts,
    activeWorkout,
    cardioSessions,
    sleepRecords,
    habits,
    medications,
    fastingConfig,
    activeFast,
    fastingLogs,
  } = state;

  const lang = profile.language || resolveInitialLanguage();
  const t = getTranslations(lang);
  const locale = LOCALE_MAP[lang] || 'en-US';
  const todayStr = useMemo(() => getLocalDateString(), []);

  const [waterToast, setWaterToast] = useState<{ amount: number; message: string } | null>(null);
  const [fastNowMs, setFastNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!activeFast) return;
    setFastNowMs(Date.now());
    const id = setInterval(() => setFastNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeFast]);

  const activeFastMetrics = useMemo(
    () => (activeFast ? computeFastMetrics(activeFast, fastNowMs) : null),
    [activeFast, fastNowMs]
  );

  const eatingWindow = useMemo(
    () => (!activeFast ? computeEatingWindow(fastingConfig, fastingLogs, fastNowMs) : null),
    [activeFast, fastingConfig, fastingLogs, fastNowMs]
  );

  const handleQuickAddWater = (amount: number) => {
    addWater(amount);
    setWaterToast({ amount, message: `Added +${amount} ml water` });
    setTimeout(() => {
      setWaterToast((curr) => (curr?.amount === amount ? null : curr));
    }, 4500);
  };

  const handleUndoWater = () => {
    if (!waterToast) return;
    addWater(-waterToast.amount);
    setWaterToast(null);
  };

  const todayFoods = useMemo(
    () => loggedFoods.filter((f) => f.loggedAt.startsWith(todayStr)),
    [loggedFoods, todayStr]
  );
  const consumed = useMemo(() => sumNutritionTotals(todayFoods), [todayFoods]);

  const weightTrend = useMemo(() => calculateWeightTrend(weights), [weights]);
  const latestWeight = weightTrend[weightTrend.length - 1];
  const previousWeight = weightTrend.length > 7 ? weightTrend[weightTrend.length - 8] : weightTrend[0];
  const weeklyDelta =
    latestWeight && previousWeight
      ? Number((latestWeight.trendWeightKg - previousWeight.trendWeightKg).toFixed(2))
      : 0;

  const isTodayTrainingDay = useMemo(() => {
    if (activeWorkout) return true;
    const workedOutToday = completedWorkouts.some((w) => w.startTime.startsWith(todayStr));
    const cardioToday = cardioSessions.some((c) => c.date === todayStr);
    return workedOutToday || cardioToday;
  }, [activeWorkout, completedWorkouts, cardioSessions, todayStr]);

  const effectiveTargets = useMemo(
    () => getEffectiveDailyTargets(profile.targets, profile.macroCycling, isTodayTrainingDay),
    [profile.targets, profile.macroCycling, isTodayTrainingDay]
  );

  const remainingCals = effectiveTargets.calories - consumed.calories;
  const calPercent = Math.min(Math.round((consumed.calories / Math.max(1, effectiveTargets.calories)) * 100), 100);
  const waterGoalMl = 3000;
  const waterLiters = (waterMlToday / 1000).toFixed(2);

  const weekDays = useMemo(() => {
    const dates = getWeekDates();
    const workoutDateSet = new Set(completedWorkouts.map((w) => w.startTime.split('T')[0]));
    const cardioDateSet = new Set(cardioSessions.map((c) => c.date));
    return dates.map((dateStr) => {
      const d = new Date(`${dateStr}T12:00:00`);
      return {
        dateStr,
        dayName: d.toLocaleDateString(locale, { weekday: 'narrow' }),
        isToday: dateStr === todayStr,
        hasWorkout: workoutDateSet.has(dateStr) || cardioDateSet.has(dateStr),
      };
    });
  }, [completedWorkouts, cardioSessions, todayStr, locale]);

  const queueState = useMemo(
    () => getContinuousQueueState(templates, completedWorkouts),
    [templates, completedWorkouts]
  );
  const scheduledTemplate = queueState.nextTemplate;

  const todayHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const habitsCompletedToday = todayHabits.filter((h) => h.completedDates.includes(todayStr)).length;
  const activeDailyMeds = useMemo(
    () => (medications || []).filter((m) => m.active && m.schedule === 'daily'),
    [medications]
  );
  const latestSleep = sleepRecords[0];

  const greeting = useMemo(() => {
    const hr = new Date().getHours();
    if (hr < 12) return t.today.goodMorning;
    if (hr < 18) return t.today.goodAfternoon;
    return t.today.goodEvening;
  }, [t]);

  const formattedDate = useMemo(() => {
    return new Date().toLocaleDateString(locale, {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
  }, [locale]);

  const sparklineData = useMemo(
    () =>
      weightTrend.slice(-14).map((p) => ({
        xLabel: p.date.slice(5),
        primaryValue: p.trendWeightKg,
        unit: 'kg',
      })),
    [weightTrend]
  );

  return (
    <div className="space-y-4 pb-6 animate-in fade-in duration-200">
      {/* Hydration Undo Toast */}
      {waterToast && (
        <div
          role="status"
          className="fixed top-[calc(max(env(safe-area-inset-top,0px),16px)+56px)] left-4 right-4 max-w-md mx-auto z-50 bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-2xl px-4 py-2.5 shadow-xl flex items-center justify-between text-xs animate-in fade-in slide-in-from-top-2"
        >
          <span className="text-[var(--color-text)] font-medium flex items-center gap-2">
            <Droplets className="w-3.5 h-3.5 text-[var(--color-accent)]" />
            {waterToast.message}
          </span>
          <button
            onClick={handleUndoWater}
            className="text-[var(--color-accent)] font-bold hover:underline px-2 py-0.5 rounded-lg"
          >
            Undo
          </button>
        </div>
      )}

      {/* BLOCK 1: Compact Header + Quick-Log */}
      <header className="px-1 pt-1 space-y-2.5">
        <div>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-[var(--color-text-muted)]">
            {formattedDate}
          </p>
          <h1 className="stoic-title text-2xl sm:text-3xl font-bold text-[var(--color-text)] tracking-tight leading-tight">
            {greeting}, {profile.name.split(' ')[0]}.
          </h1>
        </div>
        <QuickLogBar />
      </header>

      {/* BLOCK 2: Nutrition, Hydration & Fasting */}
      <section className="k-card p-5 space-y-4">
        <div className="flex justify-between items-start gap-2">
          <div>
            <span className="k-section-title flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-[var(--color-accent)]" />
              <span>{t.body.nutrition}</span>
            </span>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="k-display text-3xl text-[var(--color-text)] tabular-nums">
                {consumed.calories}
              </span>
              <span className="text-xs text-[var(--color-text-muted)] tabular-nums">
                / {effectiveTargets.calories} kcal
              </span>
            </div>
            <p className="text-[11px] text-[var(--color-text-subtle)] mt-0.5 tabular-nums">
              {remainingCals >= 0
                ? `${remainingCals} kcal remaining`
                : `${Math.abs(remainingCals)} kcal over target`}
            </p>
          </div>
          <button
            onClick={onOpenFoodModal}
            className="min-h-[40px] px-3 py-1.5 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] text-xs font-bold rounded-xl flex items-center gap-1 active:scale-95 transition-all shadow-xs shrink-0"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span className="capitalize">{t.nav.food}</span>
          </button>
        </div>

        {/* Calorie Progress Bar */}
        <div className="w-full bg-[var(--color-surface-sunken)] rounded-full h-2 overflow-hidden border border-[var(--color-border)]/50">
          <div
            className="h-full bg-[var(--color-accent)] rounded-full transition-all duration-300"
            style={{ width: `${calPercent}%` }}
          />
        </div>

        {/* Macros */}
        <div className="grid grid-cols-3 gap-2">
          <MacroBar
            label="Protein"
            current={consumed.protein}
            target={effectiveTargets.proteinGrams}
            barColor="bg-[var(--color-secondary-accent)]"
            unit="g"
          />
          <MacroBar
            label="Carbs"
            current={consumed.carbs}
            target={effectiveTargets.carbsGrams}
            barColor="bg-[var(--color-warning)]"
            unit="g"
          />
          <MacroBar
            label="Fat"
            current={consumed.fat}
            target={effectiveTargets.fatGrams}
            barColor="bg-[var(--color-accent)]"
            unit="g"
          />
        </div>

        {/* Fasting Status Pill */}
        <button
          type="button"
          onClick={() => onNavigateTab('food')}
          className="w-full px-3 py-2 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]/70 flex items-center justify-between text-xs hover:border-[var(--color-accent)]/50 transition-all"
        >
          <div className="flex items-center gap-2 text-[var(--color-text-muted)]">
            <Clock className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0" />
            <span className="font-semibold text-[var(--color-text)]">
              {activeFast && activeFastMetrics
                ? `${t.fasting.activeFast} (${activeFast.protocol})`
                : `${eatingWindow?.isEatingWindowOpen ? t.fasting.eatingWindowOpen : t.fasting.eatingWindowClosed} (${fastingConfig.protocol})`}
            </span>
          </div>
          <span className="font-mono text-[11px] font-bold text-[var(--color-accent)] tabular-nums">
            {activeFast && activeFastMetrics
              ? formatFastDuration(activeFastMetrics.elapsedMs)
              : eatingWindow?.isEatingWindowOpen && eatingWindow.eatingRemainingMs > 0
                ? formatFastDuration(eatingWindow.eatingRemainingMs)
                : fastingConfig.protocol}
          </span>
        </button>

        {/* Hydration Row */}
        <div className="pt-3 border-t border-[var(--color-border)] flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-[var(--color-text-muted)]">
            <Droplets className="w-4 h-4 text-[var(--color-accent)]" />
            <span className="font-semibold text-[var(--color-text)] tabular-nums">
              {waterLiters} / {(waterGoalMl / 1000).toFixed(1)} L
            </span>
          </div>
          <button
            onClick={() => handleQuickAddWater(250)}
            className="min-h-[34px] px-3 py-1 bg-[var(--color-surface-raised)] hover:bg-[var(--color-border)] border border-[var(--color-border)] text-[var(--color-text)] rounded-xl text-[11px] font-bold active:scale-95 transition-all"
          >
            +250ml
          </button>
        </div>
      </section>

      {/* BLOCK 3: Training, Sleep & Weight */}
      <section className="k-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <span className="k-section-title flex items-center gap-1.5">
            <Dumbbell className="w-3.5 h-3.5 text-[var(--color-accent)]" />
            <span>Physical Training</span>
          </span>
          <button
            onClick={() => onNavigateTab('train')}
            className="text-[11px] font-semibold text-[var(--color-accent)] flex items-center gap-0.5 hover:underline"
          >
            <span>Open Train</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Active / Scheduled Workout Action */}
        {activeWorkout ? (
          <div className="p-3.5 rounded-2xl bg-[var(--color-accent-soft)] border border-[var(--color-accent)]/40 flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent)]">
                Active Session
              </div>
              <div className="text-sm font-bold text-[var(--color-text)]">{activeWorkout.name}</div>
            </div>
            <button
              onClick={() => onNavigateTab('train')}
              className="px-3.5 py-2 bg-[var(--color-accent)] text-[var(--color-on-accent)] rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs active:scale-95 transition-all"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Resume</span>
            </button>
          </div>
        ) : scheduledTemplate ? (
          <div className="p-3.5 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent)]">
                Próxima na Fila Contínua
              </div>
              <div className="text-sm font-bold text-[var(--color-text)] truncate">
                {scheduledTemplate.name}
              </div>
              <div className="text-[11px] text-[var(--color-text-muted)] truncate">
                {(Array.isArray(scheduledTemplate.exercises) ? scheduledTemplate.exercises : []).length} exercícios
                {scheduledTemplate.alliedCardio ? ` · ${scheduledTemplate.alliedCardio}` : ''}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {(Array.isArray(scheduledTemplate.exercises) ? scheduledTemplate.exercises : []).some((e) => e.isExpress) && (
                <button
                  type="button"
                  onClick={() => {
                    startWorkout(scheduledTemplate.id, { expressOnly: true });
                    onNavigateTab('train');
                  }}
                  className="min-h-[38px] px-2.5 py-1.5 bg-[var(--color-surface-raised)] border border-[var(--color-border)] hover:border-[var(--color-accent)] text-[var(--color-text)] rounded-xl text-[11px] font-semibold flex items-center gap-1 active:scale-95 transition-all"
                >
                  <Zap className="w-3 h-3 text-[var(--color-accent)]" />
                  <span>Express</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  startWorkout(scheduledTemplate.id);
                  onNavigateTab('train');
                }}
                className="min-h-[38px] px-3.5 py-1.5 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs active:scale-95 transition-all"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Start</span>
              </button>
            </div>
          </div>
        ) : null}

        {/* 7-Day Cadence Strip */}
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {weekDays.map((day) => (
            <div
              key={day.dateStr}
              className={`py-1.5 rounded-xl border text-[10px] font-bold transition-all ${
                day.hasWorkout
                  ? 'bg-[var(--color-accent-soft)] border-[var(--color-accent)]/40 text-[var(--color-accent)]'
                  : day.isToday
                    ? 'bg-[var(--color-surface-raised)] border-[var(--color-border)] text-[var(--color-text)]'
                    : 'bg-[var(--color-surface-sunken)] border-transparent text-[var(--color-text-subtle)]'
              }`}
            >
              <div>{day.dayName}</div>
              <div className="mt-0.5 flex justify-center">
                {day.hasWorkout ? (
                  <CheckCircle2 className="w-3 h-3 text-[var(--color-accent)]" />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-border)] my-[3px]" />
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Recovery & Weight Quick Cards */}
        <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-[var(--color-border)]">
          <button
            type="button"
            onClick={() => (onOpenSleepModal ? onOpenSleepModal() : onNavigateTab('progress'))}
            className="p-3 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-left hover:border-[var(--color-accent)]/50 transition-all active:scale-[0.98]"
          >
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-subtle)]">
              <span className="flex items-center gap-1">
                <BedDouble className="w-3 h-3 text-[var(--color-accent)]" />
                Sleep
              </span>
              <Plus className="w-3 h-3 text-[var(--color-text-muted)]" />
            </div>
            <div className="text-base font-black text-[var(--color-text)] mt-1 tabular-nums">
              {latestSleep
                ? `${Math.floor(latestSleep.durationMinutes / 60)}h ${latestSleep.durationMinutes % 60}m`
                : 'Log sleep'}
            </div>
            <div className="text-[10px] text-[var(--color-text-muted)] truncate">
              {latestSleep ? `${latestSleep.date} • ${latestSleep.restfulness}` : 'Tap to record'}
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenWeighInModal}
            className="p-3 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-left hover:border-[var(--color-accent)]/50 transition-all active:scale-[0.98]"
          >
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-subtle)]">
              <span className="flex items-center gap-1">
                <Scale className="w-3 h-3 text-[var(--color-accent)]" />
                Weight
              </span>
              {weeklyDelta !== 0 ? (
                <span className="flex items-center gap-0.5 text-[var(--color-accent)]">
                  {weeklyDelta < 0 ? <TrendingDown className="w-3 h-3" /> : <TrendingUp className="w-3 h-3" />}
                  {weeklyDelta > 0 ? `+${weeklyDelta}` : weeklyDelta}
                </span>
              ) : (
                <Plus className="w-3 h-3 text-[var(--color-text-muted)]" />
              )}
            </div>
            <div className="text-base font-black text-[var(--color-text)] mt-1 tabular-nums">
              {latestWeight ? formatWeight(latestWeight.trendWeightKg, profile.unitSystem) : 'Log weight'}
            </div>
            {sparklineData.length >= 2 ? (
              <div className="mt-1 h-5">
                <TrendChart title="Weight Sparkline" data={sparklineData} height={20} compact showAreaGradient={false} />
              </div>
            ) : (
              <div className="text-[10px] text-[var(--color-text-muted)]">Tap to weigh in</div>
            )}
          </button>
        </div>
      </section>

      {/* BLOCK 4: Today's Habits Checklist */}
      <section className="k-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="k-section-title flex items-center gap-1.5">
            <Repeat className="w-3.5 h-3.5 text-[var(--color-accent)]" />
            <span>Today&apos;s Habits</span>
          </span>
          <div className="flex items-center gap-2">
            {todayHabits.length > 0 && (
              <span className="text-[11px] font-bold text-[var(--color-accent)] tabular-nums">
                {habitsCompletedToday}/{todayHabits.length}
              </span>
            )}
            <button
              onClick={() => onNavigateTab('mind')}
              className="text-[11px] font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-accent)] flex items-center gap-0.5"
            >
              <span>Manage</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {todayHabits.length === 0 ? (
          <button
            type="button"
            onClick={() => onNavigateTab('mind')}
            className="w-full p-3.5 rounded-2xl border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-muted)] hover:border-[var(--color-accent)]/50 transition-all text-center"
          >
            No active habits yet — design your daily habits in Mind.
          </button>
        ) : (
          <div className="space-y-2">
            {todayHabits.map((habit) => {
              const isDone = habit.completedDates.includes(todayStr);
              const streak = calculateConsecutiveStreak(habit.completedDates);
              return (
                <button
                  key={habit.id}
                  type="button"
                  onClick={() => toggleHabitDate(habit.id, todayStr)}
                  className={`w-full p-3 rounded-2xl border flex items-center justify-between gap-3 text-left transition-all active:scale-[0.99] ${
                    isDone
                      ? 'bg-[var(--color-surface-sunken)] border-[var(--color-accent)]/40'
                      : 'bg-[var(--color-surface-sunken)]/60 border-[var(--color-border)] hover:border-[var(--color-accent)]/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-all ${
                        isDone
                          ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                          : 'border-2 border-[var(--color-border)]'
                      }`}
                    >
                      {isDone && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>
                    <span
                      className={`text-xs font-semibold truncate ${
                        isDone ? 'text-[var(--color-text-muted)] line-through' : 'text-[var(--color-text)]'
                      }`}
                    >
                      {habit.title}
                    </span>
                  </div>
                  {streak > 0 && (
                    <span className="text-[10px] font-bold text-[var(--color-accent)] shrink-0 tabular-nums">
                      {streak}d
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Compact Daily Medications Strip (only renders when user has active daily meds) */}
        {activeDailyMeds.length > 0 && (
          <div className="pt-2 border-t border-[var(--color-border)]/70 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              <span className="flex items-center gap-1.5">
                <Pill className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                <span>Daily Medications</span>
              </span>
              <span className="tabular-nums text-[var(--color-accent)]">
                {activeDailyMeds.filter((m) => m.logs?.[todayStr] === 'taken').length}/{activeDailyMeds.length}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeDailyMeds.map((med) => {
                const st = med.logs?.[todayStr];
                return (
                  <button
                    key={med.id}
                    type="button"
                    onClick={() => cycleMedicationLog(med.id, todayStr)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                      st === 'taken'
                        ? 'bg-[var(--color-success)]/15 border-[var(--color-success)]/50 text-[var(--color-text)]'
                        : st === 'missed'
                        ? 'bg-[var(--color-danger)]/15 border-[var(--color-danger)]/50 text-[var(--color-text-muted)]'
                        : 'bg-[var(--color-surface-sunken)] border-[var(--color-border)] text-[var(--color-text)]'
                    }`}
                  >
                    {st === 'taken' ? (
                      <Check className="w-3.5 h-3.5 text-[var(--color-success)] stroke-[3]" />
                    ) : st === 'missed' ? (
                      <X className="w-3.5 h-3.5 text-[var(--color-danger)] stroke-[3]" />
                    ) : (
                      <span className="w-2.5 h-2.5 rounded-full border border-[var(--color-text-subtle)]" />
                    )}
                    <span>{med.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function MacroBar({
  label,
  current,
  target,
  barColor,
  unit,
}: {
  label: string;
  current: number;
  target: number;
  barColor: string;
  unit: string;
}) {
  const pct = Math.min(Math.round((current / Math.max(1, target)) * 100), 100);
  return (
    <div className="bg-[var(--color-surface-raised)] p-2.5 rounded-xl border border-[var(--color-border)]/60">
      <div className="text-[10px] font-medium text-[var(--color-text-subtle)] uppercase tracking-wider">
        {label}
      </div>
      <div className="text-xs font-bold text-[var(--color-text)] mt-0.5 tabular-nums">
        {Number(current.toFixed(1))}{' '}
        <span className="text-[10px] font-normal text-[var(--color-text-subtle)]">
          / {target}
          {unit}
        </span>
      </div>
      <div className="w-full bg-[var(--color-border)] rounded-full h-1 mt-1.5 overflow-hidden">
        <div
          className={`h-full ${barColor} rounded-full transition-all duration-300`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
