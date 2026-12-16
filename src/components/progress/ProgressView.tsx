import { useMemo } from 'react';
import { useFitness } from '../../context/FitnessContext';
import { calculateAdaptiveTDEE } from '../../utils/engine';
import { getTranslations, resolveInitialLanguage } from '../../utils/i18n';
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

  const tdeeData = useMemo(
    () => calculateAdaptiveTDEE(weights, loggedFoods, 21),
    [weights, loggedFoods]
  );

  const lang = profile.language || resolveInitialLanguage();
  const t = getTranslations(lang);

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Header */}
      <div className="px-1 pt-1 pb-0.5">
        <h1 className="stoic-title text-2xl font-bold tracking-tight text-[var(--color-text)]">
          {t.progress.title}
        </h1>
      </div>

      {/* 4 Flat Sub-Tabs: Weight · Strength · Cardio · Recovery */}
      <PhysicalProgressTab
        tdeeData={tdeeData}
        onOpenWeighInModal={onOpenWeighInModal}
        onOpenSleepModal={onOpenSleepModal}
        onOpenHealthSync={onOpenHealthSync}
      />
    </div>
  );
}
