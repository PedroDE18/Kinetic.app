import React, { useEffect, useMemo, useState } from 'react';
import {
  Sun,
  Moon,
  Sparkles,
  Plus,
  Trash2,
  Feather,
  Compass,
  Repeat,
  Check,
  Edit2,
  Search,
  Smile,
  Pill,
  X,
} from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { EunoiaHabit, MedicationItem, ReflectionType } from '../../types';
import { ReflectionModal } from './ReflectionModal';
import { MoodCheckInModal } from './MoodCheckInModal';
import { HabitModal } from '../systems/HabitModal';
import {
  calculateConsecutiveStreak,
  formatDisplayDate,
  getLocalDateString,
} from '../../utils/engine';
import { getTranslations, resolveInitialLanguage } from '../../utils/i18n';

interface MindViewProps {
  onOpenMoodCheckIn?: () => void;
}

export function MindView({ onOpenMoodCheckIn }: MindViewProps = {}) {
  const {
    state,
    setDailyIntention,
    toggleHabitDate,
    deleteHabit,
    deleteReflectionEntry,
    addMedication,
    deleteMedication,
    cycleMedicationLog,
  } = useFitness();

  const { profile, habits, reflections, medications } = state;
  const lang = profile.language || resolveInitialLanguage();
  const t = getTranslations(lang);
  const todayStr = useMemo(() => getLocalDateString(), []);

  // 1. Daily Deliberate Intention (auto-resets each calendar day)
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

  // 2. Habits & 7-Day Retroactive Logging
  const [selectedHabitDate, setSelectedHabitDate] = useState<string>(todayStr);
  const [showHabitModal, setShowHabitModal] = useState(false);
  const [editingHabit, setEditingHabit] = useState<EunoiaHabit | null>(null);

  const recent7Days = useMemo(() => {
    const days: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(getLocalDateString(d));
    }
    return days;
  }, []);

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const completedHabitsOnSelectedDate = useMemo(
    () => activeHabits.filter((h) => h.completedDates.includes(selectedHabitDate)).length,
    [activeHabits, selectedHabitDate]
  );

  // 3. Mood & Simple Reflections
  const [showReflectionModal, setShowReflectionModal] = useState(false);
  const [reflectionModalType, setReflectionModalType] = useState<ReflectionType>('morning');
  const [showLocalMoodModal, setShowLocalMoodModal] = useState(false);
  const [journalSearch, setJournalSearch] = useState('');

  // 4. Medications & Supplements (tri-state: unlogged -> taken -> missed -> unlogged)
  const [showAddMed, setShowAddMed] = useState(false);
  const [medName, setMedName] = useState('');
  const [medDose, setMedDose] = useState('');
  const [medSchedule, setMedSchedule] = useState<MedicationItem['schedule']>('daily');
  const [medSlot, setMedSlot] = useState<NonNullable<MedicationItem['timeSlot']>>('morning');

  const activeMedications = useMemo(() => (medications || []).filter((m) => m.active), [medications]);

  const handleAddMedication = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = medName.trim();
    if (!cleanName) return;
    addMedication({
      id: `med-${Date.now()}`,
      name: cleanName,
      dose: medDose.trim() || undefined,
      schedule: medSchedule,
      timeSlot: medSlot,
      active: true,
      logs: {},
    });
    setMedName('');
    setMedDose('');
    setShowAddMed(false);
  };

  const filteredReflections = useMemo(() => {
    if (!journalSearch.trim()) return reflections;
    const q = journalSearch.toLowerCase();
    return reflections.filter((r) => {
      const matchesContent = (r.freeformContent || '').toLowerCase().includes(q);
      const matchesAnswers = r.promptAnswers
        ? Object.values(r.promptAnswers).some((ans) => ans.toLowerCase().includes(q))
        : false;
      const matchesWeather = r.affectiveWeather?.toLowerCase().includes(q);
      return matchesContent || matchesAnswers || matchesWeather;
    });
  }, [reflections, journalSearch]);

  const todayMood = reflections.find((r) => r.date === todayStr && r.affectiveWeather);

  const openNewReflection = (type: ReflectionType) => {
    setReflectionModalType(type);
    setShowReflectionModal(true);
  };

  const handleOpenMood = () => {
    if (onOpenMoodCheckIn) {
      onOpenMoodCheckIn();
    } else {
      setShowLocalMoodModal(true);
    }
  };

  return (
    <div className="space-y-4 pb-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="px-1 pt-1 pb-0.5">
        <h1 className="stoic-title text-2xl font-bold tracking-tight text-[var(--color-text)]">
          {t.mind.title}
        </h1>
      </div>

      {/* SECTION 1: Daily Deliberate Intention (resets daily) */}
      <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl shadow-xs space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase font-bold tracking-wider text-[var(--color-accent)] flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5" />
            <span>{t.today.dailyIntention}</span>
          </span>
          {!isEditingIntention && (
            <button
              type="button"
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
            &ldquo;
            {activeIntention ||
              (lang === 'pt-BR'
                ? 'Viva deliberadamente hoje; diferencie o que está sob seu controle do que não está.'
                : 'Live deliberately today; differentiate what is in your control from what is not.')}
            &rdquo;
          </p>
        )}
      </section>

      {/* SECTION 2: Habits Manager & 7-Day Retroactive Logging */}
      <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl shadow-xs space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] uppercase font-bold tracking-wider text-[var(--color-accent)] flex items-center gap-1.5">
              <Repeat className="w-3.5 h-3.5" />
              <span>Habits</span>
            </div>
            <div className="text-sm font-bold text-[var(--color-text)] mt-0.5 tabular-nums">
              {completedHabitsOnSelectedDate} of {activeHabits.length}{' '}
              {selectedHabitDate === todayStr
                ? 'completed today'
                : `on ${formatDisplayDate(selectedHabitDate)}`}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingHabit(null);
              setShowHabitModal(true);
            }}
            className="flex items-center gap-1 px-3 py-1.5 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] rounded-xl text-xs font-bold transition-all shadow-xs shrink-0"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Add Habit</span>
          </button>
        </div>

        {/* 7-Day Retroactive Logging Strip */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
          role="group"
          aria-label="Select habit logging date"
        >
          {recent7Days.map((d) => {
            const isSelected = d === selectedHabitDate;
            const isToday = d === todayStr;
            const parsed = new Date(`${d}T12:00:00`);
            const weekdayLabel = isToday
              ? 'Today'
              : parsed.toLocaleDateString('en-US', { weekday: 'short' });
            const dayNum = d.slice(-2);
            return (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedHabitDate(d)}
                aria-pressed={isSelected}
                aria-label={`Log habits for ${d}`}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold shrink-0 transition-all border ${
                  isSelected
                    ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] border-transparent shadow-xs'
                    : 'bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                }`}
              >
                <span>{weekdayLabel}</span>
                {!isToday && <span className="ml-1 opacity-75">{dayNum}</span>}
              </button>
            );
          })}
        </div>

        {activeHabits.length === 0 ? (
          <div className="p-6 text-center rounded-2xl border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-muted)]">
            No habits yet. Tap &ldquo;Add Habit&rdquo; to anchor your first daily habit.
          </div>
        ) : (
          <div className="space-y-2">
            {activeHabits.map((habit) => {
              const isDone = habit.completedDates.includes(selectedHabitDate);
              const streak = calculateConsecutiveStreak(habit.completedDates);
              return (
                <div
                  key={habit.id}
                  className={`p-3 rounded-2xl border space-y-2 transition-all ${
                    isDone
                      ? 'bg-[var(--color-surface-sunken)] border-[var(--color-accent)]/40'
                      : 'bg-[var(--color-surface-sunken)]/60 border-[var(--color-border)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleHabitDate(habit.id, selectedHabitDate)}
                      className="flex items-center gap-3 text-left flex-1 min-w-0"
                    >
                      <div
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-all ${
                          isDone
                            ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                            : 'border-2 border-[var(--color-border)] hover:border-[var(--color-accent)]'
                        }`}
                      >
                        {isDone && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-bold truncate ${
                            isDone ? 'text-[var(--color-text-muted)] line-through' : 'text-[var(--color-text)]'
                          }`}
                        >
                          {habit.title}
                        </div>
                        {(habit.minimumViableAction || habit.purpose) && (
                          <div className="text-[10px] text-[var(--color-text-subtle)] truncate">
                            {habit.minimumViableAction || habit.purpose}
                          </div>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {streak > 0 && (
                        <span className="text-[10px] font-bold text-[var(--color-accent)] px-1.5 tabular-nums">
                          {streak}d
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingHabit(habit);
                          setShowHabitModal(true);
                        }}
                        aria-label={`Edit ${habit.title}`}
                        className="p-1.5 rounded-lg text-[var(--color-text-subtle)] hover:text-[var(--color-text)]"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteHabit(habit.id)}
                        aria-label={`Delete ${habit.title}`}
                        className="p-1.5 rounded-lg text-[var(--color-text-subtle)] hover:text-[var(--color-danger)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Interactive 7-day retroactive completion strip */}
                  <div className="grid grid-cols-7 gap-1 pt-0.5">
                    {recent7Days.map((d) => {
                      const doneOnDay = habit.completedDates.includes(d);
                      const labelDay = d === todayStr ? 'T' : d.slice(-2);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleHabitDate(habit.id, d)}
                          aria-pressed={doneOnDay}
                          aria-label={`Toggle ${habit.title} for ${d}`}
                          className={`h-6 rounded-lg text-[11px] font-bold transition-all border ${
                            doneOnDay
                              ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] border-transparent'
                              : 'bg-[var(--color-surface)] text-[var(--color-text-subtle)] border-[var(--color-border)] hover:border-[var(--color-accent)]/50'
                          }`}
                        >
                          {labelDay}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 2B: Medications & Supplements (Tri-State: unlogged -> taken -> missed) */}
      <details
        open={activeMedications.length > 0}
        className="group bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl shadow-xs overflow-hidden"
      >
        <summary className="p-5 cursor-pointer select-none flex items-center justify-between gap-2 list-none">
          <div>
            <div className="text-[11px] uppercase font-bold tracking-wider text-[var(--color-accent)] flex items-center gap-1.5">
              <Pill className="w-3.5 h-3.5" />
              <span>Medications &amp; Supplements</span>
            </div>
            <div className="text-xs text-[var(--color-text-subtle)] mt-0.5 tabular-nums">
              {activeMedications.length === 0
                ? 'Track prescriptions or supplements (taken / missed / unlogged)'
                : `${activeMedications.filter((m) => m.logs?.[selectedHabitDate] === 'taken').length} of ${activeMedications.length} taken ${selectedHabitDate === todayStr ? 'today' : `on ${formatDisplayDate(selectedHabitDate)}`}`}
            </div>
          </div>
          <span className="text-[11px] font-semibold text-[var(--color-accent)] group-open:hidden">Expand</span>
          <span className="text-[11px] font-semibold text-[var(--color-text-subtle)] hidden group-open:inline">Hide</span>
        </summary>

        <div className="px-5 pb-5 pt-1 border-t border-[var(--color-border)]/70 space-y-3">
          <div className="flex items-center justify-between gap-2 pt-2">
            <span className="text-[11px] text-[var(--color-text-subtle)]">
              Tap a day pill to cycle: empty → taken (✓) → missed (×).
            </span>
            <button
              type="button"
              onClick={() => setShowAddMed((v) => !v)}
              className="min-h-[34px] px-3 py-1 bg-[var(--color-accent)] text-[var(--color-on-accent)] rounded-xl text-xs font-bold inline-flex items-center gap-1 shrink-0"
            >
              {showAddMed ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showAddMed ? 'Cancel' : 'Add'}</span>
            </button>
          </div>

          {showAddMed && (
            <form
              onSubmit={handleAddMedication}
              className="p-3 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                  placeholder="Medication or supplement (e.g. Creatine, Vitamin D)"
                  className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-xs text-[var(--color-text)]"
                />
                <input
                  type="text"
                  value={medDose}
                  onChange={(e) => setMedDose(e.target.value)}
                  placeholder="Dose (e.g. 5g, 20mg, 5000 IU)"
                  className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-xs text-[var(--color-text)]"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Medication schedule"
                    value={medSchedule}
                    onChange={(e) => setMedSchedule(e.target.value as MedicationItem['schedule'])}
                    className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-[var(--color-text)]"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="as_needed">As needed</option>
                  </select>
                  <select
                    aria-label="Medication time slot"
                    value={medSlot}
                    onChange={(e) => setMedSlot(e.target.value as NonNullable<MedicationItem['timeSlot']>)}
                    className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-[var(--color-text)]"
                  >
                    <option value="morning">Morning</option>
                    <option value="afternoon">Afternoon</option>
                    <option value="evening">Evening</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-[var(--color-accent)] text-[var(--color-on-accent)] rounded-xl text-xs font-bold"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          {activeMedications.length === 0 ? (
            <div className="p-4 text-center rounded-2xl border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-muted)]">
              No active medications logged yet. Keeping explicit taken/missed/unlogged states improves pattern analysis.
            </div>
          ) : (
            <div className="space-y-2">
              {activeMedications.map((med) => {
                const statusOnSelected = med.logs?.[selectedHabitDate];
                return (
                  <div
                    key={med.id}
                    className="p-3 rounded-2xl bg-[var(--color-surface-sunken)]/70 border border-[var(--color-border)] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => cycleMedicationLog(med.id, selectedHabitDate)}
                        className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                      >
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-black transition-all ${
                            statusOnSelected === 'taken'
                              ? 'bg-[var(--color-success)] text-white'
                              : statusOnSelected === 'missed'
                              ? 'bg-[var(--color-danger)] text-white'
                              : 'border-2 border-[var(--color-border)] text-[var(--color-text-subtle)]'
                          }`}
                        >
                          {statusOnSelected === 'taken' ? (
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          ) : statusOnSelected === 'missed' ? (
                            <X className="w-3.5 h-3.5 stroke-[3]" />
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--color-text)] truncate">
                            {med.name}
                            {med.dose && (
                              <span className="font-normal text-[var(--color-text-subtle)] ml-1.5">
                                {med.dose}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--color-text-subtle)] capitalize">
                            {med.schedule.replace('_', ' ')}
                            {med.timeSlot ? ` · ${med.timeSlot}` : ''}
                            {statusOnSelected ? ` · ${statusOnSelected}` : ' · unlogged'}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteMedication(med.id)}
                        aria-label={`Delete ${med.name}`}
                        className="p-1.5 rounded-lg text-[var(--color-text-subtle)] hover:text-[var(--color-danger)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-7 gap-1 pt-0.5">
                      {recent7Days.map((d) => {
                        const st = med.logs?.[d];
                        const labelDay = d === todayStr ? 'T' : d.slice(-2);
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => cycleMedicationLog(med.id, d)}
                            aria-label={`${med.name} on ${d}: ${st || 'unlogged'}`}
                            className={`h-6 rounded-lg text-[11px] font-bold transition-all border ${
                              st === 'taken'
                                ? 'bg-[var(--color-success)] text-white border-transparent'
                                : st === 'missed'
                                ? 'bg-[var(--color-danger)]/85 text-white border-transparent'
                                : 'bg-[var(--color-surface)] text-[var(--color-text-subtle)] border-[var(--color-border)] hover:border-[var(--color-accent)]/50'
                            }`}
                          >
                            {st === 'taken' ? '✓' : st === 'missed' ? '×' : labelDay}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </details>

      {/* SECTION 3: Mood & Simple Daily Reflection */}
      <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl shadow-xs space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[10px] uppercase font-bold tracking-wider text-[var(--color-accent)] flex items-center gap-1.5">
            <Feather className="w-3.5 h-3.5" />
            <span>Mood &amp; Reflection</span>
          </div>
          <button
            type="button"
            onClick={handleOpenMood}
            className="px-2.5 py-1 rounded-xl bg-[var(--color-surface-raised)] border border-[var(--color-border)] text-[11px] font-semibold text-[var(--color-text)] hover:border-[var(--color-accent)]/50 flex items-center gap-1.5 transition-all"
          >
            <Smile className="w-3.5 h-3.5 text-[var(--color-accent)]" />
            <span>{todayMood?.affectiveWeather ? `Mood: ${todayMood.affectiveWeather}` : 'Check Mood'}</span>
          </button>
        </div>

        {/* Quick Reflection Actions */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => openNewReflection('morning')}
            className="p-2.5 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] hover:border-[var(--color-accent)]/50 flex flex-col items-center gap-1 text-xs font-semibold text-[var(--color-text)] transition-all"
          >
            <Sun className="w-4 h-4 text-[var(--color-accent)]" />
            <span className="text-[11px]">Morning</span>
          </button>
          <button
            type="button"
            onClick={() => openNewReflection('evening')}
            className="p-2.5 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] hover:border-[var(--color-accent)]/50 flex flex-col items-center gap-1 text-xs font-semibold text-[var(--color-text)] transition-all"
          >
            <Moon className="w-4 h-4 text-[var(--color-accent)]" />
            <span className="text-[11px]">Evening</span>
          </button>
          <button
            type="button"
            onClick={() => openNewReflection('freeform')}
            className="p-2.5 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] hover:border-[var(--color-accent)]/50 flex flex-col items-center gap-1 text-xs font-semibold text-[var(--color-text)] transition-all"
          >
            <Sparkles className="w-4 h-4 text-[var(--color-accent)]" />
            <span className="text-[11px]">Freeform</span>
          </button>
        </div>

        {/* Journal Search & Recent Reflections */}
        {reflections.length > 0 && (
          <div className="space-y-2.5 pt-1">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--color-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={journalSearch}
                onChange={(e) => setJournalSearch(e.target.value)}
                placeholder="Search reflections..."
                className="w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl pl-8 pr-3 py-1.5 text-xs text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
              />
            </div>

            <div className="space-y-2">
              {filteredReflections.slice(0, 6).map((entry) => {
                const body =
                  entry.freeformContent ||
                  (entry.promptAnswers ? Object.values(entry.promptAnswers).filter(Boolean).join(' • ') : '');
                return (
                  <div
                    key={entry.id}
                    className="p-3 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[var(--color-accent)]">
                        <span>{entry.type}</span>
                        {entry.affectiveWeather && (
                          <span className="text-[var(--color-text-muted)] normal-case font-medium">
                            • {entry.affectiveWeather}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[var(--color-text-subtle)]">
                        <span>{entry.date}</span>
                        <button
                          type="button"
                          onClick={() => deleteReflectionEntry(entry.id)}
                          aria-label="Delete reflection"
                          className="hover:text-[var(--color-danger)] p-0.5"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    {body && (
                      <p className="text-xs text-[var(--color-text)] leading-relaxed line-clamp-3">
                        {body}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {showReflectionModal && (
        <ReflectionModal
          initialType={reflectionModalType}
          onClose={() => setShowReflectionModal(false)}
        />
      )}

      {showLocalMoodModal && (
        <MoodCheckInModal onClose={() => setShowLocalMoodModal(false)} />
      )}

      {showHabitModal && (
        <HabitModal
          habitToEdit={editingHabit}
          onClose={() => {
            setShowHabitModal(false);
            setEditingHabit(null);
          }}
        />
      )}
    </div>
  );
}
