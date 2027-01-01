import { useState } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import { ExerciseDefinition } from '../../types';

interface ExerciseSwapModalProps {
  currentExerciseId: string;
  currentExerciseName: string;
  recommendedExerciseId?: string;
  recommendedLabel?: string;
  exercises: ExerciseDefinition[];
  onSelect: (newDef: ExerciseDefinition) => void;
  onClose: () => void;
}

export function ExerciseSwapModal({
  currentExerciseId,
  currentExerciseName,
  recommendedExerciseId,
  recommendedLabel,
  exercises,
  onSelect,
  onClose,
}: ExerciseSwapModalProps) {
  const [swapSearchQuery, setSwapSearchQuery] = useState('');
  const currentDef = exercises.find((x) => x.id === currentExerciseId);

  const candidates = exercises
    .filter((ex) => ex.id !== currentExerciseId)
    .filter((ex) => {
      if (!swapSearchQuery.trim()) return true;
      const q = swapSearchQuery.toLowerCase();
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.muscleGroup.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const aRec = recommendedExerciseId && a.id === recommendedExerciseId ? 2 : 0;
      const bRec = recommendedExerciseId && b.id === recommendedExerciseId ? 2 : 0;
      if (aRec !== bRec) return bRec - aRec;
      const aMatches = currentDef && a.muscleGroup === currentDef.muscleGroup ? 1 : 0;
      const bMatches = currentDef && b.muscleGroup === currentDef.muscleGroup ? 1 : 0;
      return bMatches - aMatches;
    });

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-3xl max-w-md w-full p-6 space-y-4 max-h-[85vh] flex flex-col shadow-2xl">
        <div className="flex justify-between items-start">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent)] block">
              Substitute Exercise
            </span>
            <h3 className="text-sm font-bold text-[var(--color-text)] mt-0.5">
              Replacing: {currentExerciseName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-xl text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <input
          type="text"
          placeholder="Search replacement exercise..."
          value={swapSearchQuery}
          onChange={(e) => setSwapSearchQuery(e.target.value)}
          className="w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-xs text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
        />

        <div className="flex-1 overflow-y-auto space-y-2 pr-1 no-scrollbar">
          {candidates.map((cand) => {
            const isRecommended = Boolean(recommendedExerciseId && cand.id === recommendedExerciseId);
            const isSameGroup = currentDef && cand.muscleGroup === currentDef.muscleGroup;
            return (
              <button
                key={cand.id}
                type="button"
                onClick={() => onSelect(cand)}
                className={`w-full text-left p-3 rounded-2xl border transition-all flex items-center justify-between group active:scale-[0.99] ${
                  isRecommended
                    ? 'bg-[var(--color-accent-soft)] border-[var(--color-accent)]/50'
                    : 'bg-[var(--color-surface-sunken)] hover:bg-[var(--color-surface-raised)] border-[var(--color-border)]'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-xs text-[var(--color-text)] group-hover:text-[var(--color-accent)] transition-colors">
                      {isRecommended && recommendedLabel ? recommendedLabel : cand.name}
                    </span>
                    {isRecommended ? (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-accent)] text-[var(--color-on-accent)] font-bold">
                        Troca Plano 2027
                      </span>
                    ) : isSameGroup ? (
                      <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-bold">
                        Same Muscle
                      </span>
                    ) : null}
                  </div>
                  <span className="text-[10px] text-[var(--color-text-muted)] block mt-0.5">
                    {cand.muscleGroup} • {cand.equipment}
                  </span>
                </div>
                <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--color-text-muted)] group-hover:text-[var(--color-accent)] transition-colors shrink-0" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
