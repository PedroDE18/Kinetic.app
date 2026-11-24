import React, { useState, useEffect, useCallback } from 'react';
import { Sparkles } from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { FoodItem } from '../../types';
import { estimateMealWithAi } from '../../services/aiFoodEstimation';
import { parseNumericInput, numericInputError } from '../../utils/parseNutrition';

interface CustomFoodTabProps {
  initialName?: string;
  autoEstimateOnMount?: boolean;
  onCreated: (food: FoodItem) => void;
}

export function CustomFoodTab({
  initialName = '',
  autoEstimateOnMount = false,
  onCreated,
}: CustomFoodTabProps) {
  const { state, addFoodToLibrary } = useFitness();
  const [customName, setCustomName] = useState(initialName);
  const [customServingSize, setCustomServingSize] = useState('100');
  const [customServingUnit, setCustomServingUnit] = useState('g');
  const [customCalories, setCustomCalories] = useState('');
  const [customProtein, setCustomProtein] = useState('');
  const [customCarbs, setCustomCarbs] = useState('');
  const [customFat, setCustomFat] = useState('');
  const [customFoodError, setCustomFoodError] = useState<string | null>(null);
  const [isEstimatingCustom, setIsEstimatingCustom] = useState(false);
  const [customEstimateMsg, setCustomEstimateMsg] = useState<string | null>(null);

  const handleAutoEstimateCustomMacros = useCallback(
    async (overrideName?: string) => {
      const targetName = (overrideName || customName).trim();
      if (!targetName) return;
      setIsEstimatingCustom(true);
      setCustomEstimateMsg('Researching nutrition values...');
      try {
        const res = await estimateMealWithAi(targetName, state.profile.geminiApiKey);
        if (res.items && res.items.length > 0) {
          const item = res.items[0];
          setCustomCalories(String(item.calories));
          setCustomProtein(String(item.protein));
          setCustomCarbs(String(item.carbs));
          setCustomFat(String(item.fat));
          setCustomServingSize(String(item.servingSize || 100));
          setCustomServingUnit(item.servingUnit || 'g');
          setCustomEstimateMsg(
            `Auto-estimated from database (${res.source === 'model' ? 'Gemini AI' : 'Verified Atlas & TACO'})`
          );
        } else {
          setCustomEstimateMsg('No match found. Please input macros manually.');
        }
      } catch {
        setCustomEstimateMsg('Estimate failed. Please input macros manually.');
      } finally {
        setIsEstimatingCustom(false);
        setTimeout(() => setCustomEstimateMsg(null), 4000);
      }
    },
    [customName, state.profile.geminiApiKey]
  );

  useEffect(() => {
    if (autoEstimateOnMount && initialName.trim()) {
      handleAutoEstimateCustomMacros(initialName);
    }
    // Run only when seeded on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateCustomFood = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;

    const servingRaw = customServingSize.trim() || '100';
    const caloriesRaw = customCalories.trim() || '0';
    const proteinRaw = customProtein.trim() || '0';
    const carbsRaw = customCarbs.trim() || '0';
    const fatRaw = customFat.trim() || '0';

    const servingRes = parseNumericInput(servingRaw, { min: 0.1, max: 5000 });
    const caloriesRes = parseNumericInput(caloriesRaw, { min: 0, max: 5000 });
    const proteinRes = parseNumericInput(proteinRaw, { min: 0, max: 1000 });
    const carbsRes = parseNumericInput(carbsRaw, { min: 0, max: 1000 });
    const fatRes = parseNumericInput(fatRaw, { min: 0, max: 1000 });

    const firstErr =
      (servingRes.error && `Serving size: ${numericInputError(servingRaw, { min: 0.1, max: 5000 })}`) ||
      (caloriesRes.error && `Calories: ${numericInputError(caloriesRaw, { min: 0, max: 5000 })}`) ||
      (proteinRes.error && `Protein: ${numericInputError(proteinRaw, { min: 0, max: 1000 })}`) ||
      (carbsRes.error && `Carbs: ${numericInputError(carbsRaw, { min: 0, max: 1000 })}`) ||
      (fatRes.error && `Fat: ${numericInputError(fatRaw, { min: 0, max: 1000 })}`);

    if (firstErr) {
      setCustomFoodError(firstErr);
      return;
    }
    setCustomFoodError(null);

    const food: FoodItem = {
      id: `custom-${Date.now()}`,
      name: customName.trim(),
      servingSize: servingRes.value!,
      servingUnit: customServingUnit.trim() || 'g',
      calories: Math.round(caloriesRes.value!),
      protein: proteinRes.value!,
      carbs: carbsRes.value!,
      fat: fatRes.value!,
      source: 'User Custom Food Entry',
      isFavorite: true,
    };
    addFoodToLibrary(food);

    const suggestionItem = {
      id: `fric-food-${Date.now()}`,
      timestamp: new Date().toISOString(),
      category: 'nutrition_diary' as const,
      severity: 'enhancement' as const,
      title: `Food Atlas Suggestion: ${food.name}`,
      description: `User suggested food: ${food.name} (${food.servingSize}${food.servingUnit}, ${food.calories} kcal, P:${food.protein}g C:${food.carbs}g F:${food.fat}g).`,
      reporter: 'human_user' as const,
      status: 'open' as const,
    };

    try {
      const existing = JSON.parse(localStorage.getItem('eunoia_friction_v1') || '[]');
      existing.unshift(suggestionItem);
      localStorage.setItem('eunoia_friction_v1', JSON.stringify(existing));
      fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(suggestionItem),
      }).catch(() => {});
    } catch {
      // Ignore quota
    }

    onCreated(food);
  };

  return (
    <form onSubmit={handleCreateCustomFood} className="space-y-3">
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs font-semibold text-[var(--color-text-muted)]">Food Name *</label>
          <button
            type="button"
            disabled={!customName.trim() || isEstimatingCustom}
            onClick={() => handleAutoEstimateCustomMacros()}
            className="text-[11px] px-2.5 py-1 rounded-lg bg-[var(--color-surface-raised)] border border-[var(--color-border)] text-[var(--color-accent)] font-semibold flex items-center gap-1 active:scale-95 transition-all disabled:opacity-40"
            title="Automatically estimate calories and macros from nutrition database"
          >
            <Sparkles className="w-3 h-3" />
            <span>{isEstimatingCustom ? 'Estimating...' : 'Auto-Estimate Macros'}</span>
          </button>
        </div>
        <input
          type="text"
          required
          placeholder="e.g. Protein Bar, Homemade Stew, Pão de Queijo"
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
          className="min-h-[44px] w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-xs text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
        />
        {customEstimateMsg && (
          <p className="text-[11px] text-[var(--color-accent)] font-medium mt-1 animate-in fade-in">
            {customEstimateMsg}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-xs text-[var(--color-text-muted)] block mb-1">Serving Size</label>
          <input
            type="text"
            inputMode="decimal"
            value={customServingSize}
            onChange={(e) => setCustomServingSize(e.target.value)}
            className="min-h-[40px] w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-xs text-[var(--color-text)] focus:outline-none"
          />
        </div>
        <div>
          <label className="text-xs text-[var(--color-text-muted)] block mb-1">Unit</label>
          <input
            type="text"
            value={customServingUnit}
            onChange={(e) => setCustomServingUnit(e.target.value)}
            className="min-h-[40px] w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-xs text-[var(--color-text)] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2 pt-1 text-center">
        <div>
          <label className="text-[10px] text-[var(--color-text-muted)] block">Calories</label>
          <input
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={customCalories}
            onChange={(e) => setCustomCalories(e.target.value)}
            className="min-h-[40px] w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl py-2 text-center text-xs font-bold text-[var(--color-text)] focus:outline-none"
          />
        </div>
        <div>
          <label className="text-[10px] text-[var(--color-text-muted)] block">Protein (g)</label>
          <input
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={customProtein}
            onChange={(e) => setCustomProtein(e.target.value)}
            className="min-h-[40px] w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl py-2 text-center text-xs font-bold text-[var(--color-text)] focus:outline-none"
          />
        </div>
        <div>
          <label className="text-[10px] text-[var(--color-text-muted)] block">Carbs (g)</label>
          <input
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={customCarbs}
            onChange={(e) => setCustomCarbs(e.target.value)}
            className="min-h-[40px] w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl py-2 text-center text-xs font-bold text-[var(--color-text)] focus:outline-none"
          />
        </div>
        <div>
          <label className="text-[10px] text-[var(--color-text-muted)] block">Fat (g)</label>
          <input
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={customFat}
            onChange={(e) => setCustomFat(e.target.value)}
            className="min-h-[40px] w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl py-2 text-center text-xs font-bold text-[var(--color-text)] focus:outline-none"
          />
        </div>
      </div>

      {customFoodError && (
        <p className="text-[11px] font-medium text-[var(--color-danger)]">{customFoodError}</p>
      )}

      <button
        type="submit"
        className="min-h-[48px] w-full py-3 bg-[var(--color-accent)] text-[var(--color-on-accent)] font-bold rounded-xl text-xs shadow-sm"
      >
        Save Food & Select
      </button>
    </form>
  );
}
