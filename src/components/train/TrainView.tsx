import { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Dumbbell,
  Flame,
  Gauge,
  History,
  MapPin,
  Play,
  Plus,
  Timer,
  Trash2,
  Watch,
} from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { CompletedWorkout, WorkoutTemplate } from '../../types';
import { WorkoutSummaryModal } from './WorkoutSummaryModal';
import { ProgramBuilderModal } from './ProgramBuilderModal';
import { CardioLoggerModal } from './CardioLoggerModal';
import { ExerciseAtlasModal } from './ExerciseAtlasModal';
import { HealthSyncModal } from '../sync/HealthSyncModal';
import { ActiveWorkoutLogger } from './ActiveWorkoutLogger';
import { CardioSessionRow } from './CardioSessionRow';
import { TrainingHistoryModals } from './TrainingHistoryModals';
import { RunningPlanPanel } from './RunningPlanPanel';
import { defaultWeeklySchedule, mockTemplates } from '../../utils/mockData';
import {
  calculateCardioStats,
  formatDisplayDate,
  formatDistance,
  getLocalDateString,
} from '../../utils/engine';

export function TrainView() {
  const { state, startWorkout, removeCardioSession, replaceFitnessState, deleteWorkoutTemplate } = useFitness();
  const { activeWorkout, templates, exercises, completedWorkouts, cardioSessions, profile } = state;

  const [trainingTab, setTrainingTab] = useState<'strength' | 'cardio'>('strength');
  const [cardioSubTab, setCardioSubTab] = useState<'overview' | 'plan'>('plan');
  const [confirmDeleteTemplateId, setConfirmDeleteTemplateId] = useState<string | null>(null);
  const [showProgramBuilder, setShowProgramBuilder] = useState(false);
  const [showCardioLogger, setShowCardioLogger] = useState(false);
  const [showAtlas, setShowAtlas] = useState(false);
  const [showHealthSync, setShowHealthSync] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<WorkoutTemplate | undefined>(undefined);
  const [showAllStrengthHistory, setShowAllStrengthHistory] = useState(false);
  const [showAllCardioHistory, setShowAllCardioHistory] = useState(false);
  const [completedSummary, setCompletedSummary] = useState<CompletedWorkout | null>(null);
  const [expandedTemplateId, setExpandedTemplateId] = useState<string | null>(null);
  const [historyWorkout, setHistoryWorkout] = useState<CompletedWorkout | null>(null);

  const cardioStats = calculateCardioStats(cardioSessions, profile.unitSystem);
  const hasNewFourDaySplit =
    templates.some((t) => t.id === 'tmpl-legs-ant') &&
    templates.some((t) => t.id === 'tmpl-legs-post');

  const handleApplyNewPlanSplit = () => {
    replaceFitnessState({
      ...state,
      templates: mockTemplates,
      weeklySchedule: defaultWeeklySchedule,
    });
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {activeWorkout ? (
        <ActiveWorkoutLogger onWorkoutCompleted={setCompletedSummary} />
      ) : (
        <div className="space-y-4">
          {/* Top Segment Control & Action Buttons */}
          <div className="flex flex-col sm:flex-row flex-wrap gap-2 justify-between items-stretch sm:items-center">
            <div className="grid grid-cols-2 bg-[var(--color-surface)] p-1 rounded-2xl border border-[var(--color-border)]">
              <button
                onClick={() => setTrainingTab('strength')}
                className={`min-h-[40px] py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  trainingTab === 'strength'
                    ? 'bg-[var(--color-surface-raised)] text-[var(--color-accent)] shadow-sm'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                <Dumbbell className="w-3.5 h-3.5" />
                <span>Strength ({templates.length})</span>
              </button>
              <button
                onClick={() => setTrainingTab('cardio')}
                className={`min-h-[40px] py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  trainingTab === 'cardio'
                    ? 'bg-[var(--color-surface-raised)] text-[var(--color-accent)] shadow-sm'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                <Timer className="w-3.5 h-3.5" />
                <span>Cardio ({cardioSessions.length})</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => setShowHealthSync(true)}
                title="Sync Apple Health & Garmin"
                aria-label="Sync Wearables & Health"
                className="min-h-[40px] min-w-[40px] px-2.5 py-2 bg-[var(--color-surface-raised)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold rounded-xl text-xs flex items-center justify-center gap-1 transition-all active:scale-95 shrink-0"
              >
                <Watch className="w-4 h-4 text-[var(--color-accent)]" />
              </button>

              <button
                onClick={() => setShowAtlas(true)}
                className="min-h-[40px] flex-1 sm:flex-none px-3 py-2 bg-[var(--color-surface)] hover:bg-[var(--color-surface-raised)] text-[var(--color-text-muted)] border border-[var(--color-border)] font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all"
              >
                <BookOpen className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                <span>Atlas</span>
              </button>

              {trainingTab === 'strength' ? (
                <button
                  onClick={() => {
                    setEditingTemplate(undefined);
                    setShowProgramBuilder(true);
                  }}
                  className="min-h-[40px] flex-1 sm:flex-none px-3 py-2 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all shadow-sm"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>New Routine</span>
                </button>
              ) : (
                <button
                  onClick={() => setShowCardioLogger(true)}
                  className="min-h-[40px] flex-1 sm:flex-none px-3 py-2 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all shadow-sm"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Log Cardio</span>
                </button>
              )}
            </div>
          </div>

          {trainingTab === 'strength' ? (
            <div className="space-y-4">
              {!hasNewFourDaySplit && (
                <section className="p-3.5 rounded-2xl bg-[var(--color-accent-soft)] border border-[var(--color-accent)]/30 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="text-xs text-[var(--color-text)] min-w-0">
                    <strong>Novo Plano 4 dias pronto:</strong> Push / Pull / Pernas Anterior / Pernas Posterior (zero cabos).
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyNewPlanSplit}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-bold shrink-0"
                  >
                    Aplicar Split 4 Dias
                  </button>
                </section>
              )}

              <div className="space-y-3">
                {templates.map((tmpl) => {
                  const routinePrimaryMuscles = Array.from(
                    new Set(
                      tmpl.exercises.flatMap((item) => {
                        const ex = exercises.find((e) => e.id === item.exerciseId);
                        return ex ? ex.primaryMuscles : [];
                      })
                    )
                  );

                  const isExpanded = expandedTemplateId === tmpl.id;
                  const previewNames = tmpl.exercises.map((item) => {
                    const exDef = exercises.find((x) => x.id === item.exerciseId);
                    return exDef?.name || 'Exercise';
                  });
                  const collapsedPreview =
                    previewNames.slice(0, 3).join(', ') +
                    (previewNames.length > 3 ? ` +${previewNames.length - 3} more` : '');

                  return (
                    <section
                      key={tmpl.id}
                      className="k-card p-4 transition-all hover:border-[var(--color-accent)]/40 space-y-3"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedTemplateId(isExpanded ? null : tmpl.id)}
                        aria-expanded={isExpanded}
                        className="w-full text-left space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="k-section-title">
                            {tmpl.targetSplit} · {tmpl.exercises.length} exercises
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-[var(--color-text-subtle)] transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        </div>
                        <h4 className="k-display text-lg text-[var(--color-text)]">{tmpl.name}</h4>
                        <p className="text-xs text-[var(--color-text-muted)] leading-snug">
                          {tmpl.description}
                        </p>
                      </button>

                      <p className="text-[11px] text-[var(--color-text-subtle)] truncate">
                        {collapsedPreview}
                      </p>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => {
                            setEditingTemplate(tmpl);
                            setShowProgramBuilder(true);
                          }}
                          className="min-h-[44px] py-2 bg-[var(--color-surface-raised)] text-[var(--color-text)] text-xs font-semibold rounded-xl border border-[var(--color-border)] active:scale-95 transition-all"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => startWorkout(tmpl.id)}
                          className="min-h-[44px] py-2 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>Start</span>
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-[var(--color-border)] pt-2.5 space-y-2.5">
                          <div className="flex flex-wrap items-center gap-1">
                            {routinePrimaryMuscles.slice(0, 3).map((muscle) => (
                              <span
                                key={muscle}
                                className="px-2 py-0.5 rounded-full bg-[var(--color-accent-soft)] border border-[var(--color-accent)]/30 text-[var(--color-accent)] text-[10px] font-semibold"
                              >
                                {muscle}
                              </span>
                            ))}
                            {routinePrimaryMuscles.length > 3 && (
                              <span className="text-[10px] text-[var(--color-text-subtle)]">
                                +{routinePrimaryMuscles.length - 3}
                              </span>
                            )}
                          </div>

                          <div className="divide-y divide-[var(--color-border)]">
                            {tmpl.exercises.map((item) => {
                              const exDef = exercises.find((x) => x.id === item.exerciseId);
                              return (
                                <div
                                  key={item.exerciseId}
                                  className="py-1.5 flex items-center justify-between gap-2 text-xs"
                                >
                                  <span className="font-medium text-[var(--color-text)] truncate">
                                    {exDef?.name || 'Exercise'}
                                  </span>
                                  <span className="text-[11px] text-[var(--color-text-muted)] tabular-nums shrink-0">
                                    {item.defaultSets} sets × {item.defaultReps}
                                  </span>
                                </div>
                              );
                            })}
                          </div>

                          <div className="pt-2 border-t border-[var(--color-border)] flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                if (confirmDeleteTemplateId !== tmpl.id) {
                                  setConfirmDeleteTemplateId(tmpl.id);
                                  return;
                                }
                                deleteWorkoutTemplate(tmpl.id);
                                setConfirmDeleteTemplateId(null);
                                setExpandedTemplateId(null);
                              }}
                              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                                confirmDeleteTemplateId === tmpl.id
                                  ? 'bg-[var(--color-danger)] text-white border-transparent'
                                  : 'bg-[var(--color-surface-sunken)] text-[var(--color-danger)] border-[var(--color-border)] hover:border-[var(--color-danger)]/50'
                              }`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>
                                {confirmDeleteTemplateId === tmpl.id
                                  ? 'Confirmar Remoção'
                                  : 'Remover Routine'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>

              <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-5 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="k-section-title">
                    Strength history ({completedWorkouts.length})
                  </span>
                  <span className="text-[10px] text-[var(--color-text-subtle)]">Auto-saved</span>
                </div>

                {completedWorkouts.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[var(--color-text-subtle)]">
                    No completed workouts yet.
                  </div>
                ) : (
                  <>
                    <div className="divide-y divide-[var(--color-border)]">
                      {completedWorkouts.slice(0, 4).map((wo) => (
                        <button
                          key={wo.id}
                          type="button"
                          onClick={() => setHistoryWorkout(wo)}
                          className="w-full py-3 flex items-center justify-between gap-2 text-left rounded-xl hover:bg-[var(--color-surface-raised)] transition-colors focus-visible:outline-[var(--color-accent)]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-medium text-[var(--color-text)] truncate">{wo.name}</span>
                              {wo.linkedSessionId && (
                                <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text-subtle)] shrink-0">
                                  Linked
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 tabular-nums">
                              {formatDisplayDate(getLocalDateString(new Date(wo.startTime)))} •{' '}
                              {Math.round(wo.durationSeconds / 60)} min
                              {wo.exercises.length > 0 ? ` • ${wo.exercises.length} moves` : ' • Wearable log'}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-right">
                              {wo.totalVolumeKg > 0 ? (
                                <>
                                  <div className="text-xs font-semibold text-[var(--color-accent)] tabular-nums">
                                    {wo.totalVolumeKg.toLocaleString()} kg
                                  </div>
                                  <span className="text-[11px] text-[var(--color-text-subtle)]">volume</span>
                                </>
                              ) : (
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text-subtle)]">
                                  No load
                                </span>
                              )}
                            </div>
                            <ChevronRight className="w-4 h-4 text-[var(--color-text-subtle)] shrink-0" />
                          </div>
                        </button>
                      ))}
                    </div>

                    {completedWorkouts.length > 4 && (
                      <button
                        type="button"
                        onClick={() => setShowAllStrengthHistory(true)}
                        className="w-full min-h-[40px] mt-2 py-2 rounded-xl bg-[var(--color-surface-raised)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-accent)] flex items-center justify-center gap-1.5 active:scale-95 transition-all hover:bg-[var(--color-surface-sunken)]"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>View All Strength History ({completedWorkouts.length} Workouts)</span>
                      </button>
                    )}
                  </>
                )}
              </section>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Cardio Sub-Tabs: Progression Plan vs Overview & History */}
              <div className="grid grid-cols-2 bg-[var(--color-surface)] p-1 rounded-2xl border border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setCardioSubTab('plan')}
                  className={`min-h-[36px] py-1.5 px-3 rounded-xl text-xs font-bold transition-all ${
                    cardioSubTab === 'plan'
                      ? 'bg-[var(--color-surface-raised)] text-[var(--color-accent)] shadow-xs'
                      : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  Plano 6 Fases (Corrida)
                </button>
                <button
                  type="button"
                  onClick={() => setCardioSubTab('overview')}
                  className={`min-h-[36px] py-1.5 px-3 rounded-xl text-xs font-bold transition-all ${
                    cardioSubTab === 'overview'
                      ? 'bg-[var(--color-surface-raised)] text-[var(--color-accent)] shadow-xs'
                      : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  Resumo &amp; Histórico ({cardioSessions.length})
                </button>
              </div>

              {cardioSubTab === 'plan' ? (
                <RunningPlanPanel onOpenLogger={() => setShowCardioLogger(true)} />
              ) : (
                <>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="k-card-raised rounded-2xl p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[var(--color-text-subtle)] text-[10px] font-semibold uppercase tracking-wider">
                    <MapPin className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                    <span>Longest Distance</span>
                  </div>
                  <div className="text-xl font-bold text-[var(--color-text)] tabular-nums">
                    {cardioStats.longestDistanceKm > 0
                      ? formatDistance(cardioStats.longestDistanceKm, profile.unitSystem)
                      : '--'}
                  </div>
                  <div className="text-[10px] text-[var(--color-text-subtle)]">
                    {cardioStats.longestDistanceActivity
                      ? `Record in ${cardioStats.longestDistanceActivity}`
                      : 'No sessions logged'}
                  </div>
                </div>

                <div className="k-card-raised rounded-2xl p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[var(--color-text-subtle)] text-[10px] font-semibold uppercase tracking-wider">
                    <Gauge className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                    <span>Best Pace</span>
                  </div>
                  <div className="text-xl font-bold text-[var(--color-text)] tabular-nums">
                    {cardioStats.bestPaceMinPerKm !== '--:--'
                      ? `${cardioStats.bestPaceMinPerKm} /km`
                      : '--'}
                  </div>
                  <div className="text-[10px] text-[var(--color-text-subtle)]">
                    {cardioStats.bestPaceActivity
                      ? `Fastest in ${cardioStats.bestPaceActivity}`
                      : 'No sessions logged'}
                  </div>
                </div>

                <div className="k-card-raised rounded-2xl p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[var(--color-text-subtle)] text-[10px] font-semibold uppercase tracking-wider">
                    <Timer className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                    <span>Longest Duration</span>
                  </div>
                  <div className="text-xl font-bold text-[var(--color-text)] tabular-nums">
                    {cardioStats.longestDurationMinutes > 0
                      ? `${cardioStats.longestDurationMinutes} mins`
                      : '--'}
                  </div>
                  <div className="text-[10px] text-[var(--color-text-subtle)]">Endurance personal best</div>
                </div>

                <div className="k-card-raised rounded-2xl p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[var(--color-text-subtle)] text-[10px] font-semibold uppercase tracking-wider">
                    <Flame className="w-3.5 h-3.5 text-[var(--color-warning)]" />
                    <span>Total Distance</span>
                  </div>
                  <div className="text-xl font-bold text-[var(--color-text)] tabular-nums">
                    {formatDistance(cardioStats.totalDistanceKm, profile.unitSystem)}
                  </div>
                  <div className="text-[10px] text-[var(--color-text-subtle)]">
                    {cardioStats.totalSessions} completed sessions
                  </div>
                </div>
              </div>

              <section className="k-card p-5 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="k-section-title">Recent cardio sessions</span>
                  <button
                    onClick={() => setShowCardioLogger(true)}
                    className="min-h-[36px] text-xs font-semibold text-[var(--color-accent)] hover:text-[var(--color-accent-hover)]"
                  >
                    Log new
                  </button>
                </div>

                {cardioSessions.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[var(--color-text-subtle)] border border-dashed border-[var(--color-border)] rounded-2xl">
                    No cardio sessions logged yet. Tap &quot;Log Cardio&quot; above to add running,
                    cycling, swimming, etc.
                  </div>
                ) : (
                  <>
                    <div className="divide-y divide-[var(--color-border)]">
                      {[...cardioSessions]
                        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                        .slice(0, 4)
                        .map((session) => (
                          <CardioSessionRow
                            key={session.id}
                            session={session}
                            unitSystem={profile.unitSystem}
                            onDelete={removeCardioSession}
                          />
                        ))}
                    </div>

                    {cardioSessions.length > 4 && (
                      <button
                        type="button"
                        onClick={() => setShowAllCardioHistory(true)}
                        className="w-full min-h-[40px] mt-2 py-2 rounded-xl bg-[var(--color-surface-raised)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-accent)] flex items-center justify-center gap-1.5 active:scale-95 transition-all hover:bg-[var(--color-surface-sunken)]"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>View All Cardio History ({cardioSessions.length} Sessions)</span>
                      </button>
                    )}
                  </>
                )}
              </section>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {showProgramBuilder && (
        <ProgramBuilderModal
          initialTemplate={editingTemplate}
          onClose={() => {
            setShowProgramBuilder(false);
            setEditingTemplate(undefined);
          }}
        />
      )}

      {showCardioLogger && <CardioLoggerModal onClose={() => setShowCardioLogger(false)} />}

      <TrainingHistoryModals
        showStrength={showAllStrengthHistory}
        showCardio={showAllCardioHistory}
        completedWorkouts={completedWorkouts}
        cardioSessions={cardioSessions}
        unitSystem={profile.unitSystem}
        onCloseStrength={() => setShowAllStrengthHistory(false)}
        onCloseCardio={() => setShowAllCardioHistory(false)}
        onSelectWorkout={setHistoryWorkout}
        onDeleteCardio={removeCardioSession}
      />

      {showAtlas && <ExerciseAtlasModal onClose={() => setShowAtlas(false)} />}

      {(completedSummary || historyWorkout) && (
        <WorkoutSummaryModal
          workout={(completedSummary || historyWorkout)!}
          onClose={() => {
            setCompletedSummary(null);
            setHistoryWorkout(null);
          }}
        />
      )}

      {showHealthSync && (
        <HealthSyncModal isOpen={showHealthSync} onClose={() => setShowHealthSync(false)} />
      )}
    </div>
  );
}
