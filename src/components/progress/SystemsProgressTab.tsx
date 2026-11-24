import { useMemo } from 'react';
import { Calendar, Check, Compass, Repeat } from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { calculateConsecutiveStreak, getLocalDateString } from '../../utils/engine';
import { TrendChart } from '../common/TrendChart';

export function SystemsProgressTab() {
  const { state } = useFitness();
  const { habits, frictionInterventions, tasks } = state;
  const todayStr = useMemo(() => getLocalDateString(), []);

  const systemsStats = useMemo(() => {
    const totalHabits = habits.length;
    const now = new Date();
    const totalChecksPossible = totalHabits * 7;
    let actualChecks = 0;

    const last7Days: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      last7Days.push(getLocalDateString(d));
    }

    habits.forEach((h) => {
      last7Days.forEach((dateStr) => {
        if (h.completedDates.includes(dateStr)) {
          actualChecks++;
        }
      });
    });

    const weeklyRate =
      totalChecksPossible > 0 ? Math.round((actualChecks / totalChecksPossible) * 100) : 0;

    let bestCurrentStreak = 0;
    habits.forEach((h) => {
      const streak = calculateConsecutiveStreak(h.completedDates, now);
      if (streak > bestCurrentStreak) bestCurrentStreak = streak;
    });

    const activeFriction = frictionInterventions.filter(
      (f) => f.status === 'active' || f.status === 'experimenting'
    ).length;
    const completedFriction = frictionInterventions.filter((f) => f.status === 'mastered').length;

    const completedTasks = tasks.filter((t) => t.isCompleted).length;
    const pendingTasks = tasks.filter((t) => !t.isCompleted).length;

    return {
      weeklyRate,
      bestCurrentStreak,
      activeFriction,
      completedFriction,
      completedTasks,
      pendingTasks,
    };
  }, [habits, frictionInterventions, tasks]);

  const habitCalendarGrid = useMemo(() => {
    const totalHabits = habits.length;
    const now = new Date();
    const days: {
      dateStr: string;
      dayNum: number;
      dayName: string;
      completedCount: number;
      totalHabits: number;
      isToday: boolean;
    }[] = [];

    for (let i = 27; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const ds = getLocalDateString(d);
      const doneCount = habits.filter((h) => h.completedDates.includes(ds)).length;
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      days.push({
        dateStr: ds,
        dayNum: d.getDate(),
        dayName: dayNames[d.getDay()],
        completedCount: doneCount,
        totalHabits,
        isToday: ds === todayStr,
      });
    }
    return days;
  }, [habits, todayStr]);

  const habitAdherenceTrend = useMemo(() => {
    if (habits.length === 0) return [];
    const points: { xLabel: string; primaryValue: number; unit: string }[] = [];
    const now = new Date();
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const dateStr = getLocalDateString(d);
      const done = habits.filter((h) => h.completedDates.includes(dateStr)).length;
      const rate = Math.round((done / habits.length) * 100);
      points.push({
        xLabel: dateStr.slice(5),
        primaryValue: rate,
        unit: '%',
      });
    }
    return points;
  }, [habits]);

  return (
    <div className="space-y-4">
      {/* Habits Consistency Overview Card */}
      <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3.5 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--color-accent)]">
            <Repeat className="w-4 h-4" />
            <span>Habit Systems Execution</span>
          </div>
          <span className="text-xs font-bold text-[var(--color-text)]">
            {systemsStats.weeklyRate}% 7d completion
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-3 bg-[var(--color-surface-sunken)] rounded-2xl border border-[var(--color-border)]">
            <span className="text-[10px] text-[var(--color-text-subtle)] uppercase font-bold block mb-1">
              Active Habits
            </span>
            <span className="text-lg font-black text-[var(--color-text)] block">
              {habits.length}
            </span>
            <span className="text-[9px] text-[var(--color-text-muted)] block">Configured</span>
          </div>

          <div className="p-3 bg-[var(--color-surface-sunken)] rounded-2xl border border-[var(--color-border)]">
            <span className="text-[10px] text-[var(--color-text-subtle)] uppercase font-bold block mb-1">
              Peak Streak
            </span>
            <span className="text-lg font-black text-[var(--color-text)] block">
              {systemsStats.bestCurrentStreak}d
            </span>
            <span className="text-[9px] text-[var(--color-text-muted)] block">Unbroken</span>
          </div>

          <div className="p-3 bg-[var(--color-surface-sunken)] rounded-2xl border border-[var(--color-border)]">
            <span className="text-[10px] text-[var(--color-text-subtle)] uppercase font-bold block mb-1">
              Tasks Done
            </span>
            <span className="text-lg font-black text-[var(--color-text)] block">
              {systemsStats.completedTasks}
            </span>
            <span className="text-[9px] text-[var(--color-text-muted)] block">
              {systemsStats.pendingTasks} pending
            </span>
          </div>
        </div>

        {/* Individual Habit Streaks & 7-Day Consistency Trail */}
        <div className="space-y-2.5 pt-3 border-t border-[var(--color-border)]">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-subtle)] block">
            Active Habits & 7-Day Performance
          </span>
          {habits.map((h) => {
            const isDoneToday = h.completedDates.includes(todayStr);
            const last7Days: { dateStr: string; done: boolean; dayLetter: string }[] = [];
            const now = new Date();
            const dayLetters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
            for (let i = 6; i >= 0; i--) {
              const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
              const ds = getLocalDateString(d);
              last7Days.push({
                dateStr: ds,
                done: h.completedDates.includes(ds),
                dayLetter: dayLetters[d.getDay()],
              });
            }

            return (
              <div
                key={h.id}
                className="p-3.5 bg-[var(--color-surface-sunken)] rounded-2xl border border-[var(--color-border)] space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-[var(--color-text)]">{h.title}</div>
                    <div className="text-[10px] text-[var(--color-text-muted)]">
                      {h.completedDates.length} total completions • {h.area}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      isDoneToday
                        ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                        : 'bg-[var(--color-surface-raised)] text-[var(--color-text-muted)]'
                    }`}
                  >
                    {isDoneToday ? 'Done Today' : 'Pending'}
                  </span>
                </div>

                {/* 7-Day Execution Trail */}
                <div className="flex items-center justify-between pt-1 border-t border-[var(--color-border)]/50">
                  <span className="text-[10px] text-[var(--color-text-subtle)] font-medium">Last 7 days:</span>
                  <div className="flex items-center gap-1.5">
                    {last7Days.map((day, idx) => (
                      <div
                        key={idx}
                        title={`${day.dateStr}: ${day.done ? 'Done' : 'Missed'}`}
                        className={`w-5 h-5 rounded-md flex items-center justify-center text-[9px] font-bold transition-all ${
                          day.done
                            ? 'bg-[var(--color-success)] text-[var(--color-on-accent)]'
                            : 'bg-[var(--color-surface-raised)] text-[var(--color-text-subtle)] border border-[var(--color-border)]'
                        }`}
                      >
                        {day.done ? <Check className="w-3 h-3 stroke-[3]" /> : day.dayLetter}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 28-Day Habit Consistency Heatmap Grid */}
      <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-4 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--color-accent)]" />
            <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
              Habit Consistency Calendar
            </span>
          </div>
          <span className="text-xs font-bold text-[var(--color-accent)]">
            Past 28 Days
          </span>
        </div>

        <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
          Visual calendar tracking the days you executed your non-negotiable systems and habits.
        </p>

        {/* 7-column Calendar Matrix (Mon to Sun) */}
        <div className="space-y-2">
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[var(--color-text-subtle)] pb-1">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, idx) => (
              <span key={idx}>{day}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {habitCalendarGrid.map((day) => {
              const isComplete = day.totalHabits > 0 && day.completedCount === day.totalHabits;
              const isPartial = day.completedCount > 0 && !isComplete;
              const isMissed = day.totalHabits > 0 && day.completedCount === 0;

              return (
                <div
                  key={day.dateStr}
                  title={`${day.dateStr}: ${day.completedCount}/${day.totalHabits} habits completed`}
                  className={`aspect-square rounded-xl flex flex-col items-center justify-center text-[10px] transition-all relative group cursor-default border ${
                    isComplete
                      ? 'bg-[var(--color-success)] text-[var(--color-on-accent)] font-bold border-[var(--color-success)] shadow-xs'
                      : isPartial
                      ? 'bg-[var(--color-success)]/20 text-[var(--color-text)] font-semibold border-[var(--color-success)]/40'
                      : isMissed
                      ? 'bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                      : 'bg-[var(--color-surface-sunken)] text-[var(--color-text-subtle)] border-dashed border-[var(--color-border)]'
                  } ${day.isToday ? 'ring-2 ring-[var(--color-accent)] ring-offset-1 ring-offset-[var(--color-surface)]' : ''}`}
                >
                  <span className="text-[10px] leading-none">{day.dayNum}</span>
                  {isComplete && <Check className="w-2.5 h-2.5 mt-0.5 stroke-[3]" />}
                  {isPartial && <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-success)] mt-0.5" />}
                </div>
              );
            })}
          </div>

          {/* Calendar Legend */}
          <div className="flex items-center justify-between pt-2 text-[10px] text-[var(--color-text-muted)]">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-md bg-[var(--color-surface-sunken)] border border-[var(--color-border)] inline-block" />
                None
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-md bg-[var(--color-success)]/20 border border-[var(--color-success)]/40 inline-block" />
                Partial
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-md bg-[var(--color-success)] inline-block" />
                All Followed
              </span>
            </div>
            <span className="text-[10px] text-[var(--color-accent)] font-semibold">
              {todayStr.slice(5)} (Today)
            </span>
          </div>
        </div>
      </section>

      {/* Habit Adherence Evolution Curve */}
      <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
            Habit Adherence Evolution
          </span>
          <span className="text-xs font-bold text-[var(--color-accent)]">
            {systemsStats.weeklyRate}% 7d rolling
          </span>
        </div>

        <TrendChart
          title="Habit Execution Trajectory"
          data={habitAdherenceTrend}
          primaryLabel="Adherence %"
          emptyMessage="Complete habits across multiple days to view adherence curve..."
          height={150}
        />
      </section>

      {/* Friction Engineering Status */}
      <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)] flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-[var(--color-accent)]" />
            <span>Behavioral Friction Interventions</span>
          </span>
          <span className="text-xs font-bold text-[var(--color-text)]">
            {systemsStats.activeFriction} Active
          </span>
        </div>

        <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
          Environment design is superior to willpower. Reducing friction makes desirable virtues
          inevitable; adding deliberate friction neutralizes reactive impulses.
        </p>

        <div className="space-y-2">
          {frictionInterventions.map((f) => (
            <div
              key={f.id}
              className="p-3 bg-[var(--color-surface-sunken)] rounded-2xl border border-[var(--color-border)] space-y-1 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-[var(--color-text)]">{f.targetBehavior}</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--color-surface-raised)] text-[var(--color-text-muted)] capitalize">
                  {f.actionType.replace('_', ' ')}
                </span>
              </div>
              <p className="text-[11px] text-[var(--color-text-muted)]">{f.mechanism}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
