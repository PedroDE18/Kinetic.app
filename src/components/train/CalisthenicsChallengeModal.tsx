import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Edit3,
  Flame,
  Minus,
  Plus,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { CalisthenicsSplitMode, CompletedWorkout } from '../../types';
import {
  ANNUAL_CALISTHENICS_TARGET_PER_EXERCISE,
  ANNUAL_CALISTHENICS_TARGET_TOTAL,
  computeCalisthenicsTotals,
  getEffectiveCalisthenicsWeek,
  getVisibleCalisthenicsExercises,
  suggestCalisthenicsSubsets,
} from '../../utils/trainingPlan2027';
import { NumericInput } from '../common/NumericInput';

interface CalisthenicsChallengeModalProps {
  onClose: () => void;
  onCompleted?: (workout: CompletedWorkout) => void;
}

export function CalisthenicsChallengeModal({
  onClose,
  onCompleted,
}: CalisthenicsChallengeModalProps) {
  const {
    state,
    setCalisthenicsManualWeek,
    setCalisthenicsSplitMode,
    setCalisthenicsExerciseReps,
    updateCalisthenicsExerciseConfig,
    completeCalisthenicsChallengeDay,
  } = useFitness();

  const challenge = state.calisthenicsChallenge;
  const splitMode: CalisthenicsSplitMode = challenge.splitABMode || 'all';
  const visibleExercises = useMemo(
    () => getVisibleCalisthenicsExercises(challenge),
    [challenge]
  );
  const { effectiveWeek, autoInfo, isManualOverride } = useMemo(
    () => getEffectiveCalisthenicsWeek(challenge),
    [challenge]
  );
  const totals = useMemo(() => computeCalisthenicsTotals(challenge), [challenge]);
  const subsetHint = useMemo(() => suggestCalisthenicsSubsets(effectiveWeek), [effectiveWeek]);

  const todayDate = totals.todayDate;
  const todayLog = challenge.dailyLogs[todayDate];
  const showsCalfExercise = visibleExercises.some((ex) => ex.id === 'cal-4');

  const [expandedCueIds, setExpandedCueIds] = useState<Record<string, boolean>>({});
  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftCue, setDraftCue] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const toggleCue = (id: string) => {
    setExpandedCueIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const startEditing = (id: string, name: string, cue: string) => {
    setEditingExerciseId(id);
    setDraftName(name);
    setDraftCue(cue);
  };

  const saveEdit = (id: string) => {
    const cleanName = draftName.trim();
    if (!cleanName) return;
    updateCalisthenicsExerciseConfig(id, cleanName, draftCue.trim());
    setEditingExerciseId(null);
  };

  const handleStepReps = (exerciseId: string, currentReps: number, delta: number) => {
    const next = Math.max(0, Math.min(500, currentReps + delta));
    setCalisthenicsExerciseReps(todayDate, exerciseId, next, effectiveWeek);
    setSavedNotice(null);
  };

  const handleSetExactReps = (exerciseId: string, reps: number) => {
    const next = Math.max(0, Math.min(500, Math.round(reps)));
    setCalisthenicsExerciseReps(todayDate, exerciseId, next, effectiveWeek);
    setSavedNotice(null);
  };

  const handleFillRemainingOrReset = (exerciseId: string, currentReps: number) => {
    const next = currentReps >= effectiveWeek ? 0 : effectiveWeek;
    setCalisthenicsExerciseReps(todayDate, exerciseId, next, effectiveWeek);
    setSavedNotice(null);
  };

  const handleCompleteSession = () => {
    const workout = completeCalisthenicsChallengeDay(todayDate, effectiveWeek);
    setSavedNotice(
      `Sessão registrada (${totals.todayRepsDone} reps · Sem. ${effectiveWeek}). Fila de força preservada.`
    );
    if (onCompleted) {
      onCompleted(workout);
    }
  };

  const todayPct = Math.min(
    100,
    Math.round((totals.todayRepsDone / Math.max(1, totals.todayTargetTotal)) * 100)
  );
  const annualPct = Math.min(
    100,
    Number(((totals.yearTotalReps / ANNUAL_CALISTHENICS_TARGET_TOTAL) * 100).toFixed(2))
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Desafio Semanal de Calistenia 2027"
    >
      <div className="bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-5 pb-4 border-b border-[var(--color-border)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent)] block">
              Sessão 05 · Piso / Casa · 10–15 min
            </span>
            <h3 className="k-display text-lg text-[var(--color-text)] leading-tight mt-0.5">
              Desafio Semanal de Calistenia (2027)
            </h3>
            <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
              Não altera a fila de força na academia · Data SP: {todayDate}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Desafio de Calistenia"
            className="min-h-[36px] min-w-[36px] rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 no-scrollbar">
          {/* Week & Daily Target Card */}
          <div className="p-4 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-subtle)]">
                  Meta de Hoje · Semana {effectiveWeek} de 52
                </div>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="k-display text-2xl text-[var(--color-text)] tabular-nums">
                    {effectiveWeek} {effectiveWeek === 1 ? 'rep' : 'reps'}/ex
                  </span>
                  <span className="text-xs font-semibold text-[var(--color-accent)] tabular-nums">
                    ({totals.todayTargetTotal} reps total)
                  </span>
                </div>
                {subsetHint && (
                  <p className="text-[10px] text-[var(--color-text-subtle)] mt-0.5">
                    Fracionar em sub-séries: {subsetHint}
                  </p>
                )}
              </div>

              {/* Discreet Manual Week Override */}
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Selecionar semana do desafio"
                  value={isManualOverride ? String(effectiveWeek) : 'auto'}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCalisthenicsManualWeek(val === 'auto' ? null : Number(val));
                  }}
                  className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[11px] font-semibold text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
                >
                  <option value="auto">Auto (Sem. {autoInfo.week})</option>
                  {Array.from({ length: 52 }, (_, i) => i + 1).map((w) => (
                    <option key={w} value={w}>
                      Sem. {w} ({w}×6 = {w * 6})
                    </option>
                  ))}
                </select>
                {isManualOverride && (
                  <button
                    type="button"
                    onClick={() => setCalisthenicsManualWeek(null)}
                    title="Voltar para semana automática"
                    aria-label="Voltar para semana automática"
                    className="min-h-[34px] px-2 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-accent)] hover:bg-[var(--color-surface-raised)] flex items-center justify-center"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Optional A/B Split Toggle */}
            <div className="space-y-1.5 pt-2 border-t border-[var(--color-border)]/70">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-subtle)]">
                  Dividir A/B (opcional)
                </span>
                <span className="text-[10px] text-[var(--color-text-subtle)]">
                  {splitMode === 'A'
                    ? 'Dia A: Flexão · Agach. · Remada'
                    : splitMode === 'B'
                      ? 'Dia B: Tibial · Panturrilha · Rev. Crunch'
                      : 'Todos os 6 exercícios'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 bg-[var(--color-surface-sunken)] p-1 rounded-xl border border-[var(--color-border)]">
                {(
                  [
                    { id: 'all', label: 'Todos (6)' },
                    { id: 'A', label: 'Dia A (3)' },
                    { id: 'B', label: 'Dia B (3)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCalisthenicsSplitMode(opt.id)}
                    aria-pressed={splitMode === opt.id}
                    className={`min-h-[32px] py-1 px-2 rounded-lg text-[11px] font-bold transition-all ${
                      splitMode === opt.id
                        ? 'bg-[var(--color-surface-raised)] text-[var(--color-accent)] shadow-xs'
                        : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Today's Progress Bar */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] tabular-nums">
                <span className="text-[var(--color-text-muted)] font-medium">
                  Hoje: <strong className="text-[var(--color-text)]">{totals.todayRepsDone}</strong> /{' '}
                  {totals.todayTargetTotal} reps ({totals.todayCompletedExercises}/{visibleExercises.length} feitos)
                </span>
                <span className="font-bold text-[var(--color-accent)]">{todayPct}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)]/60 overflow-hidden">
                <div
                  className="h-full bg-[var(--color-accent)] rounded-full transition-all duration-300"
                  style={{ width: `${todayPct}%` }}
                />
              </div>
            </div>

            {/* Annual Real Cumulative Bar (never mocked) */}
            <div className="pt-2 border-t border-[var(--color-border)]/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)] tabular-nums">
              <span className="flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0" />
                <span>
                  Acumulado 2027:{' '}
                  <strong className="text-[var(--color-text)]">
                    {totals.yearTotalReps.toLocaleString('pt-BR')}
                  </strong>{' '}
                  / {ANNUAL_CALISTHENICS_TARGET_TOTAL.toLocaleString('pt-BR')} reps ({annualPct}%)
                </span>
              </span>
              <span className="text-[10px] text-[var(--color-text-subtle)]">
                Meta anual: {ANNUAL_CALISTHENICS_TARGET_PER_EXERCISE.toLocaleString('pt-BR')}/ex ·{' '}
                {totals.loggedDaysCount}d log
              </span>
            </div>
          </div>

          {/* Discreet Achilles Safety Notice */}
          {showsCalfExercise && (
            <div className="px-3 py-2 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-[11px] text-[var(--color-text-muted)] flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0 mt-0.5" />
              <span>
                <strong className="text-[var(--color-text)]">Aquiles:</strong> se houver rigidez matinal, pause a panturrilha diária ou alterne dias com o tibial.
              </span>
            </div>
          )}

          {/* Exercises List */}
          <div className="space-y-2.5">
            {visibleExercises.map((ex) => {
              const currentReps = todayLog?.repsByExerciseId?.[ex.id] || 0;
              const remainingReps = Math.max(0, effectiveWeek - currentReps);
              const exPct = Math.min(100, Math.round((currentReps / Math.max(1, effectiveWeek)) * 100));
              const isDone = currentReps >= effectiveWeek;
              const isCueOpen = Boolean(expandedCueIds[ex.id]);
              const isEditing = editingExerciseId === ex.id;

              return (
                <div
                  key={ex.id}
                  className={`p-3.5 rounded-2xl border transition-colors space-y-2.5 ${
                    isDone
                      ? 'bg-[var(--color-accent-soft)] border-[var(--color-accent)]/40'
                      : 'bg-[var(--color-surface)] border-[var(--color-border)]'
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent)]">
                          Editar Exercício {String(ex.order).padStart(2, '0')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingExerciseId(null)}
                          className="text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                        >
                          Cancelar
                        </button>
                      </div>
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        placeholder="Nome do exercício"
                        aria-label={`Nome do exercício ${ex.order}`}
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-xs text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
                      />
                      <textarea
                        rows={2}
                        value={draftCue}
                        onChange={(e) => setDraftCue(e.target.value)}
                        placeholder="Dica técnica opcional..."
                        aria-label={`Dica técnica do exercício ${ex.order}`}
                        className="w-full px-3 py-1.5 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-xs text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)] resize-none"
                      />
                      <button
                        type="button"
                        onClick={() => saveEdit(ex.id)}
                        disabled={!draftName.trim()}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[var(--color-accent)] disabled:opacity-40 text-[var(--color-on-accent)] text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Salvar exercício</span>
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex items-start gap-2">
                          <span className="mt-0.5 w-5 h-5 rounded-md bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[10px] font-bold text-[var(--color-text-muted)] flex items-center justify-center shrink-0 tabular-nums">
                            {ex.order}
                          </span>
                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-[var(--color-text)] leading-snug">
                              {ex.name}
                            </h4>
                            <div className="flex items-center gap-2.5 mt-1">
                              <button
                                type="button"
                                onClick={() => toggleCue(ex.id)}
                                aria-expanded={isCueOpen}
                                className="text-[11px] font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-accent)] inline-flex items-center gap-0.5"
                              >
                                <span>Dica técnica</span>
                                <ChevronDown
                                  className={`w-3 h-3 transition-transform ${isCueOpen ? 'rotate-180' : ''}`}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditing(ex.id, ex.name, ex.cue)}
                                aria-label={`Editar ${ex.name}`}
                                className="text-[11px] font-semibold text-[var(--color-text-subtle)] hover:text-[var(--color-accent)] inline-flex items-center gap-1"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Editar</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
                            isDone
                              ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                              : 'bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border border-[var(--color-border)]'
                          }`}
                        >
                          {currentReps}/{effectiveWeek}
                        </span>
                      </div>

                      {/* Per-Exercise Progress Bar (feitas / W) */}
                      <div className="w-full h-1.5 rounded-full bg-[var(--color-surface-sunken)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--color-accent)] rounded-full transition-all duration-200"
                          style={{ width: `${exPct}%` }}
                        />
                      </div>

                      {isCueOpen && (
                        <p className="text-[11px] text-[var(--color-text-muted)] leading-relaxed bg-[var(--color-surface-sunken)] border border-[var(--color-border)]/70 rounded-xl px-3 py-2">
                          {ex.cue}
                        </p>
                      )}

                      {/* Sub-series Rep Logging Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleStepReps(ex.id, currentReps, -1)}
                            aria-label={`Diminuir 1 rep de ${ex.name}`}
                            className="min-h-[34px] min-w-[34px] rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-accent)] flex items-center justify-center active:scale-95 transition-all"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>

                          <NumericInput
                            integer
                            min={0}
                            max={500}
                            fallback={0}
                            aria-label={`Reps de ${ex.name}`}
                            value={currentReps}
                            onCommit={(val) => handleSetExactReps(ex.id, val)}
                            className="min-h-[34px] w-14 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-center text-xs font-bold text-[var(--color-text)] tabular-nums focus:outline-none focus:border-[var(--color-accent)]"
                          />

                          <button
                            type="button"
                            onClick={() => handleStepReps(ex.id, currentReps, 1)}
                            aria-label={`Adicionar 1 rep de ${ex.name}`}
                            className="min-h-[34px] px-2 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-accent)] inline-flex items-center gap-0.5 active:scale-95 transition-all"
                          >
                            <Plus className="w-3 h-3" />
                            <span>1</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleStepReps(ex.id, currentReps, 5)}
                            aria-label={`Adicionar 5 reps de ${ex.name}`}
                            className="min-h-[34px] px-2 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-accent)] active:scale-95 transition-all"
                          >
                            +5
                          </button>

                          {effectiveWeek >= 10 && (
                            <button
                              type="button"
                              onClick={() => handleStepReps(ex.id, currentReps, 10)}
                              aria-label={`Adicionar 10 reps de ${ex.name}`}
                              className="min-h-[34px] px-2 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-accent)] active:scale-95 transition-all"
                            >
                              +10
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleFillRemainingOrReset(ex.id, currentReps)}
                          aria-label={
                            isDone
                              ? `Desmarcar ${ex.name}`
                              : `Concluir restante de ${ex.name} (+${remainingReps})`
                          }
                          className={`min-h-[34px] px-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition-all active:scale-95 ${
                            isDone
                              ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] shadow-xs'
                              : 'bg-[var(--color-surface-raised)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-accent)]'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                          <span>
                            {isDone
                              ? 'Feito'
                              : currentReps > 0
                                ? `Restante (+${remainingReps})`
                                : `Restante (${effectiveWeek})`}
                          </span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {savedNotice && (
            <div
              role="status"
              className="p-3 rounded-2xl bg-[var(--color-accent-soft)] border border-[var(--color-accent)]/40 text-xs font-medium text-[var(--color-text)]"
            >
              {savedNotice}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[var(--color-border)] bg-[var(--color-surface)] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--color-surface-raised)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={handleCompleteSession}
            className="min-h-[44px] flex-1 px-4 py-2 rounded-xl bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all"
          >
            <Check className="w-4 h-4 stroke-[2.5]" />
            <span>
              {todayLog?.completedAt ? 'Atualizar Sessão de Hoje' : 'Concluir Sessão de Hoje'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
