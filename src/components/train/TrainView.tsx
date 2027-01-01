import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Dumbbell,
  Flame,
  Gauge,
  History,
  Home,
  MapPin,
  Play,
  Plus,
  Timer,
  Trash2,
  Watch,
  Zap,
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
import { Plan2027HeaderCard } from './Plan2027HeaderCard';
import { CalisthenicsChallengeModal } from './CalisthenicsChallengeModal';
import {
  computeCalisthenicsTotals,
  getAnnualCycleBlock2027,
  getContinuousQueueState,
  getEffectiveCalisthenicsWeek,
  getSwimEligibilityAfterPull,
  getWeeklyAdherenceSnapshot,
  hasPlan2027Templates,
} from '../../utils/trainingPlan2027';
import {
  calculateCardioStats,
  formatDisplayDate,
  formatDistance,
  getLocalDateString,
} from '../../utils/engine';

export function TrainView() {
  const { state, startWorkout, removeCardioSession, applyPlan2027, deleteWorkoutTemplate } = useFitness();
  const {
    activeWorkout,
    templates,
    exercises,
    completedWorkouts,
    cardioSessions,
    profile,
    calisthenicsChallenge,
  } = state;

  const [trainingTab, setTrainingTab] = useState<'strength' | 'cardio'>('strength');
  const [cardioSubTab, setCardioSubTab] = useState<'overview' | 'plan'>('plan');
  const [expressMode, setExpressMode] = useState(false);
  const [showCalisthenicsModal, setShowCalisthenicsModal] = useState(false);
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

  const cardioStats = useMemo(
    () => calculateCardioStats(cardioSessions, profile.unitSystem),
    [cardioSessions, profile.unitSystem]
  );

  const isPlan2027Active = useMemo(() => hasPlan2027Templates(templates), [templates]);
  const queueState = useMemo(
    () => getContinuousQueueState(templates, completedWorkouts),
    [templates, completedWorkouts]
  );
  const calisthenicsWeek = useMemo(
    () => getEffectiveCalisthenicsWeek(calisthenicsChallenge),
    [calisthenicsChallenge]
  );
  const calisthenicsTotals = useMemo(
    () => computeCalisthenicsTotals(calisthenicsChallenge),
    [calisthenicsChallenge]
  );
  const blockInfo = useMemo(
    () => getAnnualCycleBlock2027(calisthenicsWeek.effectiveWeek),
    [calisthenicsWeek.effectiveWeek]
  );
  const adherenceSnapshot = useMemo(
    () => getWeeklyAdherenceSnapshot(completedWorkouts, cardioSessions, calisthenicsChallenge),
    [completedWorkouts, cardioSessions, calisthenicsChallenge]
  );
  const swimEligibility = useMemo(
    () => getSwimEligibilityAfterPull(completedWorkouts),
    [completedWorkouts]
  );

  const queueSessionTemplates = useMemo(
    () => templates.filter((t) => t.isQueueSession),
    [templates]
  );
  const customTemplates = useMemo(
    () => templates.filter((t) => !t.isQueueSession),
    [templates]
  );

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
                <span>Treinos ({templates.length + 1})</span>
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
              {!isPlan2027Active && (
                <section className="p-3.5 rounded-2xl bg-[var(--color-accent-soft)] border border-[var(--color-accent)]/30 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="text-xs text-[var(--color-text)] min-w-0">
                    <strong>Plano de Treino 2027 disponível:</strong> Fila contínua (Push → Pull → Pernas Ant. → Pernas Post.), Modo Express 20 min e cadências — preserva suas rotinas personalizadas.
                  </div>
                  <button
                    type="button"
                    onClick={applyPlan2027}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-bold shrink-0"
                  >
                    Atualizar para Plano 2027
                  </button>
                </section>
              )}

              <Plan2027HeaderCard
                queueState={queueState}
                blockInfo={blockInfo}
                effectiveWeek={calisthenicsWeek.effectiveWeek}
                adherence={adherenceSnapshot}
                swimEligibility={swimEligibility}
                expressMode={expressMode}
                onToggleExpressMode={() => setExpressMode((prev) => !prev)}
                onStartNext={(expressOnly) => {
                  if (queueState.nextTemplate) {
                    startWorkout(queueState.nextTemplate.id, { expressOnly });
                  }
                }}
              />

              <div className="space-y-3">
                {[...queueSessionTemplates, ...customTemplates].map((tmpl) => {
                  const tmplExercises = Array.isArray(tmpl.exercises) ? tmpl.exercises : [];
                  const hasExpressExercises = tmplExercises.some((item) => item.isExpress);
                  const visibleExercises =
                    expressMode && hasExpressExercises
                      ? tmplExercises.filter((item) => item.isExpress)
                      : tmplExercises;
                  const isNextInQueue = queueState.nextTemplate?.id === tmpl.id;

                  const routinePrimaryMuscles = Array.from(
                    new Set(
                      visibleExercises.flatMap((item) => {
                        const ex = exercises.find((e) => e.id === item.exerciseId);
                        return ex ? ex.primaryMuscles : [];
                      })
                    )
                  );

                  const isExpanded = expandedTemplateId === tmpl.id;
                  const previewNames = visibleExercises.map((item) => {
                    const exDef = exercises.find((x) => x.id === item.exerciseId);
                    return item.displayName || exDef?.name || 'Exercise';
                  });
                  const collapsedPreview =
                    previewNames.slice(0, 3).join(' · ') +
                    (previewNames.length > 3 ? ` +${previewNames.length - 3}` : '');

                  return (
                    <section
                      key={tmpl.id}
                      className={`k-card p-4 transition-all space-y-3 ${
                        isNextInQueue
                          ? 'border-[var(--color-accent)]/60 shadow-sm'
                          : 'hover:border-[var(--color-accent)]/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedTemplateId(isExpanded ? null : tmpl.id)}
                        aria-expanded={isExpanded}
                        className="w-full text-left space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="k-section-title">
                              {tmpl.estimatedDuration ? tmpl.estimatedDuration : tmpl.targetSplit} ·{' '}
                              {visibleExercises.length}{' '}
                              {visibleExercises.length === 1 ? 'exercício' : 'exercícios'}
                            </span>
                            {isNextInQueue && (
                              <span className="px-2 py-0.5 rounded-md bg-[var(--color-accent-soft)] border border-[var(--color-accent)]/40 text-[var(--color-accent)] text-[10px] font-bold">
                                Próxima na Fila
                              </span>
                            )}
                            {expressMode && hasExpressExercises && (
                              <span className="px-2 py-0.5 rounded-md bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text)] text-[10px] font-bold inline-flex items-center gap-0.5">
                                <Zap className="w-2.5 h-2.5 text-[var(--color-accent)]" />
                                Express 20m
                              </span>
                            )}
                          </div>
                          <ChevronDown
                            className={`w-4 h-4 text-[var(--color-text-subtle)] shrink-0 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        </div>

                        <h4 className="k-display text-lg text-[var(--color-text)]">{tmpl.name}</h4>

                        {tmpl.alliedCardio ? (
                          <p className="text-xs text-[var(--color-text-muted)] leading-snug">
                            Cardio aliado: <strong className="text-[var(--color-text)]">{tmpl.alliedCardio}</strong>
                            {tmpl.cardioRule ? ` · ${tmpl.cardioRule}` : ''}
                          </p>
                        ) : (
                          <p className="text-xs text-[var(--color-text-muted)] leading-snug">
                            {tmpl.description}
                          </p>
                        )}
                      </button>

                      <p className="text-[11px] text-[var(--color-text-subtle)] truncate">
                        {collapsedPreview}
                      </p>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTemplate(tmpl);
                            setShowProgramBuilder(true);
                          }}
                          className="min-h-[44px] py-2 bg-[var(--color-surface-raised)] text-[var(--color-text)] text-xs font-semibold rounded-xl border border-[var(--color-border)] active:scale-95 transition-all"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            startWorkout(tmpl.id, {
                              expressOnly: expressMode && hasExpressExercises,
                            })
                          }
                          className="min-h-[44px] py-2 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                        >
                          {expressMode && hasExpressExercises ? (
                            <Zap className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-4 h-4 fill-current" />
                          )}
                          <span>
                            {expressMode && hasExpressExercises
                              ? `Iniciar Express (${visibleExercises.length})`
                              : 'Iniciar'}
                          </span>
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-[var(--color-border)] pt-3 space-y-3">
                          {tmpl.microWarmup && tmpl.microWarmup.length > 0 && (
                            <div className="p-2.5 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]/70 space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent)] block">
                                Micro-aquecimento (3–4 min)
                              </span>
                              <p className="text-[11px] text-[var(--color-text-muted)] leading-relaxed">
                                {tmpl.microWarmup.join(' · ')}
                              </p>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-1">
                            {routinePrimaryMuscles.slice(0, 4).map((muscle) => (
                              <span
                                key={muscle}
                                className="px-2 py-0.5 rounded-md bg-[var(--color-accent-soft)] border border-[var(--color-accent)]/30 text-[var(--color-accent)] text-[10px] font-semibold"
                              >
                                {muscle}
                              </span>
                            ))}
                            {routinePrimaryMuscles.length > 4 && (
                              <span className="text-[10px] text-[var(--color-text-subtle)]">
                                +{routinePrimaryMuscles.length - 4}
                              </span>
                            )}
                          </div>

                          <div className="divide-y divide-[var(--color-border)]">
                            {visibleExercises.map((item, idx) => {
                              const exDef = exercises.find((x) => x.id === item.exerciseId);
                              const label = item.displayName || exDef?.name || 'Exercise';
                              return (
                                <div
                                  key={`${item.exerciseId}-${idx}`}
                                  className="py-2 flex items-start justify-between gap-2 text-xs"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-medium text-[var(--color-text)]">
                                        {label}
                                      </span>
                                      {item.isExpress && (
                                        <span className="px-1.5 py-0.5 rounded bg-[var(--color-accent-soft)] text-[var(--color-accent)] text-[9px] font-bold uppercase tracking-wide">
                                          Express
                                        </span>
                                      )}
                                      {item.isOptional && (
                                        <span className="px-1.5 py-0.5 rounded bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text-subtle)] text-[9px] font-bold uppercase tracking-wide">
                                          Opcional / Bônus
                                        </span>
                                      )}
                                    </div>
                                    {(item.cueBadge || item.swapOptionLabel) && (
                                      <div className="text-[10px] text-[var(--color-text-subtle)]">
                                        {item.cueBadge ? item.cueBadge : ''}
                                        {item.cueBadge && item.swapOptionLabel ? ' · ' : ''}
                                        {item.swapOptionLabel ? `Troca opc.: ${item.swapOptionLabel}` : ''}
                                      </div>
                                    )}
                                  </div>
                                  <div className="text-right shrink-0 tabular-nums">
                                    <div className="text-[11px] font-semibold text-[var(--color-text)]">
                                      {item.defaultSets}×{item.repRange || item.defaultReps}
                                    </div>
                                    {item.tempo && (
                                      <div className="text-[10px] font-mono text-[var(--color-text-subtle)]">
                                        {item.tempo}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {tmpl.postSessionOptional && (
                            <p className="text-[11px] text-[var(--color-text-muted)]">
                              Pós-sessão opc.: <strong className="text-[var(--color-text)]">{tmpl.postSessionOptional}</strong>
                            </p>
                          )}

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

                {/* Sessão 05 — Desafio Semanal de Calistenia (2027) */}
                <section className="k-card p-4 space-y-3 border-[var(--color-border)] hover:border-[var(--color-accent)]/50 transition-all">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="k-section-title inline-flex items-center gap-1">
                          <Home className="w-3 h-3 text-[var(--color-accent)]" />
                          <span>Sessão 05 · Piso / Casa · 10–15 min</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text-muted)] text-[10px] font-semibold">
                          Não altera fila
                        </span>
                      </div>
                      <h4 className="k-display text-lg text-[var(--color-text)]">
                        Desafio Semanal de Calistenia (2027)
                      </h4>
                      <p className="text-xs text-[var(--color-text-muted)] leading-snug">
                        Semana {calisthenicsWeek.effectiveWeek}/52
                        {calisthenicsWeek.isManualOverride ? ' (manual)' : ''} ·{' '}
                        <strong className="text-[var(--color-text)]">
                          {calisthenicsWeek.effectiveWeek}{' '}
                          {calisthenicsWeek.effectiveWeek === 1 ? 'rep' : 'reps'}/ex
                        </strong>{' '}
                        ({calisthenicsTotals.todayTargetTotal} reps hoje) · Acumulado:{' '}
                        {calisthenicsTotals.yearTotalReps.toLocaleString('pt-BR')} reps
                      </p>
                    </div>

                    {calisthenicsTotals.todayAllComplete && (
                      <span className="shrink-0 px-2 py-1 rounded-lg bg-[var(--color-accent-soft)] text-[var(--color-accent)] text-[10px] font-bold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Hoje ok</span>
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-[var(--color-text-subtle)] truncate">
                    {calisthenicsChallenge.exercises.map((e) => e.name).join(' · ')}
                  </p>

                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                      Hoje{calisthenicsChallenge.splitABMode && calisthenicsChallenge.splitABMode !== 'all' ? ` (Dia ${calisthenicsChallenge.splitABMode})` : ''}:{' '}
                      <strong className="text-[var(--color-text)]">
                        {calisthenicsTotals.todayCompletedExercises}/
                        {calisthenicsChallenge.splitABMode && calisthenicsChallenge.splitABMode !== 'all' ? 3 : 6}
                      </strong>{' '}
                      exercícios ({calisthenicsTotals.todayRepsDone}/{calisthenicsTotals.todayTargetTotal} reps)
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCalisthenicsModal(true)}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] text-xs font-bold flex items-center gap-1.5 shadow-xs active:scale-95 transition-all shrink-0"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Abrir Desafio</span>
                    </button>
                  </div>
                </section>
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

      {showCalisthenicsModal && (
        <CalisthenicsChallengeModal
          onClose={() => setShowCalisthenicsModal(false)}
        />
      )}
    </div>
  );
}
