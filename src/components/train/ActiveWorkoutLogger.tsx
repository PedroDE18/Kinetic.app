import { useState, useEffect, useRef } from 'react';
import { Clock } from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { ActiveWorkoutSession, CompletedWorkout, ExerciseDefinition, ExerciseSet, SetType } from '../../types';
import {
  activeRestFields,
  clearedRestFields,
  computeRestRemainingSeconds,
  DurableActiveWorkoutSession,
  extendRestTimer,
  readRestClock,
  RestTimerClock,
  startRestTimer,
} from '../../utils/workoutSession';
import { playRestTimerCompleteSound, triggerHapticFeedback, unlockAudioContext } from '../../utils/audioHaptics';
import { PlateCalculatorModal } from './PlateCalculatorModal';
import { ActiveWorkoutExerciseCard } from './ActiveWorkoutExerciseCard';
import { ExerciseSwapModal } from './ExerciseSwapModal';

interface ActiveWorkoutLoggerProps {
  onWorkoutCompleted: (completed: CompletedWorkout) => void;
}

export function ActiveWorkoutLogger({ onWorkoutCompleted }: ActiveWorkoutLoggerProps) {
  const { state, updateActiveWorkout, finishActiveWorkout, cancelActiveWorkout } = useFitness();
  const { activeWorkout, exercises, completedWorkouts, profile, weights } = state;

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isResting, setIsResting] = useState(false);
  const [restClock, setRestClock] = useState<RestTimerClock | null>(null);
  const [restRemaining, setRestRemaining] = useState(0);
  const exerciseCardRefs = useRef<Record<number, HTMLElement | null>>({});
  const restoredSessionRef = useRef<string | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [plateCalcTarget, setPlateCalcTarget] = useState<{ exIdx: number; setIdx: number; weight: number } | null>(null);
  const [swappingExerciseIndex, setSwappingExerciseIndex] = useState<number | null>(null);

  const persistSession = (base: ActiveWorkoutSession, patch: Partial<DurableActiveWorkoutSession>) => {
    const durable: DurableActiveWorkoutSession = { ...base, ...patch };
    updateActiveWorkout(durable);
  };

  const clearPersistedRest = (session: ActiveWorkoutSession) => {
    const plain: ActiveWorkoutSession = {
      templateId: session.templateId,
      name: session.name,
      startTime: session.startTime,
      exercises: session.exercises,
      isTimerRunning: false,
      restTimerSecondsRemaining: 0,
      activeExerciseIndex: session.activeExerciseIndex,
    };
    updateActiveWorkout(plain);
  };

  const stopRestTrackingLocally = () => {
    setIsResting(false);
    setRestClock(null);
    setRestRemaining(0);
  };

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (activeWorkout) {
      const startTime = new Date(activeWorkout.startTime).getTime();
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startTime) / 1000)));
      interval = setInterval(() => {
        setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startTime) / 1000)));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [activeWorkout]);

  useEffect(() => {
    if (!isResting || !restClock) return;
    const tick = () => {
      const remaining = computeRestRemainingSeconds(restClock);
      setRestRemaining(remaining);
      if (remaining <= 0) {
        setIsResting(false);
        setRestClock(null);
        playRestTimerCompleteSound();
        triggerHapticFeedback([200, 100, 200]);
      }
    };
    tick();
    const interval = setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [isResting, restClock]);

  useEffect(() => {
    if (!activeWorkout) return;
    if (restoredSessionRef.current === activeWorkout.startTime) return;
    restoredSessionRef.current = activeWorkout.startTime;

    const clock = readRestClock(activeWorkout);
    if (clock) {
      const remaining = computeRestRemainingSeconds(clock);
      if (remaining > 0) {
        setRestClock(clock);
        setRestRemaining(remaining);
        setIsResting(true);
      } else {
        clearPersistedRest(activeWorkout);
      }
    } else if (activeWorkout.isTimerRunning) {
      clearPersistedRest(activeWorkout);
    }

    const savedIdx = activeWorkout.activeExerciseIndex;
    if (
      typeof savedIdx === 'number' &&
      savedIdx >= 0 &&
      savedIdx < activeWorkout.exercises.length &&
      exerciseCardRefs.current[savedIdx]
    ) {
      const node = exerciseCardRefs.current[savedIdx];
      requestAnimationFrame(() => {
        node?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [activeWorkout?.startTime]);

  if (!activeWorkout) return null;

  const formatTimer = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getLastPerformance = (
    exerciseId: string,
    setIndex: number
  ): { weightKg: number; reps: number } | null => {
    for (const prevWorkout of completedWorkouts) {
      const matchEx = prevWorkout.exercises.find((e) => e.exerciseId === exerciseId);
      if (matchEx && matchEx.sets.length > 0) {
        const completedSets = matchEx.sets.filter((s) => s.isCompleted);
        if (completedSets.length > 0) {
          const matchSet = completedSets[setIndex] || completedSets[completedSets.length - 1];
          if (matchSet && matchSet.actualWeightKg > 0 && matchSet.actualReps > 0) {
            return { weightKg: matchSet.actualWeightKg, reps: matchSet.actualReps };
          }
        }
      }
    }
    return null;
  };

  const handleUpdateSetValue = (
    exIndex: number,
    setIndex: number,
    field: 'actualWeightKg' | 'actualReps' | 'setType',
    val: number | SetType
  ) => {
    const updated: ActiveWorkoutSession = {
      ...activeWorkout,
      activeExerciseIndex: exIndex,
      exercises: activeWorkout.exercises.map((ex, eIdx) => {
        if (eIdx !== exIndex) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, sIdx) => (sIdx === setIndex ? { ...s, [field]: val } : s)),
        };
      }),
    };
    updateActiveWorkout(updated);
  };

  const handleCycleSetType = (exIdx: number, setIdx: number) => {
    const currentType = activeWorkout.exercises[exIdx].sets[setIdx].setType || 'normal';
    const sequence: SetType[] = ['normal', 'warmup', 'dropset', 'failure'];
    const nextType = sequence[(sequence.indexOf(currentType) + 1) % sequence.length];
    handleUpdateSetValue(exIdx, setIdx, 'setType', nextType);
  };

  const handleToggleSet = (exIndex: number, setIndex: number) => {
    const updated: ActiveWorkoutSession = {
      ...activeWorkout,
      activeExerciseIndex: exIndex,
      exercises: activeWorkout.exercises.map((ex, eIdx) => {
        if (eIdx !== exIndex) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, sIdx) =>
            sIdx === setIndex ? { ...s, isCompleted: !s.isCompleted } : s
          ),
        };
      }),
    };

    const targetSet = updated.exercises[exIndex].sets[setIndex];
    updateActiveWorkout(updated);

    if (targetSet.isCompleted) {
      unlockAudioContext();
      const exDef = exercises.find((x) => x.id === updated.exercises[exIndex].exerciseId);
      const clock = startRestTimer(exDef?.defaultRestSeconds || 90);
      if (clock) {
        setRestClock(clock);
        setRestRemaining(clock.durationSeconds);
        setIsResting(true);
        persistSession(updated, { ...activeRestFields(clock), ...clock });
      }
    }
  };

  const handleAddSet = (exIndex: number) => {
    const ex = activeWorkout.exercises[exIndex];
    const lastSet = ex.sets[ex.sets.length - 1];
    const newSet: ExerciseSet = {
      id: `set-${Date.now()}-${ex.sets.length + 1}`,
      setNumber: ex.sets.length + 1,
      targetWeightKg: lastSet ? lastSet.actualWeightKg : 60,
      targetReps: lastSet ? lastSet.actualReps : 10,
      actualWeightKg: lastSet ? lastSet.actualWeightKg : 60,
      actualReps: lastSet ? lastSet.actualReps : 10,
      isCompleted: false,
    };

    updateActiveWorkout({
      ...activeWorkout,
      exercises: activeWorkout.exercises.map((e, idx) =>
        idx === exIndex ? { ...e, sets: [...e.sets, newSet] } : e
      ),
    });
  };

  const handleSwapExercise = (exIdx: number, newDef: ExerciseDefinition) => {
    const updated: ActiveWorkoutSession = {
      ...activeWorkout,
      exercises: activeWorkout.exercises.map((ex, idx) =>
        idx === exIdx ? { ...ex, exerciseId: newDef.id, exerciseName: newDef.name } : ex
      ),
    };
    persistSession(updated, {});
    setSwappingExerciseIndex(null);
    triggerHapticFeedback([40]);
  };

  const handleFinishWorkout = () => {
    stopRestTrackingLocally();
    const completed = finishActiveWorkout();
    if (completed) {
      onWorkoutCompleted(completed);
    }
  };

  const scrollExerciseCard = (idx: number) => {
    const node = exerciseCardRefs.current[idx];
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'start' });
    node.querySelector<HTMLElement>('h4')?.focus({ preventScroll: true });
  };

  const latestWeightKg =
    weights.length > 0
      ? [...weights].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]?.weightKg || 0
      : 0;
  const userBodyWeightKg =
    profile.weightKg && profile.weightKg > 0 ? profile.weightKg : latestWeightKg > 0 ? latestWeightKg : 0;

  return (
    <div className="space-y-4">
      <div className="sticky top-14 z-10 space-y-2">
        <div className="bg-[var(--color-surface-sunken)] backdrop-blur-md border border-[var(--color-border)] rounded-2xl p-4 shadow-md flex items-center justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[var(--color-accent)] text-[10px] font-bold uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-accent)] animate-pulse" />
              <span>Live</span>
            </div>
            <h3 className="k-display text-base text-[var(--color-text)] leading-tight mt-0.5 truncate">
              {activeWorkout.name}
            </h3>
            <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)] mt-0.5">
              <Clock className="w-3.5 h-3.5" />
              <span className="font-mono font-medium tabular-nums">{formatTimer(elapsedSeconds)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowDiscardConfirm(true)}
              className="min-h-[44px] px-3 py-1.5 bg-[var(--color-surface)] hover:bg-[var(--color-surface-raised)] text-[var(--color-text-muted)] hover:text-[var(--color-danger)] text-xs font-semibold rounded-xl border border-[var(--color-border)] transition-all active:scale-95"
            >
              Discard
            </button>
            <button
              onClick={handleFinishWorkout}
              className="min-h-[44px] px-4 py-1.5 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] font-semibold text-xs rounded-xl transition-all active:scale-95 shadow-sm"
            >
              Finish
            </button>
          </div>
        </div>

        {isResting && (
          <div className="bg-[var(--color-surface-raised)] border border-[var(--color-accent)]/40 rounded-2xl p-3 flex items-center justify-between shadow-lg animate-in slide-in-from-top">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[var(--color-accent-soft)] text-[var(--color-accent)] flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] font-bold text-[var(--color-accent)] uppercase tracking-wider">
                  Resting
                </div>
                <div
                  className="text-sm font-semibold font-mono text-[var(--color-text)] tabular-nums"
                  role="timer"
                  aria-label={`Rest remaining ${formatTimer(restRemaining)}`}
                >
                  {formatTimer(restRemaining)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  if (!restClock) return;
                  unlockAudioContext();
                  const extended = extendRestTimer(restClock, 30);
                  if (!extended) return;
                  setRestClock(extended);
                  setRestRemaining(computeRestRemainingSeconds(extended));
                  persistSession(activeWorkout, { ...activeRestFields(extended), ...extended });
                }}
                className="min-h-[36px] px-2.5 py-1 bg-[var(--color-surface)] text-xs font-semibold text-[var(--color-text-muted)] rounded-lg active:scale-95 transition-transform"
              >
                +30s
              </button>
              <button
                onClick={() => {
                  setIsResting(false);
                  setRestClock(null);
                  persistSession(activeWorkout, clearedRestFields());
                }}
                className="min-h-[36px] px-2.5 py-1 bg-[var(--color-accent-soft)] hover:bg-[var(--color-accent-soft)] text-xs font-semibold text-[var(--color-accent)] rounded-lg active:scale-95 transition-transform"
              >
                Skip
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-4">
        {activeWorkout.exercises.map((exercise, exIdx) => (
          <ActiveWorkoutExerciseCard
            key={exercise.exerciseId}
            exercise={exercise}
            exIdx={exIdx}
            def={exercises.find((x) => x.id === exercise.exerciseId)}
            userBodyWeightKg={userBodyWeightKg}
            nextExerciseName={activeWorkout.exercises[exIdx + 1]?.exerciseName}
            cardRef={(el) => {
              exerciseCardRefs.current[exIdx] = el;
            }}
            getLastPerformance={getLastPerformance}
            onSwapClick={() => setSwappingExerciseIndex(exIdx)}
            onScrollNext={
              activeWorkout.exercises[exIdx + 1] ? () => scrollExerciseCard(exIdx + 1) : undefined
            }
            onCycleSetType={(setIdx) => handleCycleSetType(exIdx, setIdx)}
            onOpenPlateCalc={(setIdx, weight) => setPlateCalcTarget({ exIdx, setIdx, weight })}
            onUpdateSetValue={(setIdx, field, val) => handleUpdateSetValue(exIdx, setIdx, field, val)}
            onToggleSet={(setIdx) => handleToggleSet(exIdx, setIdx)}
            onAddSet={() => handleAddSet(exIdx)}
          />
        ))}
      </div>

      {showDiscardConfirm && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-3xl max-w-xs w-full p-5 space-y-4 shadow-2xl">
            <h4 className="font-bold text-[var(--color-text)] text-sm">Discard Active Workout?</h4>
            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
              Are you sure you want to cancel? Current session progress will be lost.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setShowDiscardConfirm(false)}
                className="min-h-[44px] py-2 bg-[var(--color-surface-raised)] rounded-xl text-xs font-semibold text-[var(--color-text-muted)]"
              >
                Resume
              </button>
              <button
                onClick={() => {
                  stopRestTrackingLocally();
                  cancelActiveWorkout();
                  setShowDiscardConfirm(false);
                }}
                className="min-h-[44px] py-2 bg-[var(--color-danger)] hover:bg-[var(--color-danger)] text-[var(--color-text)] font-bold rounded-xl text-xs"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}

      {plateCalcTarget && (
        <PlateCalculatorModal
          initialWeightKg={plateCalcTarget.weight}
          unit={profile.unitSystem === 'imperial' ? 'lbs' : 'kg'}
          onClose={() => setPlateCalcTarget(null)}
          onApplyWeight={(newWt) => {
            handleUpdateSetValue(plateCalcTarget.exIdx, plateCalcTarget.setIdx, 'actualWeightKg', newWt);
            setPlateCalcTarget(null);
          }}
        />
      )}

      {swappingExerciseIndex !== null && activeWorkout.exercises[swappingExerciseIndex] && (
        <ExerciseSwapModal
          currentExerciseId={activeWorkout.exercises[swappingExerciseIndex].exerciseId}
          currentExerciseName={activeWorkout.exercises[swappingExerciseIndex].exerciseName}
          exercises={exercises}
          onSelect={(cand) => handleSwapExercise(swappingExerciseIndex, cand)}
          onClose={() => setSwappingExerciseIndex(null)}
        />
      )}
    </div>
  );
}
