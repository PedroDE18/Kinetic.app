import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Flame,
  Droplets,
  Play,
  Sparkles,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  Dumbbell,
  CheckCircle2,
  BedDouble,
  Footprints,
  Feather,
  Sliders,
  Compass,
  Repeat,
  Moon,
  Check,
  Clock,
} from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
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
  onOpenWeeklyReview: () => void;
  onNavigateTab: (tab: 'progress' | 'systems' | 'today' | 'body' | 'mind') => void;
  onOpenSleepModal?: () => void;
  onOpenMoodCheckIn?: () => void;
}

export function TodayView({
  onOpenFoodModal,
  onOpenWeighInModal,
  onOpenWeeklyReview,
  onNavigateTab,
  onOpenSleepModal,
  onOpenMoodCheckIn,
}: TodayViewProps) {
  const {
    state,
    addWater,
    startWorkout,
    getScheduledDayForDate,
    setDailyIntention,
    toggleHabitDate,
    toggleTaskCompleted,
  } = useFitness();

  const {
    profile,
    loggedFoods,
    weights,
    completedWorkouts,
    activeWorkout,
    reviews,
    waterMlToday,
    templates,
    habits,
    tasks,
    sleepRecords,
    reflections,
    frictionInterventions,
    fastingConfig,
    activeFast,
    fastingLogs,
  } = state;

  const [fastNowMs, setFastNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!activeFast) return;
    const tick = () => setFastNowMs(Date.now());
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeFast]);

  const activeFastMetrics = useMemo(
    () => (activeFast ? computeFastMetrics(activeFast, fastNowMs) : null),
    [activeFast, fastNowMs]
  );
  const eatingWindowState = useMemo(
    () => (!activeFast ? computeEatingWindow(fastingConfig, fastingLogs, fastNowMs) : null),
    [activeFast, fastingConfig, fastingLogs, fastNowMs]
  );

  const todayStr = useMemo(() => getLocalDateString(), []);
  const [waterToast, setWaterToast] = useState<{ amount: number; message: string } | null>(null);

  // Daily Intention State (resets automatically on a new calendar day)
  const isStaleIntention = Boolean(profile.dailyIntentionDate && profile.dailyIntentionDate !== todayStr);
  const activeIntention = !isStaleIntention && profile.dailyIntention ? profile.dailyIntention : '';
  const [intentionText, setIntentionText] = useState(activeIntention);
  const [isEditingIntention, setIsEditingIntention] = useState(!activeIntention);

  useEffect(() => {
    setIntentionText(activeIntention);
    setIsEditingIntention(!activeIntention);
  }, [activeIntention]);

  const handleSaveIntention = (e: React.FormEvent) => {
    e.preventDefault();
    setDailyIntention(intentionText.trim());
    setIsEditingIntention(false);
  };

  const handleQuickAddWater = (amount: number) => {
    addWater(amount);
    setWaterToast({ amount, message: `Added +${amount} ml water` });
    setTimeout(() => {
      setWaterToast((curr: { amount: number; message: string } | null) =>
        curr?.amount === amount ? null : curr
      );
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
  const weeklyDelta = latestWeight && previousWeight
    ? Number((latestWeight.trendWeightKg - previousWeight.trendWeightKg).toFixed(2))
    : 0;

  // Today's scheduled routine
  const scheduledDay = useMemo(() => getScheduledDayForDate(todayStr), [getScheduledDayForDate, todayStr]);
  const isTrainingDay = scheduledDay?.type === 'training';
  const scheduledTemplate = useMemo(
    () => templates.find((t) => t.id === scheduledDay?.templateId) || templates[0],
    [templates, scheduledDay]
  );

  const isTodayTraining = isTrainingDay || completedWorkouts.some((w) => w.startTime.startsWith(todayStr));

  const effectiveTargets = useMemo(() => {
    return getEffectiveDailyTargets(profile.targets, profile.macroCycling, isTodayTraining);
  }, [profile.targets, profile.macroCycling, isTodayTraining]);

  const remainingCals = effectiveTargets.calories - consumed.calories;
  const isOverTarget = remainingCals < 0;
  const calPercent = Math.min(Math.round((consumed.calories / effectiveTargets.calories) * 100), 100);

  const pendingReview = reviews.find((r) => r.status === 'pending');

  // Sleep and reflection signals for Today
  const recentSleep = sleepRecords[0];
  const todayMorningReflection = reflections.find((r) => r.date === todayStr && r.type === 'morning');
  const latestMoodReflection = reflections
    .filter((r) => r.affectiveWeather)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];

  // Habits and Tasks for Today
  const activeHabits = habits.filter((h) => !h.archived);
  const todayHabits = activeHabits.slice(0, 4);
  const completedHabitsCount = activeHabits.filter((h) => h.completedDates.includes(todayStr)).length;
  const highPriorityTasks = tasks.filter((t) => !t.isCompleted).slice(0, 3);
  const activeFrictionTip = frictionInterventions.find((f) => f.status === 'active' || f.status === 'experimenting');

  const lang = profile.language || resolveInitialLanguage();
  const t = getTranslations(lang);
  const dateLocale = LOCALE_MAP[lang] || 'en-US';

  // Weekly consistency: Mon..Sun of current week
  const weekDays = useMemo(() => {
    return getWeekDates().map((ds) => {
      const d = new Date(`${ds}T12:00:00`);
      const completed = completedWorkouts.some((w) => (w.startTime || '').startsWith(ds));
      const scheduled = (state.weeklySchedule || []).find((s) => s.dayIndex === d.getDay());
      return {
        date: ds,
        label: d.toLocaleDateString(dateLocale, { weekday: 'narrow' }),
        completed,
        isTraining: scheduled?.type === 'training',
      };
    });
  }, [completedWorkouts, state.weeklySchedule, dateLocale]);

  const trainingDaysThisWeek = weekDays.filter((d) => d.isTraining).length;
  const completedTrainingDays = weekDays.filter((d) => d.completed).length;

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return t.today.goodMorning;
    if (hour < 18) return t.today.goodAfternoon;
    return t.today.goodEvening;
  }, [t]);

  return (
    <div className="space-y-4 pb-6 animate-in fade-in duration-200">
      {/* Editorial Header */}
      <header className="px-1 pt-1 pb-0.5">
        <h1 className="stoic-title text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text)]">
          {t.nav.today}.
        </h1>
        <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
          {new Date().toLocaleDateString(dateLocale, { weekday: 'long', month: 'long', day: 'numeric' })} • {greeting.toLowerCase()}, {profile.name?.split(' ')[0] || t.today.friend.toLowerCase()}.
        </p>
      </header>

      {/* Daily Intention Card (Grounding in Deliberate Action) */}
      <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl shadow-xs transition-all space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase font-bold tracking-wider text-[var(--color-accent)] flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5" />
            <span>{t.today.dailyIntention}</span>
          </span>
          {!isEditingIntention && (
            <button
              onClick={() => setIsEditingIntention(true)}
              className="text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-accent)] font-medium transition-colors"
            >
              {t.today.refine}
            </button>
          )}
        </div>

        {isEditingIntention ? (
          <form onSubmit={handleSaveIntention} className="space-y-2 pt-1">
            <input
              type="text"
              value={intentionText}
              onChange={(e) => setIntentionText(e.target.value)}
              placeholder={t.today.dailyIntentionPrompt}
              className="w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl px-3.5 py-2 text-xs text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)] font-serif italic"
            />
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                className="px-3.5 py-1.5 bg-[var(--color-accent)] text-[var(--color-on-accent)] rounded-xl text-xs font-bold shadow-xs active:scale-95 transition-all"
              >
                {t.today.setIntention}
              </button>
            </div>
          </form>
        ) : (
          <p className="text-xs font-serif italic text-[var(--color-text)] leading-relaxed pt-0.5">
            "{activeIntention || (lang === 'pt-BR' ? 'Viva deliberadamente hoje; diferencie o que está sob seu controle do que não está.' : 'Live deliberately today; differentiate what is in your control from what is not.')}"
          </p>
        )}
      </section>

      {/* Flourishing Signals 2x2 Grid - Spacious & Legible */}
      <section className="grid grid-cols-2 gap-2.5 sm:gap-3">
        {/* Mind Signal */}
        <button
          onClick={() => onNavigateTab('mind')}
          className="p-3.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl text-left space-y-1.5 hover:border-[var(--color-accent)]/50 transition-all active:scale-[0.98] shadow-xs"
        >
          <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)] font-medium">
            <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10px] text-[var(--color-accent)]">
              <Feather className="w-3.5 h-3.5" /> Mind
            </span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                todayMorningReflection
                  ? 'bg-[var(--color-success)]/10 text-[var(--color-success)] border-[var(--color-success)]/20'
                  : 'bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border)]'
              }`}
            >
              {todayMorningReflection ? 'Audited' : 'Pending'}
            </span>
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold text-[var(--color-text)]">
              {todayMorningReflection ? 'Morning Audited' : 'Evening Reflection'}
            </div>
            <div className="text-[10px] text-[var(--color-text-subtle)] mt-0.5">
              {todayMorningReflection ? 'Virtue aligned today' : 'Tap to examine thoughts'}
            </div>
          </div>
        </button>

        {/* Recovery / Sleep Signal */}
        <button
          onClick={() => (onOpenSleepModal ? onOpenSleepModal() : onNavigateTab('body'))}
          className="p-3.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl text-left space-y-1.5 hover:border-[var(--color-accent)]/50 transition-all active:scale-[0.98] shadow-xs"
        >
          <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)] font-medium">
            <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10px] text-[var(--color-accent)]">
              <Moon className="w-3.5 h-3.5" /> Sleep
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border border-[var(--color-border)]">
              {recentSleep ? `${(recentSleep.durationMinutes / 60).toFixed(1)}h` : 'Log'}
            </span>
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold text-[var(--color-text)]">
              {recentSleep
                ? `${recentSleep.restfulness.charAt(0).toUpperCase() + recentSleep.restfulness.slice(1)} rest`
                : 'Log last night'}
            </div>
            <div className="text-[10px] text-[var(--color-text-subtle)] mt-0.5">
              {recentSleep ? `${recentSleep.durationMinutes} mins restorative` : 'Track sleep recovery'}
            </div>
          </div>
        </button>

        {/* Systems Signal */}
        <button
          onClick={() => onNavigateTab('systems')}
          className="p-3.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl text-left space-y-1.5 hover:border-[var(--color-accent)]/50 transition-all active:scale-[0.98] shadow-xs"
        >
          <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)] font-medium">
            <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10px] text-[var(--color-accent)]">
              <Repeat className="w-3.5 h-3.5" /> Habits
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border border-[var(--color-border)]">
              {completedHabitsCount}/{activeHabits.length}
            </span>
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold text-[var(--color-text)]">
              {activeHabits.length > 0 ? `${Math.round((completedHabitsCount / activeHabits.length) * 100)}% Complete` : 'No Habits'}
            </div>
            <div className="text-[10px] text-[var(--color-text-subtle)] mt-0.5">
              {activeHabits.length - completedHabitsCount > 0
                ? `${activeHabits.length - completedHabitsCount} habits remaining`
                : 'All daily habits executed'}
            </div>
          </div>
        </button>

        {/* Nutrition Signal */}
        <button
          onClick={() => onNavigateTab('body')}
          className="p-3.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl text-left space-y-1.5 hover:border-[var(--color-accent)]/50 transition-all active:scale-[0.98] shadow-xs"
        >
          <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)] font-medium">
            <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10px] text-[var(--color-accent)]">
              <Flame className="w-3.5 h-3.5" /> Energy
            </span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                isOverTarget
                  ? 'bg-[var(--color-danger)]/10 text-[var(--color-danger)] border-[var(--color-danger)]/20'
                  : 'bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border)]'
              }`}
            >
              {isOverTarget ? `${Math.abs(remainingCals)} over` : `${remainingCals} left`}
            </span>
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold text-[var(--color-text)]">
              {consumed.calories} / {effectiveTargets.calories} kcal
            </div>
            <div className="text-[10px] text-[var(--color-text-subtle)] mt-0.5">
              {calPercent}% of daily budget
            </div>
          </div>
        </button>
      </section>

      {/* Intermittent Fasting Status Bar */}
      <button
        type="button"
        onClick={() => onNavigateTab('body')}
        className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-accent)]/50 rounded-2xl p-3.5 flex items-center justify-between text-left shadow-xs transition-all active:scale-[0.99]"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center border bg-[var(--color-surface-raised)] border-[var(--color-border)] text-[var(--color-accent)]">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold tracking-wider text-[var(--color-text-subtle)]">
              {t.fasting.title} · {activeFast ? activeFast.protocol : fastingConfig.protocol}
            </div>
            <div className="text-xs font-bold text-[var(--color-text)] tabular-nums">
              {activeFast && activeFastMetrics
                ? `${t.fasting.activeFast}: ${formatFastDuration(activeFastMetrics.elapsedMs)}`
                : eatingWindowState?.isEatingWindowOpen
                  ? t.fasting.eatingWindowOpen
                  : t.fasting.eatingWindowClosed}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent)] tabular-nums">
          <span>
            {activeFast && activeFastMetrics
              ? `${activeFastMetrics.progressPct}%`
              : `${fastingConfig.fastingHours}h/${fastingConfig.eatingHours}h`}
          </span>
          <ChevronRight className="w-4 h-4" />
        </div>
      </button>

      {/* Standalone Stoic Emotional Weather */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-3.5 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center border transition-colors bg-[var(--color-surface-raised)] border-[var(--color-border)] text-[var(--color-accent)]"
          >
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold tracking-wider text-[var(--color-text-subtle)]">
              {lang === 'pt-BR' ? 'Clima Afetivo Estóico' : 'Stoic Emotional Weather'}
            </div>
            <div className="text-xs font-bold text-[var(--color-text)] capitalize">
              {latestMoodReflection?.specificEmotion
                ? `${latestMoodReflection.specificEmotion} • ${latestMoodReflection.affectiveWeather}`
                : lang === 'pt-BR'
                ? 'Como você está se sentindo?'
                : 'How are you feeling right now?'}
            </div>
          </div>
        </div>

        {onOpenMoodCheckIn && (
          <button
            onClick={onOpenMoodCheckIn}
            className="px-3 py-1.5 rounded-xl bg-[var(--color-surface-raised)] hover:bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-accent)] active:scale-95 transition-all shadow-xs"
          >
            {latestMoodReflection?.date === todayStr
              ? lang === 'pt-BR'
                ? 'Atualizar'
                : 'Update'
              : lang === 'pt-BR'
              ? 'Check-in'
              : 'Check In'}
          </button>
        )}
      </section>

      {/* Natural Language Quick-Log Bar */}
      <QuickLogBar />

      {/* Pending Review Alert (if any) */}
      {pendingReview && (
        <button
          onClick={onOpenWeeklyReview}
          aria-label="Open Weekly Macro Check-in"
          className="w-full text-left p-4 rounded-2xl bg-[var(--color-accent-soft)] border border-[var(--color-accent)]/30 text-[var(--color-text)] flex items-center justify-between transition-all active:scale-[0.99] shadow-xs"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--color-surface)] flex items-center justify-center shrink-0 text-[var(--color-accent)] shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-accent)]">
                Weekly Review Proposal Ready
              </div>
              <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                Expenditure calculated • Macro adjustment recommendation
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[var(--color-text-subtle)] shrink-0" />
        </button>
      )}

      {/* TODAY'S DISCIPLINES (HABITS & PRIORITY TASKS) */}
      {(todayHabits.length > 0 || highPriorityTasks.length > 0) && (
        <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="k-section-title flex items-center gap-1.5">
              <Repeat className="w-3.5 h-3.5 text-[var(--color-accent)]" />
              <span>Today's Disciplines</span>
            </span>
            <button
              onClick={() => onNavigateTab('systems')}
              className="text-[11px] text-[var(--color-accent)] font-semibold hover:underline flex items-center gap-0.5"
            >
              <span>Systems</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>

          {/* Habits */}
          {todayHabits.length > 0 && (
            <div className="space-y-1.5">
              {todayHabits.map((habit) => {
                const isCompleted = habit.completedDates.includes(todayStr);
                return (
                  <div
                    key={habit.id}
                    className="flex items-center justify-between p-2.5 bg-[var(--color-surface-sunken)] rounded-xl border border-[var(--color-border)]/60 text-xs"
                  >
                    <button
                      onClick={() => toggleHabitDate(habit.id, todayStr)}
                      className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                    >
                      <div
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-all ${
                          isCompleted
                            ? 'bg-[var(--color-accent)] border-[var(--color-accent)] text-[var(--color-on-accent)]'
                            : 'border-[var(--color-border)] hover:border-[var(--color-accent)]'
                        }`}
                      >
                        {isCompleted && <Check className="w-3 h-3 stroke-[2.5]" />}
                      </div>
                      <div className="min-w-0">
                        <span className={`font-semibold block truncate ${isCompleted ? 'line-through opacity-50' : 'text-[var(--color-text)]'}`}>
                          {habit.title}
                        </span>
                        {habit.minimumViableAction && (
                          <div className="text-[10px] text-[var(--color-text-muted)] font-serif italic truncate">
                            Fallback: {habit.minimumViableAction}
                          </div>
                        )}
                      </div>
                    </button>
                    <span className="text-[10px] font-medium text-[var(--color-text-subtle)] pl-2 shrink-0">
                      {calculateConsecutiveStreak(habit.completedDates)}d streak
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Priority Tasks */}
          {highPriorityTasks.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-subtle)] px-0.5">
                Priority Tasks
              </div>
              {highPriorityTasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between p-2.5 bg-[var(--color-surface-sunken)] rounded-xl border border-[var(--color-border)]/60 text-xs"
                >
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <button
                      onClick={() => toggleTaskCompleted(t.id)}
                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                        t.isCompleted
                          ? 'bg-[var(--color-accent)] border-[var(--color-accent)] text-[var(--color-on-accent)]'
                          : 'border-[var(--color-border)] hover:border-[var(--color-accent)]'
                      }`}
                    >
                      {t.isCompleted && <Check className="w-3 h-3 stroke-[2.5]" />}
                    </button>
                    <span className="font-semibold text-[var(--color-text)] truncate">{t.title}</span>
                  </div>
                  <span className="px-1.5 py-0.5 bg-[var(--color-surface-raised)] text-[var(--color-text-muted)] rounded text-[9px] font-bold uppercase tracking-wider shrink-0 ml-2">
                    {t.area}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Active Friction Intervention Nudge */}
          {activeFrictionTip && (
            <div className="pt-2 border-t border-[var(--color-border)] text-xs space-y-0.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-bold text-[var(--color-accent)] flex items-center gap-1">
                  <Sliders className="w-3 h-3" />
                  <span>Environment: {activeFrictionTip.title}</span>
                </span>
                <span className="text-[var(--color-text-subtle)] capitalize">{activeFrictionTip.category}</span>
              </div>
              <p className="text-[11px] text-[var(--color-text-muted)] leading-relaxed">
                {activeFrictionTip.mechanism}
              </p>
            </div>
          )}
        </section>
      )}

      {/* TODAY'S TRAINING PLAN & WEEKLY CADENCE */}
      <section className="k-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <span className="k-section-title">Physical Training</span>
          <span
            className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
              isTrainingDay
                ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)] border-[var(--color-accent)]/30'
                : 'bg-[var(--color-surface-raised)] text-[var(--color-text-muted)] border-[var(--color-border)]'
            }`}
          >
            {isTrainingDay ? 'Training Day' : scheduledDay?.type === 'active_recovery' ? 'Active Recovery' : 'Rest Day'}
          </span>
        </div>

        {isTrainingDay ? (
          <div>
            <h2 className="k-display text-xl text-[var(--color-text)]">
              {scheduledTemplate?.name || scheduledDay?.focusName || 'Training Session'}
            </h2>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              {scheduledDay?.focusName || 'Scheduled strength session'} • {scheduledTemplate?.exercises?.length || 0} exercises
            </p>

            {activeWorkout ? (
              <>
                <p className="text-xs text-[var(--color-text-subtle)] mt-2">
                  In progress • {activeWorkout.exercises.length} exercises • started{' '}
                  {new Date(activeWorkout.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
                <button
                  onClick={() => onNavigateTab('body')}
                  className="min-h-[48px] mt-3.5 w-full py-3 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] font-semibold rounded-2xl text-sm flex items-center justify-center gap-2 active:scale-[0.99] transition-all shadow-sm"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Resume Workout</span>
                </button>
              </>
            ) : (
              <button
                onClick={() => {
                  startWorkout(scheduledTemplate?.id || scheduledDay?.templateId);
                  onNavigateTab('body');
                }}
                className="min-h-[48px] mt-3.5 w-full py-3 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] font-semibold rounded-2xl text-sm flex items-center justify-center gap-2 active:scale-[0.99] transition-all shadow-sm"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Workout</span>
              </button>
            )}
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[var(--color-surface-raised)] flex items-center justify-center text-[var(--color-text-muted)]">
                {scheduledDay?.type === 'active_recovery' ? <Footprints className="w-5 h-5" /> : <BedDouble className="w-5 h-5" />}
              </div>
              <div>
                <h2 className="k-display text-base sm:text-lg text-[var(--color-text)]">
                  {scheduledDay?.focusName || 'Rest & Recovery'}
                </h2>
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  {scheduledDay?.type === 'active_recovery'
                    ? 'Light movement and mobility. Keep it easy.'
                    : 'No structured training. Prioritize sleep, nutrition, and reflection.'}
                </p>
              </div>
            </div>
            <div className="mt-3.5 grid grid-cols-2 gap-2">
              <button
                onClick={() => handleQuickAddWater(250)}
                className="min-h-[44px] py-2.5 rounded-xl bg-[var(--color-surface-raised)] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-semibold flex items-center justify-center gap-2 active:scale-95 transition-all"
              >
                <Droplets className="w-4 h-4 text-[var(--color-info)]" />
                <span>+250 ml Water</span>
              </button>
              <button
                onClick={onOpenFoodModal}
                className="min-h-[44px] py-2.5 rounded-xl bg-[var(--color-surface-raised)] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-semibold flex items-center justify-center gap-2 active:scale-95 transition-all"
              >
                <Plus className="w-4 h-4 text-[var(--color-accent)]" />
                <span>Log a Meal</span>
              </button>
            </div>
          </div>
        )}

        {/* Weekly Consistency Cadence Strip */}
        <div className="pt-3 border-t border-[var(--color-border)] space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-subtle)]">Weekly Cadence</span>
            <span className="tabular-nums">
              {completedTrainingDays} / {trainingDaysThisWeek} days completed
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {weekDays.map((d) => (
              <div key={d.date} className="flex flex-col items-center gap-1">
                <span className="text-[9px] font-semibold text-[var(--color-text-subtle)]">{d.label}</span>
                <div
                  className={`w-full aspect-square rounded-lg flex items-center justify-center text-xs font-bold border transition-colors ${
                    d.completed
                      ? 'bg-[var(--color-success-soft)] border-[var(--color-success)]/40 text-[var(--color-success)]'
                      : d.isTraining
                      ? 'bg-[var(--color-surface-raised)] border-[var(--color-border)] text-[var(--color-text-subtle)]'
                      : 'bg-transparent border-[var(--color-border-subtle)] text-[var(--color-text-subtle)]'
                  }`}
                >
                  {d.completed ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : d.isTraining ? (
                    <Dumbbell className="w-3 h-3 opacity-60" />
                  ) : (
                    <span className="text-[8px] opacity-40">·</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Nutrition summary */}
      <section className="k-card p-5 space-y-4">
        <div className="flex justify-between items-start">
          <div>
            <span className="k-section-title flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-[var(--color-accent)]" />
              Daily Nutrition
            </span>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="k-display text-3xl text-[var(--color-text)] tabular-nums">{consumed.calories}</span>
              <span className="text-xs text-[var(--color-text-muted)] tabular-nums">/ {effectiveTargets.calories} kcal</span>
              {profile.macroCycling?.enabled && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text-muted)] font-medium ml-1">
                  {isTodayTraining ? (lang === 'pt-BR' ? 'Treino' : 'Training') : (lang === 'pt-BR' ? 'Descanso' : 'Rest')}
                </span>
              )}
            </div>
          </div>
          <div
            className={`px-3 py-1 rounded-full text-xs font-semibold ${
              isOverTarget
                ? 'bg-[var(--color-warning-soft)] text-[var(--color-warning)] border border-[var(--color-warning)]/30'
                : 'bg-[var(--color-accent-soft)] text-[var(--color-accent)] border border-[var(--color-accent)]/30'
            }`}
          >
            {isOverTarget ? `${Math.abs(remainingCals)} over` : `${remainingCals} left`}
          </div>
        </div>

        <div className="w-full bg-[var(--color-surface-raised)] rounded-full h-1.5 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500 bg-[var(--color-accent)]"
            style={{ width: `${calPercent}%` }}
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <MacroBar label="Protein" current={consumed.protein} target={effectiveTargets.proteinGrams} barColor="bg-[var(--color-secondary-accent)]" unit="g" />
          <MacroBar label="Carbs" current={consumed.carbs} target={effectiveTargets.carbsGrams} barColor="bg-[var(--color-warning)]" unit="g" />
          <MacroBar label="Fat" current={consumed.fat} target={effectiveTargets.fatGrams} barColor="bg-[var(--color-accent)]" unit="g" />
        </div>

        {/* Hydration */}
        <div className="pt-3 border-t border-[var(--color-border)] flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-[var(--color-text-muted)]">
            <Droplets className="w-4 h-4 text-[var(--color-info)]" />
            <span className="font-semibold">Hydration</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-[var(--color-text)] tabular-nums">
              {(waterMlToday / 1000).toFixed(2)} / {(profile.targets.waterMl / 1000).toFixed(1)} L
            </span>
            <button
              onClick={() => handleQuickAddWater(250)}
              aria-label="Add 250ml water"
              className="px-2.5 py-1 bg-[var(--color-surface-raised)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold rounded-lg text-xs active:scale-95 transition-all"
            >
              +250ml
            </button>
          </div>
        </div>

        {/* Quick Water Undo Toast */}
        {waterToast && (
          <div className="p-2 rounded-xl bg-[var(--color-surface-raised)] border border-[var(--color-info)]/30 text-xs flex items-center justify-between text-[var(--color-text)] animate-fade-in">
            <span className="text-[11px] text-[var(--color-info)] font-semibold flex items-center gap-1.5">
              <Droplets className="w-3.5 h-3.5" />
              {waterToast.message}
            </span>
            <button
              onClick={handleUndoWater}
              className="text-[10px] font-bold text-[var(--color-accent)] hover:underline px-2 py-0.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]"
            >
              Undo
            </button>
          </div>
        )}
      </section>

      {/* Weight trend */}
      <section
        onClick={onOpenWeighInModal}
        className="k-card p-5 cursor-pointer transition-all active:scale-[0.99]"
      >
        <div className="flex justify-between items-start mb-2">
          <div>
            <span className="k-section-title">Weight Trend</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="k-display text-2xl text-[var(--color-text)]">
                {latestWeight ? formatWeight(latestWeight.trendWeightKg, profile.unitSystem) : '--'}
              </span>
              <span className="text-xs text-[var(--color-text-muted)]">
                scale {latestWeight ? formatWeight(latestWeight.actualWeightKg, profile.unitSystem) : '--'}
              </span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase font-bold text-[var(--color-text-subtle)]">7-Day Change</div>
            <div
              className={`text-xs font-semibold flex items-center justify-end gap-0.5 mt-0.5 ${
                weeklyDelta <= 0 ? 'text-[var(--color-success)]' : 'text-[var(--color-accent)]'
              }`}
            >
              {weeklyDelta <= 0 ? <TrendingDown className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
              <span className="tabular-nums">
                {weeklyDelta > 0 ? `+${weeklyDelta}` : weeklyDelta} {profile.unitSystem === 'metric' ? 'kg' : 'lb'}
              </span>
            </div>
          </div>
        </div>
        <div className="h-14 w-full pt-1">
          <TrendChart
            title="14-Day Weight Trend"
            compact
            height={56}
            showAreaGradient={false}
            emptyMessage="Collecting weigh-ins…"
            data={weightTrend.slice(-14).map((p) => ({
              xLabel: p.date.slice(5),
              primaryValue: p.actualWeightKg,
            }))}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--color-text-subtle)] pt-2 border-t border-[var(--color-border)]">
          <span>Tap to record today's weigh-in</span>
          <span className="text-[var(--color-accent)] font-semibold">{weightTrend.length} days logged</span>
        </div>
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
  const pct = Math.min(Math.round((current / target) * 100), 100);
  return (
    <div className="bg-[var(--color-surface-raised)] p-2.5 rounded-xl border border-[var(--color-border)]/60">
      <div className="text-[10px] font-medium text-[var(--color-text-subtle)] uppercase tracking-wider">{label}</div>
      <div className="text-xs font-bold text-[var(--color-text)] mt-0.5 tabular-nums">
        {Number(current.toFixed(1))} <span className="text-[10px] font-normal text-[var(--color-text-subtle)]">/ {target}{unit}</span>
      </div>
      <div className="w-full bg-[var(--color-border)] rounded-full h-1 mt-1.5 overflow-hidden">
        <div className={`h-full ${barColor} rounded-full transition-all duration-300`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
