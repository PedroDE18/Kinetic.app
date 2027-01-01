import { useState } from 'react';
import { CalendarRange, Play, Waves, Zap } from 'lucide-react';
import {
  ADHERENCE_GEARS,
  AdherenceGearId,
  AnnualCycleBlockInfo,
  ContinuousQueueState,
  SwimEligibilityInfo,
  WeeklyAdherenceSnapshot,
} from '../../utils/trainingPlan2027';

interface Plan2027HeaderCardProps {
  queueState: ContinuousQueueState;
  blockInfo: AnnualCycleBlockInfo;
  effectiveWeek: number;
  adherence: WeeklyAdherenceSnapshot;
  swimEligibility: SwimEligibilityInfo;
  expressMode: boolean;
  onToggleExpressMode: () => void;
  onStartNext: (expressOnly: boolean) => void;
}

export function Plan2027HeaderCard({
  queueState,
  blockInfo,
  effectiveWeek,
  adherence,
  swimEligibility,
  expressMode,
  onToggleExpressMode,
  onStartNext,
}: Plan2027HeaderCardProps) {
  const defaultGear: AdherenceGearId =
    adherence.activeGear === 'none' ? 'base' : adherence.activeGear;
  const [selectedGear, setSelectedGear] = useState<AdherenceGearId>(defaultGear);
  const activeGearSpec =
    ADHERENCE_GEARS.find((g) => g.id === selectedGear) || ADHERENCE_GEARS[1];

  const nextTmpl = queueState.nextTemplate;

  return (
    <section className="k-card p-4 sm:p-5 space-y-4">
      {/* Top Meta Row: Queue label + 52-Week Block Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="k-section-title">Próxima na Fila Contínua</span>
        </div>
        <span
          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border inline-flex items-center gap-1 tabular-nums ${
            blockInfo.isDeload
              ? 'bg-[var(--color-warning-soft)] border-[var(--color-warning)]/40 text-[var(--color-warning)]'
              : 'bg-[var(--color-surface-sunken)] border-[var(--color-border)] text-[var(--color-text-muted)]'
          }`}
        >
          <CalendarRange className="w-3 h-3 text-[var(--color-accent)]" />
          <span>
            Bloco {blockInfo.block}/4 · Sem. {effectiveWeek}/52 · {blockInfo.phaseLabel}
          </span>
        </span>
      </div>

      {/* Next Up Session CTA */}
      {nextTmpl && (
        <div className="p-3.5 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] space-y-3">
          <div className="space-y-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="k-display text-lg text-[var(--color-text)] leading-tight">
                  {nextTmpl.name}
                </h3>
                {nextTmpl.estimatedDuration && (
                  <span className="text-[11px] font-medium text-[var(--color-text-subtle)] shrink-0">
                    {nextTmpl.estimatedDuration}
                  </span>
                )}
              </div>
              {nextTmpl.alliedCardio && (
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  Cardio aliado: <strong className="text-[var(--color-text)]">{nextTmpl.alliedCardio}</strong>
                </p>
              )}
              {nextTmpl.cardioRule && (
                <p className="text-[11px] text-[var(--color-accent)] font-medium">
                  {nextTmpl.cardioRule}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onStartNext(true)}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-[var(--color-surface-raised)] border border-[var(--color-border)] hover:border-[var(--color-accent)] text-[var(--color-text)] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
              >
                <Zap className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0" />
                <span>Express 20m</span>
              </button>
              <button
                type="button"
                onClick={() => onStartNext(expressMode)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all"
              >
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                <span>{expressMode ? 'Iniciar Express' : 'Iniciar'}</span>
              </button>
            </div>
          </div>

          {/* Visual 4-Step Continuous Queue Indicator (no fixed weekdays) */}
          {queueState.orderedQueue.length > 0 && (
            <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-[var(--color-border)]/70">
              {queueState.orderedQueue.map((tmpl, idx) => {
                const isNext = idx === queueState.nextIndex;
                const shortName = tmpl.name.replace(/^Sessão\s+\d+\s+—\s+/i, '');
                return (
                  <div
                    key={tmpl.id}
                    className={`px-2 py-1.5 rounded-xl text-center border transition-colors ${
                      isNext
                        ? 'bg-[var(--color-accent-soft)] border-[var(--color-accent)]/50 text-[var(--color-accent)]'
                        : 'bg-[var(--color-surface)] border-[var(--color-border)]/60 text-[var(--color-text-subtle)]'
                    }`}
                  >
                    <div className="text-[10px] font-bold tabular-nums">
                      {tmpl.sessionCode || `0${idx + 1}`}
                    </div>
                    <div className="text-[10px] font-semibold truncate">{shortName}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3 Marchas de Aderência */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="k-section-title">3 Marchas de Aderência</span>
          <span className="text-[10px] text-[var(--color-text-subtle)] tabular-nums">
            Últimos 7d: {adherence.strengthSessionsLast7d}/4 força · {adherence.cardioSessionsLast7d} cardio ·{' '}
            {adherence.calisthenicsDaysLast7d} calist.
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {ADHERENCE_GEARS.map((gear) => {
            const isSelected = selectedGear === gear.id;
            const isAchieved = adherence.activeGear === gear.id;
            return (
              <button
                key={gear.id}
                type="button"
                onClick={() => setSelectedGear(gear.id)}
                aria-pressed={isSelected}
                className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-left transition-all ${
                  isSelected
                    ? 'bg-[var(--color-surface-raised)] border-[var(--color-accent)]/60 text-[var(--color-text)]'
                    : 'bg-[var(--color-surface-sunken)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold">{gear.label}</span>
                  {isAchieved && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-accent)] shrink-0" />
                  )}
                </div>
                <div className="text-[10px] text-[var(--color-text-subtle)] truncate">
                  {gear.subtitle}
                </div>
              </button>
            );
          })}
        </div>

        <div className="px-3 py-2 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]/70 text-[11px] text-[var(--color-text-muted)] leading-relaxed flex flex-col gap-1">
          <span>{activeGearSpec.summary}</span>
          {selectedGear === 'bonus' && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-text)]">
              <Waves className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0" />
              {swimEligibility.canSwimToday
                ? swimEligibility.lastPullDate
                  ? `Natação liberada hoje (${swimEligibility.daysSincePull}d desde o último Pull).`
                  : 'Natação liberada (regra: ≥ 3 dias após Pull).'
                : `Natação: aguarde mais ${swimEligibility.daysRemaining} dia(s) após o último Pull (${swimEligibility.lastPullDate}).`}
            </span>
          )}
        </div>
      </div>

      {/* Express 20 min Toggle + Double Progression Note */}
      <div className="pt-2 border-t border-[var(--color-border)] space-y-2">
        <button
          type="button"
          onClick={onToggleExpressMode}
          aria-pressed={expressMode}
          className={`w-full min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 transition-all active:scale-[0.99] ${
            expressMode
              ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] border-transparent shadow-xs'
              : 'bg-[var(--color-surface-raised)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-accent)]/50'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span>Modo Express (20 min)</span>
          </span>
          <span className="text-[10px] opacity-85 shrink-0">
            {expressMode ? 'ATIVO · 2 principais' : 'OFF'}
          </span>
        </button>

        <p className="text-[11px] text-[var(--color-text-subtle)] leading-snug">
          {blockInfo.guidance}
        </p>
      </div>
    </section>
  );
}
