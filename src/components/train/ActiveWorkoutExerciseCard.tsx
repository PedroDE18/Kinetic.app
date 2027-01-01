import { ArrowLeftRight, Award, Check, Disc, Plus } from 'lucide-react';
import { ExerciseDefinition, WorkoutExercise } from '../../types';
import { calculateEffectiveLoadKg } from '../../utils/engine';
import { NumericInput } from '../common/NumericInput';

interface ActiveWorkoutExerciseCardProps {
  exercise: WorkoutExercise;
  exIdx: number;
  def?: ExerciseDefinition;
  userBodyWeightKg: number;
  nextExerciseName?: string;
  cardRef: (el: HTMLElement | null) => void;
  getLastPerformance: (exerciseId: string, setIndex: number) => { weightKg: number; reps: number } | null;
  onSwapClick: () => void;
  onScrollNext?: () => void;
  onCycleSetType: (setIdx: number) => void;
  onOpenPlateCalc: (setIdx: number, weight: number) => void;
  onUpdateSetValue: (setIdx: number, field: 'actualWeightKg' | 'actualReps', value: number) => void;
  onToggleSet: (setIdx: number) => void;
  onAddSet: () => void;
}

export function ActiveWorkoutExerciseCard({
  exercise,
  def,
  userBodyWeightKg,
  nextExerciseName,
  cardRef,
  getLastPerformance,
  onSwapClick,
  onScrollNext,
  onCycleSetType,
  onOpenPlateCalc,
  onUpdateSetValue,
  onToggleSet,
  onAddSet,
}: ActiveWorkoutExerciseCardProps) {
  const isAssisted = Boolean(
    exercise.isBodyweightAssisted ||
      def?.isBodyweightAssisted ||
      def?.assistanceMode === 'bodyweight_minus_load'
  );
  const supportsPlateCalculator = def?.equipment === 'Barbell';

  return (
    <section
      ref={cardRef}
      className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-4 shadow-sm space-y-2.5 scroll-mt-36"
    >
      <div className="flex justify-between items-start gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h4
              tabIndex={-1}
              className="text-sm font-semibold text-[var(--color-text)] focus:outline-none"
            >
              {exercise.exerciseName}
            </h4>
            {exercise.isExpress && (
              <span className="px-1.5 py-0.5 rounded bg-[var(--color-accent-soft)] text-[var(--color-accent)] text-[9px] font-bold uppercase tracking-wide">
                Express
              </span>
            )}
            {exercise.isOptional && (
              <span className="px-1.5 py-0.5 rounded bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text-subtle)] text-[9px] font-bold uppercase tracking-wide">
                Bônus
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--color-text-muted)]">
            <span>
              {def?.muscleGroup} • {def?.equipment}
              {isAssisted ? ' • Bodyweight Assisted' : ''}
            </span>
            {exercise.repRange && (
              <span className="font-semibold text-[var(--color-text)] tabular-nums">
                Meta: {exercise.repRange}
              </span>
            )}
            {exercise.tempo && (
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
                {exercise.tempo}
              </span>
            )}
          </div>
          {(exercise.cueBadge || exercise.swapOptionLabel) && (
            <div className="flex flex-wrap items-center gap-2 text-[10px] text-[var(--color-text-subtle)]">
              {exercise.cueBadge && <span>{exercise.cueBadge}</span>}
              {exercise.swapOptionLabel && (
                <button
                  type="button"
                  onClick={onSwapClick}
                  className="text-[var(--color-accent)] font-semibold hover:underline"
                >
                  Troca opc.: {exercise.swapOptionLabel}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
          <span
            className={`shrink-0 px-2 py-1 rounded-full text-[10px] font-semibold tabular-nums ${
              exercise.sets.every((st) => st.isCompleted)
                ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                : 'bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)]'
            }`}
          >
            {exercise.sets.filter((st) => st.isCompleted).length}/{exercise.sets.length} sets
          </span>

          {def?.personalRecord && (
            <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[10px] text-[var(--color-text-muted)] tabular-nums">
              <Award className="w-3 h-3 text-[var(--color-accent)]" />
              <span>
                PR: {def.personalRecord.weightKg}kg × {def.personalRecord.reps}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onSwapClick}
            aria-label={`Swap exercise ${exercise.exerciseName}`}
            className="min-h-[32px] px-2.5 py-1 bg-[var(--color-surface-sunken)] hover:bg-[var(--color-surface-raised)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-accent)] rounded-full text-[10px] font-medium flex items-center gap-1 shrink-0 active:scale-95 transition-all"
            title="Substitute with another exercise from same muscle group"
          >
            <ArrowLeftRight className="w-3 h-3 text-[var(--color-accent)]" />
            <span>Swap</span>
          </button>

          {nextExerciseName && onScrollNext && (
            <button
              type="button"
              onClick={onScrollNext}
              aria-label={`Jump to next exercise: ${nextExerciseName}`}
              className="min-h-[32px] px-2.5 py-1 bg-[var(--color-surface-raised)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-accent)] rounded-full text-[10px] font-semibold shrink-0 active:scale-95 transition-all"
            >
              Next ↓
            </button>
          )}
        </div>
      </div>

      {/* Muscle Targeting Badges */}
      {def && (
        <div className="flex flex-wrap items-center gap-1 text-[10px] pt-0.5">
          <span className="text-[var(--color-text-subtle)] font-medium">Focus</span>
          {def.primaryMuscles.map((m) => (
            <span
              key={m}
              className="px-1.5 py-0.5 rounded-full bg-[var(--color-accent-soft)] border border-[var(--color-accent)]/30 text-[var(--color-accent)] font-semibold"
            >
              {m}
            </span>
          ))}
          {def.secondaryMuscles && def.secondaryMuscles.length > 0 && (
            <>
              <span className="text-[var(--color-text-subtle)] font-medium ml-1">Secondary</span>
              {def.secondaryMuscles.map((m) => (
                <span key={m} className="px-1.5 py-0.5 rounded bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)]">
                  {m}
                </span>
              ))}
            </>
          )}
        </div>
      )}

      {/* Sets Column Header */}
      <div className="grid grid-cols-12 gap-1 text-[10px] font-bold text-[var(--color-text-subtle)] uppercase tracking-wider pb-1 pt-1 border-b border-[var(--color-border)]">
        <div className="col-span-2 text-center">Set</div>
        <div className="col-span-4 text-center">{isAssisted ? 'Assist (kg)' : 'Weight (kg)'}</div>
        <div className="col-span-3 text-center">Reps</div>
        <div className="col-span-3 text-right pr-2">Done</div>
      </div>

      {/* Sets List */}
      <div className="space-y-2 pt-1">
        {exercise.sets.map((set, setIdx) => {
          const lastPerf = getLastPerformance(exercise.exerciseId, setIdx);
          const setType = set.setType || 'normal';
          const setTypeBadge =
            setType === 'warmup'
              ? { label: 'W', color: 'text-[var(--color-warning)] bg-[var(--color-warning-soft)] border-[var(--color-border)]' }
              : setType === 'dropset'
              ? { label: 'D', color: 'text-[var(--color-secondary-accent)] bg-[var(--color-secondary-accent-soft)] border-[var(--color-border)]' }
              : setType === 'failure'
              ? { label: 'F', color: 'text-[var(--color-danger)] bg-[var(--color-danger-soft)] border-[var(--color-danger)]/30' }
              : {
                  label: String(set.setNumber),
                  color: 'text-[var(--color-text-muted)] bg-[var(--color-surface)] border-[var(--color-border)]',
                };
          const assistKg = Math.max(0, Number.isFinite(set.actualWeightKg) ? set.actualWeightKg : 0);
          const effectiveLoadKg = isAssisted ? calculateEffectiveLoadKg(userBodyWeightKg, assistKg) : null;

          return (
            <div
              key={set.id}
              className={`space-y-1.5 p-2 rounded-xl transition-colors ${
                set.isCompleted
                  ? 'bg-[var(--color-accent-soft)] border border-[var(--color-accent)]/30'
                  : 'bg-[var(--color-surface-sunken)] border border-[var(--color-border)]'
              }`}
            >
              <div className="grid grid-cols-12 gap-1 items-center">
                <div className="col-span-2 flex justify-center">
                  <button
                    type="button"
                    onClick={() => onCycleSetType(setIdx)}
                    title="Tap to cycle set type (Normal -> Warmup -> Dropset -> Failure)"
                    className={`w-7 h-7 rounded-lg border text-xs font-black flex items-center justify-center transition-all active:scale-90 ${setTypeBadge.color}`}
                  >
                    {setTypeBadge.label}
                  </button>
                </div>

                <div className="col-span-4 px-1 flex items-center gap-1">
                  <NumericInput
                    min={0}
                    max={1000}
                    fallback={0}
                    aria-label={`Set ${set.setNumber} ${isAssisted ? 'assistance weight kg' : 'weight kg'}`}
                    value={set.actualWeightKg}
                    onCommit={(val) => onUpdateSetValue(setIdx, 'actualWeightKg', val)}
                    className="min-h-[40px] w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl py-1.5 text-center text-sm font-bold text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
                  />
                  {supportsPlateCalculator && (
                    <button
                      type="button"
                      onClick={() => onOpenPlateCalc(setIdx, set.actualWeightKg)}
                      title="Open Barbell Plate Calculator"
                      className="p-1.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-accent)] shrink-0 active:scale-90 transition-all"
                    >
                      <Disc className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="col-span-3 px-1">
                  <NumericInput
                    integer
                    min={0}
                    max={500}
                    fallback={0}
                    aria-label={`Set ${set.setNumber} reps`}
                    value={set.actualReps}
                    onCommit={(val) => onUpdateSetValue(setIdx, 'actualReps', val)}
                    className="min-h-[40px] w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl py-1.5 text-center text-sm font-bold text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
                  />
                </div>

                <div className="col-span-3 flex justify-end pr-1">
                  <button
                    onClick={() => onToggleSet(setIdx)}
                    aria-label={`Toggle set ${set.setNumber}`}
                    className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-all ${
                      set.isCompleted
                        ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] shadow-sm font-semibold'
                        : 'bg-[var(--color-surface-raised)] text-[var(--color-text-subtle)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    <Check className="w-5 h-5 stroke-[3]" />
                  </button>
                </div>
              </div>

              {isAssisted && (
                <div className="flex items-center justify-between px-2 text-[10px] text-[var(--color-text-muted)] tabular-nums">
                  {userBodyWeightKg > 0 ? (
                    <span>
                      Effective: <strong className="text-[var(--color-text)]">{effectiveLoadKg} kg</strong> (BW {userBodyWeightKg} − {assistKg})
                    </span>
                  ) : (
                    <span>Set body weight in Profile for effective load</span>
                  )}
                </div>
              )}

              {lastPerf && !set.isCompleted && (
                <div className="flex items-center justify-between px-2 text-[10px] text-[var(--color-text-subtle)] border-t border-[var(--color-border)]/50 pt-1">
                  <span>
                    Prior session: <strong className="text-[var(--color-text)]">{lastPerf.weightKg} kg × {lastPerf.reps}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSetValue(setIdx, 'actualWeightKg', lastPerf.weightKg);
                      onUpdateSetValue(setIdx, 'actualReps', lastPerf.reps);
                    }}
                    className="text-[var(--color-accent)] hover:underline font-bold"
                  >
                    Match Last
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <button
        onClick={onAddSet}
        className="min-h-[38px] w-full py-1.5 text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-accent)] flex items-center justify-center gap-1 transition-colors"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>Add Set</span>
      </button>
    </section>
  );
}
