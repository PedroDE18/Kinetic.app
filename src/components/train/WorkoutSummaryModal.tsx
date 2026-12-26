import { Award, CheckCircle2, X, Dumbbell, Clock, Link2, Unlink, Heart, Flame } from 'lucide-react';
import { CompletedWorkout } from '../../types';
import { useFitness } from '../../context/FitnessContext';
import { getLocalDateString } from '../../utils/engine';

interface WorkoutSummaryModalProps {
  workout: CompletedWorkout;
  onClose: () => void;
}

export function WorkoutSummaryModal({ workout, onClose }: WorkoutSummaryModalProps) {
  const { state, linkWorkoutSessions, unlinkWorkoutSession } = useFitness();
  const liveWorkout = state.completedWorkouts.find((w) => w.id === workout.id) || workout;
  const durationMins = Math.round(liveWorkout.durationSeconds / 60);
  const totalCompletedSets = liveWorkout.exercises.reduce(
    (acc, ex) => acc + ex.sets.filter((s) => s.isCompleted).length,
    0
  );

  const workoutDate = getLocalDateString(new Date(liveWorkout.startTime));
  const linkedChildren = state.completedWorkouts.filter((w) => w.linkedSessionId === liveWorkout.id);
  const linkedParent = liveWorkout.linkedSessionId
    ? state.completedWorkouts.find((w) => w.id === liveWorkout.linkedSessionId)
    : undefined;

  // Candidate sessions within ±1 day to link as wearable/manual counterpart
  const linkCandidates = state.completedWorkouts.filter((w) => {
    if (w.id === liveWorkout.id || w.linkedSessionId) return false;
    const d = getLocalDateString(new Date(w.startTime));
    const diffDays = Math.abs(
      (new Date(`${d}T12:00:00`).getTime() - new Date(`${workoutDate}T12:00:00`).getTime()) / 86_400_000
    );
    return diffDays <= 1;
  });

  const handleLink = (other: CompletedWorkout) => {
    // Keep the workout with real volume/sets as primary; link the wearable/0-volume copy into it
    const thisIsPrimary = liveWorkout.totalVolumeKg >= other.totalVolumeKg;
    if (thisIsPrimary) {
      linkWorkoutSessions(liveWorkout.id, other.id);
    } else {
      linkWorkoutSessions(other.id, liveWorkout.id);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-[var(--color-accent-soft)] text-[var(--color-accent)] flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-[var(--color-accent)] uppercase tracking-wider">
                Workout Complete
              </span>
              <h3 className="text-base font-bold text-[var(--color-text)] leading-tight">{workout.name}</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close summary"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* PR Achievement Callout */}
        {workout.personalRecordsAchieved && workout.personalRecordsAchieved.length > 0 && (
          <div className="p-3 bg-[var(--color-accent-soft)] border border-[var(--color-accent)] rounded-2xl flex items-center gap-2.5">
            <Award className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
            <div>
              <div className="text-xs font-bold text-[var(--color-accent)]">New Personal Record!</div>
              <div className="text-[11px] text-[var(--color-text-muted)]">
                {workout.personalRecordsAchieved.join(', ')}
              </div>
            </div>
          </div>
        )}

        {/* Metric Cards */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="bg-[var(--color-surface-sunken)] p-3 rounded-2xl border border-[var(--color-border)]">
            <Clock className="w-4 h-4 text-[var(--color-text-muted)] mx-auto mb-1" />
            <div className="text-base font-semibold text-[var(--color-text)]">{durationMins}</div>
            <div className="text-[10px] text-[var(--color-text-muted)] uppercase">Minutes</div>
          </div>
          <div className="bg-[var(--color-surface-sunken)] p-3 rounded-2xl border border-[var(--color-border)]">
            <Dumbbell className="w-4 h-4 text-[var(--color-text-muted)] mx-auto mb-1" />
            <div className="text-base font-semibold text-[var(--color-accent)]">
              {workout.totalVolumeKg.toLocaleString()}
            </div>
            <div className="text-[10px] text-[var(--color-text-muted)] uppercase">Total Vol (kg)</div>
          </div>
          <div className="bg-[var(--color-surface-sunken)] p-3 rounded-2xl border border-[var(--color-border)]">
            <CheckCircle2 className="w-4 h-4 text-[var(--color-text-muted)] mx-auto mb-1" />
            <div className="text-base font-semibold text-[var(--color-text)]">{totalCompletedSets}</div>
            <div className="text-[10px] text-[var(--color-text-muted)] uppercase">Sets Done</div>
          </div>
        </div>

        {/* Exercise breakdown */}
        <div className="bg-[var(--color-surface-sunken)] p-3.5 rounded-2xl border border-[var(--color-border)] space-y-2 max-h-44 overflow-y-auto">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider">
              Exercises Logged
            </span>
            {(liveWorkout.avgHeartRateBpm || liveWorkout.caloriesBurned) && (
              <span className="inline-flex items-center gap-2 text-[11px] text-[var(--color-text-muted)] tabular-nums">
                {liveWorkout.avgHeartRateBpm && (
                  <span className="inline-flex items-center gap-0.5">
                    <Heart className="w-3 h-3 text-[var(--color-danger)]" />
                    {liveWorkout.avgHeartRateBpm} bpm
                  </span>
                )}
                {liveWorkout.caloriesBurned && (
                  <span className="inline-flex items-center gap-0.5">
                    <Flame className="w-3 h-3" />
                    {liveWorkout.caloriesBurned} kcal
                  </span>
                )}
              </span>
            )}
          </div>
          {liveWorkout.exercises.length === 0 ? (
            <p className="text-xs text-[var(--color-text-subtle)]">
              Wearable-imported workout (no set weights logged). Link it to your app session below to avoid double-counting.
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border)]">
              {liveWorkout.exercises.map((ex) => {
                const doneSets = ex.sets.filter((s) => s.isCompleted);
                return (
                  <div key={ex.exerciseId} className="py-1.5 flex justify-between text-xs">
                    <span className="font-medium text-[var(--color-text)]">{ex.exerciseName}</span>
                    <span className="text-[var(--color-text-muted)] font-semibold">{doneSets.length} sets</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Reversible Wearable <-> Manual Session Linking */}
        {(linkedParent || linkedChildren.length > 0 || linkCandidates.length > 0) && (
          <div className="p-3 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                <span>Wearable / App Link</span>
              </span>
              {(linkedParent || linkedChildren.length > 0) && (
                <button
                  type="button"
                  onClick={() => unlinkWorkoutSession(liveWorkout.id)}
                  className="text-[11px] font-semibold text-[var(--color-danger)] hover:underline inline-flex items-center gap-1"
                >
                  <Unlink className="w-3 h-3" />
                  <span>Unlink</span>
                </button>
              )}
            </div>

            {linkedParent && (
              <p className="text-xs text-[var(--color-text-muted)]">
                Linked as wearable duplicate of <strong className="text-[var(--color-text)]">{linkedParent.name}</strong> (hidden from duplicate totals).
              </p>
            )}
            {linkedChildren.length > 0 && (
              <p className="text-xs text-[var(--color-text-muted)]">
                Merged with {linkedChildren.length} matching wearable log(s) to prevent duplication.
              </p>
            )}
            {!linkedParent && linkCandidates.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] text-[var(--color-text-subtle)]">
                  Same-day session found — link to merge without losing data:
                </p>
                {linkCandidates.slice(0, 3).map((cand) => (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() => handleLink(cand)}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-accent)] flex items-center justify-between text-left text-xs transition-colors"
                  >
                    <span className="font-medium text-[var(--color-text)] truncate">
                      {cand.name} ({Math.round(cand.durationSeconds / 60)}m · {cand.totalVolumeKg.toLocaleString()} kg)
                    </span>
                    <span className="text-[11px] font-bold text-[var(--color-accent)] shrink-0 ml-2">
                      Link
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <button
          onClick={onClose}
          className="min-h-[48px] w-full py-3 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] font-bold rounded-xl text-xs flex items-center justify-center active:scale-95 transition-all shadow-sm"
        >
          Done
        </button>
      </div>
    </div>
  );
}
