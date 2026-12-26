import { useMemo, useState } from 'react';
import { useFitness } from '../../context/FitnessContext';
import { calculateAdaptiveTDEE, resolveCurrentBodyWeightKg } from '../../utils/engine';
import { calculateRecommendedNutrition } from '../../utils/profileCalculator';
import { getTranslations, resolveInitialLanguage } from '../../utils/i18n';
import { PROGRESS_TIME_RANGES, ProgressTimeRange } from '../../utils/progressAnalytics';
import { PhysicalProgressTab } from './PhysicalProgressTab';

interface ProgressViewProps {
  onOpenWeighInModal: () => void;
  onOpenSleepModal?: () => void;
  onOpenHealthSync?: () => void;
}

export function ProgressView({
  onOpenWeighInModal,
  onOpenSleepModal,
  onOpenHealthSync,
}: ProgressViewProps) {
  const { state } = useFitness();
  const { weights, loggedFoods, profile } = state;
  const [globalRange, setGlobalRange] = useState<ProgressTimeRange>('3M');

  const profileBaselineTdee = useMemo(() => {
    const bw = resolveCurrentBodyWeightKg(weights, profile.weightKg) || 75;
    return calculateRecommendedNutrition({
      weightKg: bw,
      heightCm: profile.heightCm || 175,
      age: profile.age,
      sex: profile.sex,
      activityLevel: profile.activityLevel,
      goal: profile.goal,
      targetRateKgPerWeek: profile.targetRateKgPerWeek,
    }).maintenanceCalories;
  }, [weights, profile]);

  const tdeeData = useMemo(
    () => calculateAdaptiveTDEE(weights, loggedFoods, 21, profileBaselineTdee),
    [weights, loggedFoods, profileBaselineTdee]
  );

  const lang = profile.language || resolveInitialLanguage();
  const t = getTranslations(lang);

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Header + Global Synchronized Time-Range Filter */}
      <div className="px-1 pt-1 pb-0.5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="stoic-title text-2xl font-bold tracking-tight text-[var(--color-text)]">
          {t.progress.title}
        </h1>

        <div
          role="group"
          aria-label="Global progress time range"
          className="flex bg-[var(--color-surface)] rounded-2xl p-1 border border-[var(--color-border)] shadow-xs"
        >
          {PROGRESS_TIME_RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setGlobalRange(r)}
              aria-pressed={globalRange === r}
              className={`min-h-[30px] px-2.5 sm:px-3 py-1 rounded-xl text-[11px] font-bold transition-all ${
                globalRange === r
                  ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] shadow-xs'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Flat Sub-Tabs: Weight · Strength · Cardio · Recovery */}
      <PhysicalProgressTab
        tdeeData={tdeeData}
        globalRange={globalRange}
        onOpenWeighInModal={onOpenWeighInModal}
        onOpenSleepModal={onOpenSleepModal}
        onOpenHealthSync={onOpenHealthSync}
      />
    </div>
  );
}
