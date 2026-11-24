import { useState, useMemo } from 'react';
import { Feather, Repeat, Scale } from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { calculateAdaptiveTDEE, getLocalDateString } from '../../utils/engine';
import { getTranslations, resolveInitialLanguage } from '../../utils/i18n';
import { PhysicalProgressTab } from './PhysicalProgressTab';
import { SystemsProgressTab } from './SystemsProgressTab';

interface ProgressViewProps {
  onOpenWeeklyReview: () => void;
  onOpenWeighInModal: () => void;
  onOpenHealthSync?: () => void;
}

type ProgressHubTab = 'physical' | 'mind' | 'systems';

export function ProgressView({ onOpenWeeklyReview, onOpenWeighInModal, onOpenHealthSync }: ProgressViewProps) {
  const { state } = useFitness();
  const { weights, loggedFoods, profile, reflections } = state;

  const [hubTab, setHubTab] = useState<ProgressHubTab>('physical');

  const tdeeData = useMemo(
    () => calculateAdaptiveTDEE(weights, loggedFoods, 21),
    [weights, loggedFoods]
  );

  const mindStats = useMemo(() => {
    const morningCount = reflections.filter((r) => r.type === 'morning').length;
    const eveningCount = reflections.filter((r) => r.type === 'evening').length;
    const freeformCount = reflections.filter((r) => r.type === 'freeform').length;

    const uniqueDates = new Set(reflections.map((r) => r.date));
    const now = new Date();
    let daysReflectedPast30 = 0;
    for (let i = 0; i < 30; i++) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      if (uniqueDates.has(getLocalDateString(d))) {
        daysReflectedPast30++;
      }
    }

    return {
      total: reflections.length,
      morningCount,
      eveningCount,
      freeformCount,
      daysReflectedPast30,
      consistencyRate: Math.round((daysReflectedPast30 / 30) * 100),
    };
  }, [reflections]);

  const lang = profile.language || resolveInitialLanguage();
  const t = getTranslations(lang);

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Editorial Header */}
      <div className="px-1 pt-1 pb-0.5">
        <h1 className="stoic-title text-2xl font-bold tracking-tight text-[var(--color-text)]">
          {t.progress.title}
        </h1>
      </div>

      {/* Primary Hub Tabs: Physical · Mind · Systems */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl shadow-xs">
        <button
          onClick={() => setHubTab('physical')}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-all ${
            hubTab === 'physical'
              ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] shadow-xs'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
          }`}
        >
          <Scale className="w-3.5 h-3.5" />
          <span>{t.progress.physical}</span>
        </button>

        <button
          onClick={() => setHubTab('mind')}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-all ${
            hubTab === 'mind'
              ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] shadow-xs'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
          }`}
        >
          <Feather className="w-3.5 h-3.5" />
          <span>{t.progress.contemplative}</span>
        </button>

        <button
          onClick={() => setHubTab('systems')}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-all ${
            hubTab === 'systems'
              ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] shadow-xs'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
          }`}
        >
          <Repeat className="w-3.5 h-3.5" />
          <span>{t.progress.systems}</span>
        </button>
      </div>

      {/* 1. PHYSICAL TRAJECTORY HUB */}
      {hubTab === 'physical' && (
        <PhysicalProgressTab
          tdeeData={tdeeData}
          onOpenWeeklyReview={onOpenWeeklyReview}
          onOpenWeighInModal={onOpenWeighInModal}
          onOpenHealthSync={onOpenHealthSync}
        />
      )}

      {/* 2. CONTEMPLATIVE CONSISTENCY HUB */}
      {hubTab === 'mind' && (
        <div className="space-y-4">
          <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3.5 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--color-accent)]">
                <Feather className="w-4 h-4" />
                <span>Contemplative Cadence</span>
              </div>
              <span className="text-xs font-bold text-[var(--color-text)]">
                {mindStats.consistencyRate}% last 30d
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 bg-[var(--color-surface-sunken)] rounded-2xl border border-[var(--color-border)]">
                <span className="text-[10px] text-[var(--color-text-subtle)] uppercase font-bold block mb-1">
                  Morning Intentions
                </span>
                <span className="text-lg font-black text-[var(--color-text)] block">
                  {mindStats.morningCount}
                </span>
                <span className="text-[9px] text-[var(--color-text-muted)] block">Logged</span>
              </div>

              <div className="p-3 bg-[var(--color-surface-sunken)] rounded-2xl border border-[var(--color-border)]">
                <span className="text-[10px] text-[var(--color-text-subtle)] uppercase font-bold block mb-1">
                  Evening Audits
                </span>
                <span className="text-lg font-black text-[var(--color-text)] block">
                  {mindStats.eveningCount}
                </span>
                <span className="text-[9px] text-[var(--color-text-muted)] block">Logged</span>
              </div>

              <div className="p-3 bg-[var(--color-surface-sunken)] rounded-2xl border border-[var(--color-border)]">
                <span className="text-[10px] text-[var(--color-text-subtle)] uppercase font-bold block mb-1">
                  Active Days
                </span>
                <span className="text-lg font-black text-[var(--color-text)] block">
                  {mindStats.daysReflectedPast30} / 30
                </span>
                <span className="text-[9px] text-[var(--color-text-muted)] block">Days</span>
              </div>
            </div>

            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
              In Stoic psychology, consistent evening review without guilt is the single highest leverage
              mechanism for cognitive clarity and self-command.
            </p>
          </section>

          <section className="p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
            <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
              Recent Reflection Insights
            </span>

            {reflections.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--color-text-muted)] border border-dashed border-[var(--color-border)] rounded-2xl">
                No reflections logged yet. Visit the Mind tab to begin your first morning reflection.
              </div>
            ) : (
              <div className="space-y-2.5">
                {reflections.slice(0, 4).map((r) => (
                  <div
                    key={r.id}
                    className="p-3.5 bg-[var(--color-surface-sunken)] rounded-2xl border border-[var(--color-border)] space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[var(--color-text)] capitalize">
                        {r.type} Reflection
                      </span>
                      <span className="text-[var(--color-text-muted)]">{r.date}</span>
                    </div>
                    {r.freeformContent ? (
                      <p className="text-xs text-[var(--color-text)] line-clamp-2 italic">
                        "{r.freeformContent}"
                      </p>
                    ) : r.promptAnswers ? (
                      <p className="text-xs text-[var(--color-text)] line-clamp-2 italic">
                        "{Object.values(r.promptAnswers)[0] || 'Reflective entry'}"
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 3. SYSTEMS & HABITS CONSISTENCY HUB */}
      {hubTab === 'systems' && <SystemsProgressTab />}
    </div>
  );
}
