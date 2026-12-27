import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronRight, HeartPulse, RotateCcw, Timer } from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { estimateCardioThresholds, formatPaceSec } from '../../utils/cardioPhysiology';

interface RunningPlanSession {
  id: string;
  slotLabel: string;
  kind: 'z2' | 'fartlek' | 'test';
  prescription: string;
  suggestedMinutes: number;
  notes: string;
}

interface RunningPhase {
  phase: number;
  title: string;
  objective: string;
  sessions: RunningPlanSession[];
}

export const RUNNING_PHASES: RunningPhase[] = [
  {
    phase: 1,
    title: 'Fase 1 — Readaptação',
    objective: 'Readaptar impacto e evitar picos de FC',
    sessions: [
      { id: 'p1-z2-a', slotLabel: 'Zona 2 · A', kind: 'z2', prescription: '30 min: 3 min trote bem leve + 1 min caminhada (FC ≤ 145)', suggestedMinutes: 30, notes: 'Fase 1 Z2 A: 3m trote / 1m caminhada, FC ≤ 145' },
      { id: 'p1-fa-a', slotLabel: 'Fartlek · A', kind: 'fartlek', prescription: '6 × (45 s a ~6:50–7:10/km + 2 min caminhada/trote leve)', suggestedMinutes: 25, notes: 'Fase 1 Fartlek A: 6×(45s @ 6:50–7:10 / 2m leve)' },
      { id: 'p1-z2-b', slotLabel: 'Zona 2 · B', kind: 'z2', prescription: '30 min: 3 min trote bem leve + 1 min caminhada (FC ≤ 145)', suggestedMinutes: 30, notes: 'Fase 1 Z2 B: 3m trote / 1m caminhada, FC ≤ 145' },
      { id: 'p1-fa-b', slotLabel: 'Fartlek · B', kind: 'fartlek', prescription: '6 × (45 s a ~6:50–7:10/km + 2 min caminhada/trote leve)', suggestedMinutes: 25, notes: 'Fase 1 Fartlek B: 6×(45s @ 6:50–7:10 / 2m leve)' },
    ],
  },
  {
    phase: 2,
    title: 'Fase 2 — Base Contínua Curta',
    objective: 'Aumentar tempo contínuo em Z2',
    sessions: [
      { id: 'p2-z2-a', slotLabel: 'Zona 2 · A', kind: 'z2', prescription: '30–35 min: 5 min trote leve + 1 min caminhada (FC ≤ 145)', suggestedMinutes: 32, notes: 'Fase 2 Z2 A: 5m trote / 1m caminhada' },
      { id: 'p2-fa-a', slotLabel: 'Fartlek · A', kind: 'fartlek', prescription: '6 × (1 min a ~6:40–7:00/km + 2 min trote bem leve)', suggestedMinutes: 26, notes: 'Fase 2 Fartlek A: 6×(1m @ 6:40–7:00 / 2m leve)' },
      { id: 'p2-z2-b', slotLabel: 'Zona 2 · B', kind: 'z2', prescription: '30–35 min: 5 min trote leve + 1 min caminhada (FC ≤ 145)', suggestedMinutes: 32, notes: 'Fase 2 Z2 B: 5m trote / 1m caminhada' },
      { id: 'p2-fa-b', slotLabel: 'Fartlek · B', kind: 'fartlek', prescription: '6 × (1 min a ~6:40–7:00/km + 2 min trote bem leve)', suggestedMinutes: 26, notes: 'Fase 2 Fartlek B: 6×(1m @ 6:40–7:00 / 2m leve)' },
    ],
  },
  {
    phase: 3,
    title: 'Fase 3 — 1º Bloco Contínuo Z2',
    objective: 'Primeiro bloco contínuo em Z2',
    sessions: [
      { id: 'p3-z2-a', slotLabel: 'Zona 2 · A', kind: 'z2', prescription: '35 min contínuos bem leves (caminha 1 min se passar de 148 bpm)', suggestedMinutes: 35, notes: 'Fase 3 Z2 A: 35m contínuos ≤148 bpm' },
      { id: 'p3-fa-a', slotLabel: 'Fartlek · A', kind: 'fartlek', prescription: '6 × (90 s a ~6:35–6:50/km + 90 s trote leve)', suggestedMinutes: 27, notes: 'Fase 3 Fartlek A: 6×(90s @ 6:35–6:50 / 90s leve)' },
      { id: 'p3-z2-b', slotLabel: 'Zona 2 · B', kind: 'z2', prescription: '35 min contínuos bem leves (caminha 1 min se passar de 148 bpm)', suggestedMinutes: 35, notes: 'Fase 3 Z2 B: 35m contínuos ≤148 bpm' },
      { id: 'p3-fa-b', slotLabel: 'Fartlek · B', kind: 'fartlek', prescription: '6 × (90 s a ~6:35–6:50/km + 90 s trote leve)', suggestedMinutes: 27, notes: 'Fase 3 Fartlek B: 6×(90s @ 6:35–6:50 / 90s leve)' },
    ],
  },
  {
    phase: 4,
    title: 'Fase 4 — Acomodação ao Pace 6:30',
    objective: 'Acostumar com o pace-alvo de 6:30/km',
    sessions: [
      { id: 'p4-z2-a', slotLabel: 'Zona 2 · A', kind: 'z2', prescription: '35–40 min contínuos em Z2 (FC ≤ 145)', suggestedMinutes: 38, notes: 'Fase 4 Z2 A: 35–40m contínuos ≤145 bpm' },
      { id: 'p4-fa-a', slotLabel: 'Fartlek · A', kind: 'fartlek', prescription: '5 × (2 min a ~6:30/km + 2 min trote leve)', suggestedMinutes: 28, notes: 'Fase 4 Fartlek A: 5×(2m @ 6:30 / 2m leve)' },
      { id: 'p4-z2-b', slotLabel: 'Zona 2 · B', kind: 'z2', prescription: '35–40 min contínuos em Z2 (FC ≤ 145)', suggestedMinutes: 38, notes: 'Fase 4 Z2 B: 35–40m contínuos ≤145 bpm' },
      { id: 'p4-fa-b', slotLabel: 'Fartlek · B', kind: 'fartlek', prescription: '5 × (2 min a ~6:30/km + 2 min trote leve)', suggestedMinutes: 28, notes: 'Fase 4 Fartlek B: 5×(2m @ 6:30 / 2m leve)' },
    ],
  },
  {
    phase: 5,
    title: 'Fase 5 — Sustentação do Ritmo',
    objective: 'Sustentar o pace com menos pausas',
    sessions: [
      { id: 'p5-z2-a', slotLabel: 'Zona 2 · A', kind: 'z2', prescription: '40 min contínuos em Z2 (FC ≤ 145)', suggestedMinutes: 40, notes: 'Fase 5 Z2 A: 40m contínuos' },
      { id: 'p5-fa-a', slotLabel: 'Fartlek · A', kind: 'fartlek', prescription: '4 × (3 min a ~6:30/km + 2 min trote leve) + 1 × 5 min a 6:30/km', suggestedMinutes: 33, notes: 'Fase 5 Fartlek A: 4×(3m/2m) + 5m @ 6:30' },
      { id: 'p5-z2-b', slotLabel: 'Zona 2 · B', kind: 'z2', prescription: '40 min contínuos em Z2 (FC ≤ 145)', suggestedMinutes: 40, notes: 'Fase 5 Z2 B: 40m contínuos' },
      { id: 'p5-fa-b', slotLabel: 'Fartlek · B', kind: 'fartlek', prescription: '4 × (3 min a ~6:30/km + 2 min trote leve) + 1 × 5 min a 6:30/km', suggestedMinutes: 33, notes: 'Fase 5 Fartlek B: 4×(3m/2m) + 5m @ 6:30' },
    ],
  },
  {
    phase: 6,
    title: 'Fase 6 — Consolidação & Teste',
    objective: 'Consolidar os 30 min no ritmo-alvo (~6:30/km)',
    sessions: [
      { id: 'p6-z2-a', slotLabel: 'Zona 2 · A', kind: 'z2', prescription: '40–45 min contínuos em Z2', suggestedMinutes: 42, notes: 'Fase 6 Z2 A: 40–45m contínuos' },
      { id: 'p6-fa-a', slotLabel: 'Fartlek · Dia A', kind: 'fartlek', prescription: '3 × (6 min a ~6:30/km + 2 min trote leve)', suggestedMinutes: 32, notes: 'Fase 6 Dia A: 3×(6m @ 6:30 / 2m leve)' },
      { id: 'p6-z2-b', slotLabel: 'Zona 2 · B', kind: 'z2', prescription: '40–45 min contínuos em Z2', suggestedMinutes: 42, notes: 'Fase 6 Z2 B: 40–45m contínuos' },
      { id: 'p6-test', slotLabel: 'Teste · Dia B', kind: 'test', prescription: '20–30 min contínuos tentando sustentar ~6:30/km', suggestedMinutes: 30, notes: 'Fase 6 Teste: 20–30m contínuos @ ~6:30/km' },
    ],
  },
];

const STORAGE_KEY = 'eunoia_running_plan_v1';

interface RunningPlanState {
  currentPhase: number;
  completedSessionIds: string[];
}

function loadPlanState(): RunningPlanState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.currentPhase === 'number' && Array.isArray(parsed.completedSessionIds)) {
        return {
          currentPhase: Math.max(1, Math.min(6, parsed.currentPhase)),
          completedSessionIds: parsed.completedSessionIds,
        };
      }
    }
  } catch {}
  return { currentPhase: 1, completedSessionIds: [] };
}

export function RunningPlanPanel({
  onOpenLogger,
}: {
  onOpenLogger: () => void;
}) {
  const { state } = useFitness();
  const [planState, setPlanState] = useState<RunningPlanState>(loadPlanState);

  const runPhysiology = useMemo(
    () => estimateCardioThresholds(state.cardioSessions, { modality: 'running' }),
    [state.cardioSessions]
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(planState));
    } catch {}
  }, [planState]);

  const activePhase = RUNNING_PHASES.find((p) => p.phase === planState.currentPhase) || RUNNING_PHASES[0];
  const completedInPhase = activePhase.sessions.filter((s) =>
    planState.completedSessionIds.includes(s.id)
  ).length;
  const phaseDone = completedInPhase === activePhase.sessions.length;

  const toggleSession = (id: string) => {
    setPlanState((prev) => ({
      ...prev,
      completedSessionIds: prev.completedSessionIds.includes(id)
        ? prev.completedSessionIds.filter((x) => x !== id)
        : [...prev.completedSessionIds, id],
    }));
  };

  const resetPhase = (phaseNum: number) => {
    const target = RUNNING_PHASES.find((p) => p.phase === phaseNum);
    if (!target) return;
    const ids = new Set(target.sessions.map((s) => s.id));
    setPlanState((prev) => ({
      ...prev,
      completedSessionIds: prev.completedSessionIds.filter((id) => !ids.has(id)),
    }));
  };

  const advancePhase = () => {
    setPlanState((prev) => ({
      ...prev,
      currentPhase: Math.min(6, prev.currentPhase + 1),
    }));
  };

  return (
    <div className="space-y-3.5">
      {/* Goal & Reference Banner */}
      <section className="k-card p-4 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-accent)] flex items-center gap-1.5">
              <HeartPulse className="w-3.5 h-3.5" />
              <span>Retorno à Corrida · 6 Fases</span>
            </div>
            <h3 className="text-sm font-bold text-[var(--color-text)] mt-0.5">
              Meta: ~6:30/km por 30 min (~4,6 km contínuos)
            </h3>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text)] tabular-nums shrink-0">
            Fase {activePhase.phase}/6
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-[var(--color-text-muted)] pt-1">
          <div className="p-2.5 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]/70">
            <strong className="text-[var(--color-text)]">Zona 2:</strong> ~125–145 bpm (fala frases completas; se &gt;145–148, caminhe 1 min).
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]/70">
            <strong className="text-[var(--color-text)]">Protocolo:</strong> 5 min caminhada antes + 3–5 min soltura depois. Sempre <em>após</em> a musculação.
          </div>
        </div>
        <p className="text-[11px] text-[var(--color-text-subtle)]">
          Ref. 07/12: 6,56 km · 1:12:19 (11:02/km) · FC méd 137 / máx 187 bpm.
        </p>
        {(runPhysiology.lt1 || runPhysiology.lt2 || runPhysiology.hrrSummary.latest) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1.5 border-t border-[var(--color-border)]/60 text-[11px] text-[var(--color-text-muted)] tabular-nums">
            {runPhysiology.lt1?.hrBpm && (
              <span>
                <strong className="text-[var(--color-text)]">LT1 est.:</strong> {runPhysiology.lt1.hrBpm} bpm
                {runPhysiology.lt1.paceSecPerKm ? ` (${formatPaceSec(runPhysiology.lt1.paceSecPerKm)}/km)` : ''}
              </span>
            )}
            {runPhysiology.lt2?.hrBpm && (
              <span>
                <strong className="text-[var(--color-text)]">LT2 est.:</strong> {runPhysiology.lt2.hrBpm} bpm
                {runPhysiology.lt2.paceSecPerKm ? ` (${formatPaceSec(runPhysiology.lt2.paceSecPerKm)}/km)` : ''}
              </span>
            )}
            {runPhysiology.hrrSummary.latest && (
              <span>
                <strong className="text-[var(--color-text)]">HRR:</strong>{' '}
                {runPhysiology.hrrSummary.latest.hrr60Bpm !== undefined
                  ? `-${runPhysiology.hrrSummary.latest.hrr60Bpm} bpm/1m`
                  : runPhysiology.hrrSummary.latest.hrr120Bpm !== undefined
                    ? `-${runPhysiology.hrrSummary.latest.hrr120Bpm} bpm/2m`
                    : `${runPhysiology.hrrSummary.latest.recoveryRateBpmPerMin} bpm/m`}
                {runPhysiology.hrrSummary.latest.minutesToBaseline !== undefined
                  ? ` (base ~${runPhysiology.hrrSummary.latest.minutesToBaseline}m)`
                  : ''}
              </span>
            )}
          </div>
        )}
      </section>

      {/* Phase Selector Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {RUNNING_PHASES.map((p) => {
          const doneCount = p.sessions.filter((s) => planState.completedSessionIds.includes(s.id)).length;
          const isActive = p.phase === activePhase.phase;
          const isAllDone = doneCount === p.sessions.length;
          return (
            <button
              key={p.phase}
              type="button"
              onClick={() => setPlanState((prev) => ({ ...prev, currentPhase: p.phase }))}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border inline-flex items-center gap-1.5 transition-all ${
                isActive
                  ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] border-transparent shadow-xs'
                  : isAllDone
                  ? 'bg-[var(--color-success-soft)] text-[var(--color-success)] border-[var(--color-success)]/30'
                  : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)]'
              }`}
            >
              <span>F{p.phase}</span>
              <span className="opacity-75 text-[11px] tabular-nums">{doneCount}/4</span>
            </button>
          );
        })}
      </div>

      {/* Active Phase Card */}
      <section className="k-card p-4 sm:p-5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h4 className="text-base font-bold text-[var(--color-text)]">{activePhase.title}</h4>
            <p className="text-xs text-[var(--color-text-muted)]">{activePhase.objective}</p>
          </div>
          <span className="text-xs font-black text-[var(--color-accent)] tabular-nums shrink-0">
            {completedInPhase}/4
          </span>
        </div>

        {/* 4 Sessions (2× Z2 + 2× Fartlek) */}
        <div className="space-y-2">
          {activePhase.sessions.map((sess) => {
            const done = planState.completedSessionIds.includes(sess.id);
            return (
              <div
                key={sess.id}
                className={`p-3 rounded-2xl border transition-all flex items-start justify-between gap-2.5 ${
                  done
                    ? 'bg-[var(--color-surface-sunken)] border-[var(--color-accent)]/40'
                    : 'bg-[var(--color-surface-sunken)]/50 border-[var(--color-border)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleSession(sess.id)}
                  className="flex items-start gap-3 text-left flex-1 min-w-0"
                >
                  <div
                    className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-all ${
                      done
                        ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                        : 'border-2 border-[var(--color-border)]'
                    }`}
                  >
                    {done && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-xs font-bold ${
                          done ? 'line-through text-[var(--color-text-muted)]' : 'text-[var(--color-text)]'
                        }`}
                      >
                        {sess.slotLabel}
                      </span>
                      <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-subtle)] tabular-nums">
                        ~{sess.suggestedMinutes} min
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-text-muted)] leading-snug">
                      {sess.prescription}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={onOpenLogger}
                  title="Log cardio session"
                  className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-[11px] font-semibold text-[var(--color-text)] hover:border-[var(--color-accent)]/50 inline-flex items-center gap-1 shrink-0"
                >
                  <Timer className="w-3 h-3 text-[var(--color-accent)]" />
                  <span>Log</span>
                </button>
              </div>
            );
          })}
        </div>

        {/* Repeat / Advance Phase Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--color-border)]/70">
          <button
            type="button"
            onClick={() => resetPhase(activePhase.phase)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-muted)] inline-flex items-center gap-1.5 hover:text-[var(--color-text)]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Repetir Fase</span>
          </button>

          {activePhase.phase < 6 && (
            <button
              type="button"
              onClick={advancePhase}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition-all ${
                phaseDone
                  ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] shadow-xs'
                  : 'bg-[var(--color-surface-raised)] border border-[var(--color-border)] text-[var(--color-text)]'
              }`}
            >
              <span>{phaseDone ? 'Avançar para Fase ' + (activePhase.phase + 1) : 'Próxima Fase'}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
