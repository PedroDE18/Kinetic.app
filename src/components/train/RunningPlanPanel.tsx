import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  HeartPulse,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Waves,
} from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { estimateCardioThresholds, formatPaceSec } from '../../utils/cardioPhysiology';
import {
  BONUS_EXPERIMENTS_2027,
  CARDIO_PAIRING_RULES_2027,
  DEFAULT_HR_ZONES_2027,
  getSwimEligibilityAfterPull,
  RECOVERY_YOGA_SEQUENCE_2027,
} from '../../utils/trainingPlan2027';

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
  summary: string;
  objective: string;
  sessions: RunningPlanSession[];
}

export const RUNNING_PHASES: RunningPhase[] = [
  {
    phase: 1,
    title: 'Fase 1 — Caminhada + trote curto (1:2)',
    summary: 'Caminhada + trote curto (1:2) · 25–30 min',
    objective: 'Readaptar impacto mantendo Z2 limpa; repetir sem culpa se houver cansaço ou dor no dia seguinte.',
    sessions: [
      { id: 'p1-z2-a', slotLabel: 'Z2 · Pernas Ant.', kind: 'z2', prescription: '25–30 min: caminhada + trote curto (1:2) em Z2 (≤ ~145 bpm)', suggestedMinutes: 28, notes: 'F1 Z2 A: caminhada + trote curto 1:2' },
      { id: 'p1-fa-a', slotLabel: 'Fartlek A · Push', kind: 'fartlek', prescription: '25 min (pernas frescas): base Z2 + blocos breves de trote em Z4', suggestedMinutes: 25, notes: 'F1 Fartlek A (pernas frescas)' },
      { id: 'p1-z2-b', slotLabel: 'Z2 · Pernas Post.', kind: 'z2', prescription: '25–30 min: caminhada + trote curto (1:2) ou bike Z2', suggestedMinutes: 28, notes: 'F1 Z2 B: caminhada + trote curto 1:2' },
      { id: 'p1-fa-b', slotLabel: 'Fartlek B · Pull', kind: 'fartlek', prescription: '25 min (pernas frescas): base Z2 + blocos breves em Z4', suggestedMinutes: 25, notes: 'F1 Fartlek B (pernas frescas)' },
    ],
  },
  {
    phase: 2,
    title: 'Fase 2 — Trote + caminhada (2:1)',
    summary: 'Trote + caminhada (2:1) · 25–30 min',
    objective: 'Aumentar tempo de trote leve mantendo recuperação confortável em Z2.',
    sessions: [
      { id: 'p2-z2-a', slotLabel: 'Z2 · Pernas Ant.', kind: 'z2', prescription: '25–30 min: trote + caminhada (2:1) em Z2 (≤ ~145 bpm)', suggestedMinutes: 28, notes: 'F2 Z2 A: trote + caminhada 2:1' },
      { id: 'p2-fa-a', slotLabel: 'Fartlek A · Push', kind: 'fartlek', prescription: '25–28 min (pernas frescas): Z2 + picos curtos Z4', suggestedMinutes: 26, notes: 'F2 Fartlek A' },
      { id: 'p2-z2-b', slotLabel: 'Z2 · Pernas Post.', kind: 'z2', prescription: '25–30 min: trote + caminhada (2:1) ou bike Z2', suggestedMinutes: 28, notes: 'F2 Z2 B: trote + caminhada 2:1' },
      { id: 'p2-fa-b', slotLabel: 'Fartlek B · Pull', kind: 'fartlek', prescription: '25–28 min (pernas frescas): Z2 + picos curtos Z4', suggestedMinutes: 26, notes: 'F2 Fartlek B' },
    ],
  },
  {
    phase: 3,
    title: 'Fase 3 — Corrida contínua leve (20 min Z2)',
    summary: 'Corrida contínua leve · 20 min Z2',
    objective: 'Consolidar 20 min contínuos em base aeróbica Z2 sem entrar em Z3.',
    sessions: [
      { id: 'p3-z2-a', slotLabel: 'Z2 · Pernas Ant.', kind: 'z2', prescription: '20 min corrida contínua leve em Z2 (≤ ~145 bpm)', suggestedMinutes: 20, notes: 'F3 Z2 A: 20m contínuos Z2' },
      { id: 'p3-fa-a', slotLabel: 'Fartlek A · Push', kind: 'fartlek', prescription: '25 min (pernas frescas): Z2 + estímulos Z4 controlados', suggestedMinutes: 25, notes: 'F3 Fartlek A' },
      { id: 'p3-z2-b', slotLabel: 'Z2 · Pernas Post.', kind: 'z2', prescription: '20 min corrida contínua leve em Z2 ou bike Z2', suggestedMinutes: 20, notes: 'F3 Z2 B: 20m contínuos Z2' },
      { id: 'p3-fa-b', slotLabel: 'Fartlek B · Pull', kind: 'fartlek', prescription: '25 min (pernas frescas): Z2 + estímulos Z4 controlados', suggestedMinutes: 25, notes: 'F3 Fartlek B' },
    ],
  },
  {
    phase: 4,
    title: 'Fase 4 — Corrida contínua leve (30 min Z2)',
    summary: 'Corrida contínua leve · 30 min Z2',
    objective: 'Estender a base contínua para 30 min confortáveis em Z2.',
    sessions: [
      { id: 'p4-z2-a', slotLabel: 'Z2 · Pernas Ant.', kind: 'z2', prescription: '30 min corrida contínua leve em Z2 (≤ ~145 bpm)', suggestedMinutes: 30, notes: 'F4 Z2 A: 30m contínuos Z2' },
      { id: 'p4-fa-a', slotLabel: 'Fartlek A · Push', kind: 'fartlek', prescription: '28 min (pernas frescas): Z2 + blocos Z4 próximos a ~6:30/km', suggestedMinutes: 28, notes: 'F4 Fartlek A' },
      { id: 'p4-z2-b', slotLabel: 'Z2 · Pernas Post.', kind: 'z2', prescription: '30 min corrida contínua leve em Z2 ou bike Z2', suggestedMinutes: 30, notes: 'F4 Z2 B: 30m contínuos Z2' },
      { id: 'p4-fa-b', slotLabel: 'Fartlek B · Pull', kind: 'fartlek', prescription: '28 min (pernas frescas): Z2 + blocos Z4 próximos a ~6:30/km', suggestedMinutes: 28, notes: 'F4 Fartlek B' },
    ],
  },
  {
    phase: 5,
    title: 'Fase 5 — Z2 + acelerações suaves',
    summary: 'Z2 + acelerações suaves · 30–35 min',
    objective: 'Manter 30–35 min em Z2 integrando acelerações suaves sem fadiga residual.',
    sessions: [
      { id: 'p5-z2-a', slotLabel: 'Z2 · Pernas Ant.', kind: 'z2', prescription: '30–35 min Z2 + acelerações suaves ao final', suggestedMinutes: 32, notes: 'F5 Z2 A: 30–35m Z2 + acelerações' },
      { id: 'p5-fa-a', slotLabel: 'Fartlek A · Push', kind: 'fartlek', prescription: '30–35 min (pernas frescas): Z2 + intervalos Z4 a ~6:30/km', suggestedMinutes: 32, notes: 'F5 Fartlek A' },
      { id: 'p5-z2-b', slotLabel: 'Z2 · Pernas Post.', kind: 'z2', prescription: '30–35 min Z2 (corrida ou bike Z2)', suggestedMinutes: 32, notes: 'F5 Z2 B: 30–35m Z2' },
      { id: 'p5-fa-b', slotLabel: 'Fartlek B · Pull', kind: 'fartlek', prescription: '30–35 min (pernas frescas): Z2 + intervalos Z4 a ~6:30/km', suggestedMinutes: 32, notes: 'F5 Fartlek B' },
    ],
  },
  {
    phase: 6,
    title: 'Fase 6 — Ritmo sustentado alvo',
    summary: 'Ritmo sustentado alvo · 6:30/km × 30 min',
    objective: 'Sustentar o ritmo alvo de 6:30/km por 30 min contínuos.',
    sessions: [
      { id: 'p6-z2-a', slotLabel: 'Z2 · Pernas Ant.', kind: 'z2', prescription: '30–35 min contínuos em Z2 (≤ ~145 bpm)', suggestedMinutes: 32, notes: 'F6 Z2 A: 30–35m Z2' },
      { id: 'p6-fa-a', slotLabel: 'Fartlek A · Push', kind: 'fartlek', prescription: '30 min (pernas frescas): blocos longos a 6:30/km + recuperação Z2', suggestedMinutes: 30, notes: 'F6 Fartlek A @ 6:30/km' },
      { id: 'p6-z2-b', slotLabel: 'Z2 · Pernas Post.', kind: 'z2', prescription: '30–35 min contínuos em Z2 ou bike Z2', suggestedMinutes: 32, notes: 'F6 Z2 B: 30–35m Z2' },
      { id: 'p6-test', slotLabel: 'Alvo · 6:30/km', kind: 'test', prescription: '30 min contínuos no ritmo alvo de 6:30/km', suggestedMinutes: 30, notes: 'F6 Ritmo sustentado alvo: 6:30/km × 30 min' },
    ],
  },
];

const STORAGE_KEY = 'eunoia_running_plan_v1';

interface RunningPlanState {
  currentPhase: number;
  completedSessionIds: string[];
  zoneRanges: Record<'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5', string>;
}

const DEFAULT_ZONE_RANGES: Record<'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5', string> = {
  Z1: DEFAULT_HR_ZONES_2027[0].defaultRangeLabel,
  Z2: DEFAULT_HR_ZONES_2027[1].defaultRangeLabel,
  Z3: DEFAULT_HR_ZONES_2027[2].defaultRangeLabel,
  Z4: DEFAULT_HR_ZONES_2027[3].defaultRangeLabel,
  Z5: DEFAULT_HR_ZONES_2027[4].defaultRangeLabel,
};

function loadPlanState(): RunningPlanState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.currentPhase === 'number' && Array.isArray(parsed.completedSessionIds)) {
        const savedZones = parsed.zoneRanges && typeof parsed.zoneRanges === 'object' ? parsed.zoneRanges : {};
        return {
          currentPhase: Math.max(1, Math.min(6, parsed.currentPhase)),
          completedSessionIds: parsed.completedSessionIds,
          zoneRanges: {
            Z1: typeof savedZones.Z1 === 'string' && savedZones.Z1.trim() ? savedZones.Z1 : DEFAULT_ZONE_RANGES.Z1,
            Z2: typeof savedZones.Z2 === 'string' && savedZones.Z2.trim() ? savedZones.Z2 : DEFAULT_ZONE_RANGES.Z2,
            Z3: typeof savedZones.Z3 === 'string' && savedZones.Z3.trim() ? savedZones.Z3 : DEFAULT_ZONE_RANGES.Z3,
            Z4: typeof savedZones.Z4 === 'string' && savedZones.Z4.trim() ? savedZones.Z4 : DEFAULT_ZONE_RANGES.Z4,
            Z5: typeof savedZones.Z5 === 'string' && savedZones.Z5.trim() ? savedZones.Z5 : DEFAULT_ZONE_RANGES.Z5,
          },
        };
      }
    }
  } catch (err) {
    console.warn('Failed reading running plan state:', err);
  }
  return { currentPhase: 1, completedSessionIds: [], zoneRanges: { ...DEFAULT_ZONE_RANGES } };
}

export function RunningPlanPanel({
  onOpenLogger,
}: {
  onOpenLogger: () => void;
}) {
  const { state } = useFitness();
  const [planState, setPlanState] = useState<RunningPlanState>(loadPlanState);
  const [editingZones, setEditingZones] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);

  const runPhysiology = useMemo(
    () => estimateCardioThresholds(state.cardioSessions, { modality: 'running' }),
    [state.cardioSessions]
  );

  const swimEligibility = useMemo(
    () => getSwimEligibilityAfterPull(state.completedWorkouts),
    [state.completedWorkouts]
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(planState));
    } catch (err) {
      console.warn('Failed saving running plan state:', err);
    }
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

  const updateZoneRange = (zone: 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5', value: string) => {
    setPlanState((prev) => ({
      ...prev,
      zoneRanges: {
        ...prev.zoneRanges,
        [zone]: value,
      },
    }));
  };

  return (
    <div className="space-y-4">
      {/* 1. Zonas de FC — Espectro Sequencial Separado (nunca juntar Z2 com Z4/Z5) */}
      <section className="k-card p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-accent)] flex items-center gap-1.5">
              <HeartPulse className="w-3.5 h-3.5" />
              <span>Zonas de FC · Espectro Sequencial</span>
            </div>
            <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
              Limites configuráveis · Z2 e Z4/Z5 sempre separados (minimizar Z3).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditingZones((v) => !v)}
            aria-expanded={editingZones}
            className="min-h-[32px] px-2.5 py-1 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[11px] font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-accent)] inline-flex items-center gap-1 shrink-0"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>{editingZones ? 'Concluir' : 'Limites'}</span>
          </button>
        </div>

        <div className="divide-y divide-[var(--color-border)] rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-sunken)] overflow-hidden">
          {DEFAULT_HR_ZONES_2027.map((z) => {
            const isZ2 = z.zone === 'Z2';
            const isZ3 = z.zone === 'Z3';
            return (
              <div
                key={z.zone}
                className={`px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                  isZ2 ? 'bg-[var(--color-accent-soft)]' : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-7 h-6 rounded-md text-[10px] font-black flex items-center justify-center shrink-0 tabular-nums ${
                      isZ2
                        ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                        : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)]'
                    }`}
                  >
                    {z.zone}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-[var(--color-text)]">{z.title}</span>
                      {z.caution && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-subtle)] font-semibold">
                          {z.caution}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-[var(--color-text-muted)] truncate">
                      {z.role}
                    </div>
                  </div>
                </div>

                {editingZones ? (
                  <input
                    type="text"
                    aria-label={`Limite de FC para ${z.zone}`}
                    value={planState.zoneRanges[z.zone]}
                    onChange={(e) => updateZoneRange(z.zone, e.target.value)}
                    className="w-28 min-h-[30px] px-2 py-1 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[11px] font-mono text-right text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
                  />
                ) : (
                  <span
                    className={`text-[11px] font-mono font-semibold tabular-nums shrink-0 ${
                      isZ3 ? 'text-[var(--color-text-subtle)]' : 'text-[var(--color-text)]'
                    }`}
                  >
                    {planState.zoneRanges[z.zone]}
                  </span>
                )}
              </div>
            );
          })}
        </div>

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

      {/* 2. 6 Fases Repetíveis de Corrida (Alvo: 6:30/km × 30 min) */}
      <section className="k-card p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="k-section-title">Corrida · 6 Fases Repetíveis</span>
            <h3 className="text-sm font-bold text-[var(--color-text)] mt-0.5">
              Alvo final: 6:30/km × 30 min
            </h3>
            <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
              Repita a fase sem culpa em caso de cansaço ou dor persistente no dia seguinte.
            </p>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text)] tabular-nums shrink-0">
            F{activePhase.phase}/6
          </span>
        </div>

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
                className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold shrink-0 border inline-flex items-center gap-1.5 transition-all ${
                  isActive
                    ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] border-transparent shadow-xs'
                    : isAllDone
                      ? 'bg-[var(--color-success-soft)] text-[var(--color-success)] border-[var(--color-success)]/30'
                      : 'bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                }`}
              >
                <span>F{p.phase}</span>
                <span className="opacity-75 text-[10px] tabular-nums">{doneCount}/4</span>
              </button>
            );
          })}
        </div>

        {/* Active Phase Detail */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[var(--color-text)]">{activePhase.title}</h4>
              <p className="text-[11px] text-[var(--color-text-muted)]">{activePhase.summary}</p>
            </div>
            <span className="text-xs font-black text-[var(--color-accent)] tabular-nums shrink-0">
              {completedInPhase}/4
            </span>
          </div>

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
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-subtle)] tabular-nums">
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
        </div>
      </section>

      {/* 3. Regras de Emparelhamento (sem dias fixos) */}
      <section className="k-card p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="k-section-title">Regras de Emparelhamento (sem dias fixos)</span>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${
              swimEligibility.canSwimToday
                ? 'bg-[var(--color-surface-sunken)] border-[var(--color-border)] text-[var(--color-text-muted)]'
                : 'bg-[var(--color-warning-soft)] border-[var(--color-warning)]/40 text-[var(--color-warning)]'
            }`}
          >
            <Waves className="w-3 h-3 text-[var(--color-accent)]" />
            <span>
              {swimEligibility.canSwimToday
                ? 'Natação ok'
                : `Natação em ${swimEligibility.daysRemaining}d`}
            </span>
          </span>
        </div>

        <div className="divide-y divide-[var(--color-border)] text-xs">
          {CARDIO_PAIRING_RULES_2027.map((item) => (
            <div key={item.session} className="py-2 flex items-start justify-between gap-3">
              <span className="font-semibold text-[var(--color-text)] shrink-0">
                {item.session}
              </span>
              <span className="text-[11px] text-[var(--color-text-muted)] text-right leading-snug">
                {item.rule}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Referência Rápida de Recuperação & Bônus (secundária, recolhível) */}
      <section className="k-card p-4 space-y-3">
        <button
          type="button"
          onClick={() => setRecoveryOpen((v) => !v)}
          aria-expanded={recoveryOpen}
          className="w-full flex items-center justify-between gap-2 text-left"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Moon className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
            <div className="min-w-0">
              <span className="k-section-title block">Recuperação &amp; Experimentos Bônus</span>
              <span className="text-[11px] text-[var(--color-text-muted)]">
                Yoga noturna zero suor (7 min) · Dragon Flag · Mobilidade · Pré-rucking
              </span>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[var(--color-text-subtle)] shrink-0 transition-transform ${
              recoveryOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {recoveryOpen && (
          <div className="pt-2 border-t border-[var(--color-border)] space-y-3.5">
            {/* Yoga noturna zero suor (7 min, pós-banho) */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[var(--color-text)] flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                <span>Yoga noturna zero suor (7 min, pós-banho)</span>
              </div>
              <div className="p-3 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]/70 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--color-text-muted)]">
                {RECOVERY_YOGA_SEQUENCE_2027.map((step, idx) => (
                  <span key={step.pose} className="inline-flex items-center gap-1">
                    <strong className="text-[var(--color-text)]">{step.pose}</strong>
                    <span>({step.duration})</span>
                    {idx < RECOVERY_YOGA_SEQUENCE_2027.length - 1 && (
                      <span className="text-[var(--color-text-subtle)] mx-0.5">→</span>
                    )}
                  </span>
                ))}
              </div>
            </div>

            {/* Experimentos Bônus (volume baixo, nunca obrigatórios) */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[var(--color-text)] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                <span>Experimentos Bônus (volume baixo, nunca obrigatórios)</span>
              </div>
              <div className="space-y-1.5">
                {BONUS_EXPERIMENTS_2027.map((exp) => (
                  <div
                    key={exp.title}
                    className="p-2.5 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]/70 text-[11px]"
                  >
                    <strong className="text-[var(--color-text)]">{exp.title}:</strong>{' '}
                    <span className="text-[var(--color-text-muted)]">{exp.detail}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
