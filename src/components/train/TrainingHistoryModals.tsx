import { ChevronRight, X } from 'lucide-react';
import { CardioSession, CompletedWorkout, UnitSystem } from '../../types';
import { formatDisplayDate, getLocalDateString } from '../../utils/engine';
import { CardioSessionRow } from './CardioSessionRow';

interface TrainingHistoryModalsProps {
  showStrength: boolean;
  showCardio: boolean;
  completedWorkouts: CompletedWorkout[];
  cardioSessions: CardioSession[];
  unitSystem: UnitSystem;
  onCloseStrength: () => void;
  onCloseCardio: () => void;
  onSelectWorkout: (workout: CompletedWorkout) => void;
  onDeleteCardio: (id: string) => void;
}

export function TrainingHistoryModals({
  showStrength,
  showCardio,
  completedWorkouts,
  cardioSessions,
  unitSystem,
  onCloseStrength,
  onCloseCardio,
  onSelectWorkout,
  onDeleteCardio,
}: TrainingHistoryModalsProps) {
  return (
    <>
      {showStrength && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-3xl max-w-lg w-full p-5 space-y-4 max-h-[85vh] flex flex-col shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-[var(--color-border)]">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent)] block">
                  Workout Archive
                </span>
                <h3 className="text-base font-bold text-[var(--color-text)] mt-0.5">
                  Strength History ({completedWorkouts.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={onCloseStrength}
                className="p-1.5 rounded-full text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {completedWorkouts.map((wo) => (
                <button
                  key={wo.id}
                  type="button"
                  onClick={() => {
                    onCloseStrength();
                    onSelectWorkout(wo);
                  }}
                  className="w-full p-3 rounded-2xl bg-[var(--color-surface-sunken)] hover:bg-[var(--color-surface-raised)] border border-[var(--color-border)] transition-all flex items-center justify-between text-left group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-[var(--color-text)] group-hover:text-[var(--color-accent)] transition-colors truncate">
                        {wo.name}
                      </span>
                      {wo.linkedSessionId && (
                        <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-subtle)]">
                          Linked
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 tabular-nums">
                      {formatDisplayDate(getLocalDateString(new Date(wo.startTime)))} • {Math.round(wo.durationSeconds / 60)} min
                      {wo.exercises.length > 0 ? ` • ${wo.exercises.length} moves` : ' • Wearable log'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      {wo.totalVolumeKg > 0 ? (
                        <>
                          <div className="text-xs font-bold text-[var(--color-accent)] tabular-nums">
                            {wo.totalVolumeKg.toLocaleString()} kg
                          </div>
                          <span className="text-[11px] text-[var(--color-text-subtle)]">volume</span>
                        </>
                      ) : (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-subtle)]">
                          No load
                        </span>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--color-text-subtle)] group-hover:text-[var(--color-accent)]" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showCardio && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-3xl max-w-lg w-full p-5 space-y-4 max-h-[85vh] flex flex-col shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b border-[var(--color-border)]">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent)] block">
                  Endurance Archive
                </span>
                <h3 className="text-base font-bold text-[var(--color-text)] mt-0.5">
                  Cardio History ({cardioSessions.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={onCloseCardio}
                className="p-1.5 rounded-full text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {[...cardioSessions]
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                .map((session) => (
                  <CardioSessionRow
                    key={session.id}
                    session={session}
                    unitSystem={unitSystem}
                    variant="card"
                    onDelete={onDeleteCardio}
                  />
                ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
