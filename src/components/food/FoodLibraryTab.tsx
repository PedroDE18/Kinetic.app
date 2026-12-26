import { useState, useMemo, useEffect } from 'react';
import { Clock, Database, Globe, Heart, Plus, Search } from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { FoodItem, LoggedFood, MealType } from '../../types';
import { triggerHapticFeedback } from '../../utils/audioHaptics';
import { normalizeSearchText } from '../../services/aiFoodEstimation';
import { getPortionOptions } from '../../utils/recipeCalculator';
import { BarcodeFoodItem, searchFoodsOpenFoodFacts } from '../../services/barcodeService';
import { MacroSummaryGrid } from './MacroSummaryGrid';
import { NumericInput } from '../common/NumericInput';

interface FoodLibraryTabProps {
  selectedMeal: MealType;
  logTimestamp: string;
  selectedFood: FoodItem | null;
  onSelectFood: (food: FoodItem | null) => void;
  onRequestCustomFood: (name: string) => void;
  onClose: () => void;
}

export function FoodLibraryTab({
  selectedMeal,
  logTimestamp,
  selectedFood,
  onSelectFood,
  onRequestCustomFood,
  onClose,
}: FoodLibraryTabProps) {
  const { state, addLoggedFood, toggleFoodFavorite, addFoodToLibrary } = useFitness();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [servingMultiplier, setServingMultiplier] = useState<number>(1);
  const [selectedPortionId, setSelectedPortionId] = useState<string>('default');
  const [quickAddedMsg, setQuickAddedMsg] = useState<string | null>(null);
  const [openFoodFactsResults, setOpenFoodFactsResults] = useState<BarcodeFoodItem[]>([]);
  const [isSearchingOff, setIsSearchingOff] = useState(false);
  const [visibleCount, setVisibleCount] = useState(30);

  useEffect(() => {
    setVisibleCount(30);
  }, [searchQuery, selectedCategory]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 3 || selectedFood) {
      setOpenFoodFactsResults([]);
      setIsSearchingOff(false);
      return;
    }

    setIsSearchingOff(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchFoodsOpenFoodFacts(q, 4);
        setOpenFoodFactsResults(results);
      } catch {
        setOpenFoodFactsResults([]);
      } finally {
        setIsSearchingOff(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [searchQuery, selectedFood]);

  const recentFoods = useMemo(() => {
    const seen = new Set<string>();
    const list: FoodItem[] = [];
    for (let i = state.loggedFoods.length - 1; i >= 0 && list.length < 8; i--) {
      const entry = state.loggedFoods[i];
      if (!seen.has(entry.name)) {
        seen.add(entry.name);
        const match = state.foodLibrary.find((f) => f.id === entry.foodId || f.name === entry.name);
        if (match) {
          list.push(match);
        } else {
          list.push({
            id: entry.foodId,
            name: entry.name,
            servingSize: entry.servingCount,
            servingUnit: entry.servingUnit,
            calories: Math.round(entry.calories / (entry.servingCount || 1)),
            protein: Number((entry.protein / (entry.servingCount || 1)).toFixed(1)),
            carbs: Number((entry.carbs / (entry.servingCount || 1)).toFixed(1)),
            fat: Number((entry.fat / (entry.servingCount || 1)).toFixed(1)),
            category: 'Meals',
          });
        }
      }
    }
    return list;
  }, [state.loggedFoods, state.foodLibrary]);

  const handleQuickAddRecent = (food: FoodItem) => {
    triggerHapticFeedback([40]);
    const newEntry: LoggedFood = {
      id: `food-quick-${Date.now()}`,
      foodId: food.id,
      mealType: selectedMeal,
      name: food.name,
      servingCount: 1,
      servingSize: food.servingSize,
      servingUnit: food.servingUnit,
      calories: Math.round(food.calories),
      protein: Number(food.protein.toFixed(1)),
      carbs: Number(food.carbs.toFixed(1)),
      fat: Number(food.fat.toFixed(1)),
      loggedAt: logTimestamp,
    };
    addLoggedFood(newEntry);
    setQuickAddedMsg(`+ Added ${food.name}`);
    setTimeout(() => setQuickAddedMsg(null), 2200);
  };

  const filteredFoods = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    const tokens = q.split(/\s+/).filter(Boolean);

    return state.foodLibrary.filter((item) => {
      let matchesSearch = true;
      if (tokens.length > 0) {
        const itemText = normalizeSearchText(
          `${item.name} ${item.brand || ''} ${(item.aliases || []).join(' ')}`
        );
        matchesSearch = tokens.every((token) => itemText.includes(token));
      }

      const matchesCategory =
        selectedCategory === 'All'
          ? true
          : selectedCategory === 'Favorites'
          ? item.isFavorite
          : selectedCategory.includes('Brasil') || selectedCategory.includes('Brazilian')
          ? item.id.startsWith('f-br-') ||
            item.id.startsWith('f-exp-') ||
            (item.source && item.source.includes('TACO')) ||
            (item.brand && item.brand.includes('Brasil'))
          : item.category === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [state.foodLibrary, searchQuery, selectedCategory]);

  const portionOptions = useMemo(
    () => (selectedFood ? getPortionOptions(selectedFood) : []),
    [selectedFood]
  );
  const activePortion =
    portionOptions.find((p) => p.id === selectedPortionId) ?? portionOptions[0];

  const handleConfirmAddSelectedFood = () => {
    if (!selectedFood) return;
    triggerHapticFeedback([40]);
    if (selectedFood.id.startsWith('off-') && !state.foodLibrary.some((f) => f.id === selectedFood.id)) {
      addFoodToLibrary(selectedFood);
    }
    const count = Math.max(0.1, servingMultiplier);
    const scale = (activePortion?.scaleFromBase ?? 1) * count;
    const newEntry: LoggedFood = {
      id: `food-log-${Date.now()}`,
      foodId: selectedFood.id,
      mealType: selectedMeal,
      name: selectedFood.name,
      servingCount: count,
      servingSize: activePortion?.servingSize ?? selectedFood.servingSize,
      servingUnit: activePortion?.servingUnit ?? selectedFood.servingUnit,
      calories: Math.round(selectedFood.calories * scale),
      protein: Number((selectedFood.protein * scale).toFixed(1)),
      carbs: Number((selectedFood.carbs * scale).toFixed(1)),
      fat: Number((selectedFood.fat * scale).toFixed(1)),
      fiber: selectedFood.fiber ? Number((selectedFood.fiber * scale).toFixed(1)) : undefined,
      loggedAt: logTimestamp,
    };
    addLoggedFood(newEntry);
    onClose();
  };

  if (selectedFood) {
    const previewScale = (activePortion?.scaleFromBase ?? 1) * servingMultiplier;
    const displaySize = Number(((activePortion?.servingSize ?? selectedFood.servingSize) * servingMultiplier).toFixed(1));
    const displayUnit = activePortion?.servingUnit ?? selectedFood.servingUnit;
    return (
      <div className="space-y-4 animate-in fade-in">
        <button
          onClick={() => onSelectFood(null)}
          className="min-h-[36px] text-xs font-semibold text-[var(--color-accent)] flex items-center gap-1"
        >
          ← Back to food list
        </button>

        <div>
          <div className="flex items-center justify-between">
            <h4 className="text-base font-bold text-[var(--color-text)]">{selectedFood.name}</h4>
            <button
              type="button"
              onClick={() => toggleFoodFavorite(selectedFood.id)}
              aria-label={
                selectedFood.isFavorite
                  ? `Remove ${selectedFood.name} from favorites`
                  : `Save ${selectedFood.name} to favorites`
              }
              aria-pressed={!!selectedFood.isFavorite}
              title={selectedFood.isFavorite ? 'Remove from favorites' : 'Save to favorites'}
              className="text-[var(--color-text-muted)] hover:text-[var(--color-accent)] p-1 active:scale-90 transition-all"
            >
              <Heart
                className={`w-5 h-5 ${
                  selectedFood.isFavorite ? 'fill-[var(--color-accent)] text-[var(--color-accent)]' : ''
                }`}
              />
            </button>
          </div>
          <span className="text-xs text-[var(--color-text-muted)]">
            {selectedFood.brand || 'Standard Reference'} • {selectedFood.servingSize}{' '}
            {selectedFood.servingUnit} base serving
          </span>
          {selectedFood.source && (
            <div className="mt-1 flex items-center gap-1 text-[10px] text-[var(--color-text-subtle)]">
              <Database className="w-3 h-3 text-[var(--color-accent)]" />
              <span>Source: {selectedFood.source}</span>
            </div>
          )}
        </div>

        {/* Serving Size Adjuster */}
        <div className="bg-[var(--color-surface-sunken)] p-4 rounded-2xl border border-[var(--color-border)] space-y-3">
          {portionOptions.length > 1 && (
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="serving-size-select"
                className="text-xs font-semibold text-[var(--color-text-muted)] shrink-0"
              >
                Serving Size:
              </label>
              <select
                id="serving-size-select"
                value={activePortion?.id || 'default'}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedPortionId(nextId);
                  if (nextId.endsWith('-1') && servingMultiplier === 1) {
                    setServingMultiplier(selectedFood.servingSize);
                  } else if (!nextId.endsWith('-1') && servingMultiplier > 20) {
                    setServingMultiplier(1);
                  }
                }}
                className="flex-1 max-w-[210px] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
              >
                {portionOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-[var(--color-text-muted)]">
              Number of Servings:
            </label>
            <div className="flex items-center gap-2">
              <NumericInput
                min={0.1}
                max={2000}
                fallback={1}
                aria-label="Number of servings"
                value={servingMultiplier}
                onCommit={(val) => setServingMultiplier(val)}
                className="w-18 bg-[var(--color-surface)] border border-[var(--color-border)] text-center py-1.5 rounded-lg text-sm font-bold text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
              />
              <span className="text-xs text-[var(--color-text-muted)]">
                = {displaySize} {displayUnit}
              </span>
            </div>
          </div>

          <div className="flex gap-2">
            {[0.5, 1.0, 1.5, 2.0].map((step) => (
              <button
                key={step}
                type="button"
                onClick={() => setServingMultiplier(step)}
                className={`min-h-[36px] flex-1 py-1 text-xs font-semibold rounded-lg border transition-all ${
                  servingMultiplier === step
                    ? 'bg-[var(--color-accent)] border-[var(--color-accent)] text-[var(--color-on-accent)]'
                    : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)]'
                }`}
              >
                {step}×
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-[var(--color-border)]">
            <MacroSummaryGrid
              calories={selectedFood.calories * previewScale}
              protein={selectedFood.protein * previewScale}
              carbs={selectedFood.carbs * previewScale}
              fat={selectedFood.fat * previewScale}
            />
          </div>
        </div>

        <button
          onClick={handleConfirmAddSelectedFood}
          className="min-h-[48px] w-full py-3 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] font-bold rounded-xl text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-all shadow-sm"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>Add to {selectedMeal}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3.5 top-3" />
        <input
          type="text"
          placeholder="Search foods, brands..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="min-h-[44px] w-full pl-9 pr-3 py-2 bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl text-xs text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
        />
      </div>

      {/* 1-Tap Quick Add Recent Foods */}
      {recentFoods.length > 0 && !searchQuery && (
        <div className="space-y-1.5 pt-0.5">
          <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)] font-medium">
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3 text-[var(--color-accent)]" />
              <span>Recent (1-Tap)</span>
            </span>
            {quickAddedMsg && (
              <span className="text-[10px] text-[var(--color-success)] font-semibold animate-in fade-in">
                {quickAddedMsg}
              </span>
            )}
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
            {recentFoods.map((rf) => (
              <button
                key={rf.id}
                type="button"
                onClick={() => handleQuickAddRecent(rf)}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] hover:border-[var(--color-accent)]/50 active:scale-95 transition-all flex items-center gap-1.5 shrink-0 text-left"
                title={`Quick add 1 serving of ${rf.name}`}
              >
                <Plus className="w-3 h-3 text-[var(--color-accent)] shrink-0" />
                <span className="font-medium text-[var(--color-text)] truncate max-w-[110px]">{rf.name}</span>
                <span className="text-[10px] text-[var(--color-text-muted)] tabular-nums shrink-0">
                  {rf.calories} kcal
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Category Pills */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
        {['All', 'Favorites', 'Brasil (TACO)', 'Protein', 'Carbohydrates', 'Fats', 'Produce', 'Dairy'].map(
          (cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[34px] px-3 py-1 rounded-full whitespace-nowrap font-medium transition-all ${
                selectedCategory === cat
                  ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)] font-bold'
                  : 'bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              {cat}
            </button>
          )
        )}
      </div>

      {/* Database Info Notice */}
      <div className="p-2.5 bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
        <div className="flex items-center gap-1.5">
          <Database className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0" />
          <span>Standard Reference Database</span>
        </div>
        <span className="text-[10px] text-[var(--color-text-subtle)]">USDA FoodData Central</span>
      </div>

      {/* Food Results List */}
      {filteredFoods.length === 0 ? (
        <div className="py-8 text-center text-xs text-[var(--color-text-subtle)] border border-dashed border-[var(--color-border)] rounded-2xl px-4">
          {selectedCategory === 'Favorites' && !searchQuery ? (
            <>
              No favorites yet. Tap the heart on any food to keep it one tap away —
              or describe a meal below and it will be saved for you.
            </>
          ) : (
            <div className="space-y-3 py-2">
              <p>No foods found matching "{searchQuery}" in local atlas.</p>
              {isSearchingOff && (
                <div className="py-2.5 px-3 bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl flex items-center justify-center gap-2 text-xs text-[var(--color-text-muted)] animate-pulse">
                  <Globe className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                  <span>Searching Global Open Food Database...</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => onRequestCustomFood(searchQuery)}
                className="px-4 py-2 rounded-xl bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-bold inline-flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Auto-Estimate & Add "{searchQuery}" to Atlas</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="divide-y divide-[var(--color-border)]">
          {filteredFoods.slice(0, visibleCount).map((item) => (
            <div
              key={item.id}
              className="flex items-stretch py-2.5 px-2 -mx-0.5 rounded-xl hover:bg-[var(--color-surface-raised)]/40 transition-colors group"
            >
              <button
                onClick={() => {
                  onSelectFood(item);
                  setServingMultiplier(1);
                  setSelectedPortionId('default');
                }}
                className="flex-1 min-w-0 min-h-[48px] flex items-center justify-between gap-2 text-left"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-[var(--color-text)] group-hover:text-[var(--color-accent)] truncate">
                      {item.name}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 tabular-nums">
                    {item.servingSize} {item.servingUnit} • {item.calories} kcal • P:{' '}
                    {item.protein}g C: {item.carbs}g F: {item.fat}g
                  </div>
                </div>
                <div className="w-7 h-7 rounded-lg bg-[var(--color-surface-raised)] text-[var(--color-accent)] flex items-center justify-center shrink-0 group-hover:bg-[var(--color-accent)] group-hover:text-[var(--color-on-accent)] transition-colors">
                  <Plus className="w-4 h-4" />
                </div>
              </button>
              <button
                type="button"
                onClick={() => toggleFoodFavorite(item.id)}
                aria-label={item.isFavorite ? `Remove ${item.name} from favorites` : `Save ${item.name} to favorites`}
                aria-pressed={!!item.isFavorite}
                className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--color-accent-soft)] active:scale-90 transition-all"
              >
                <Heart
                  className={`w-4 h-4 transition-colors ${
                    item.isFavorite
                      ? 'fill-[var(--color-accent)] text-[var(--color-accent)]'
                      : 'text-[var(--color-text-subtle)]'
                  }`}
                />
              </button>
            </div>
          ))}
          {filteredFoods.length > visibleCount && (
            <div className="pt-3 pb-1 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + 40)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text)] hover:border-[var(--color-accent)] transition-colors"
              >
                Show more ({filteredFoods.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Global OpenFoodFacts Live Database Results */}
      {openFoodFactsResults.length > 0 && (
        <div className="pt-3 mt-3 border-t border-[var(--color-border)] space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)] font-semibold px-1">
            <span className="flex items-center gap-1.5 text-[var(--color-accent)]">
              <Globe className="w-3.5 h-3.5" />
              Global Open Database Results
            </span>
            <span className="text-[10px] text-[var(--color-text-subtle)]">OpenFoodFacts (Free)</span>
          </div>
          <div className="divide-y divide-[var(--color-border)]">
            {openFoodFactsResults.map((offItem, idx) => {
              const asFoodItem: FoodItem = {
                id: `off-${offItem.barcode || idx}`,
                name: offItem.name,
                brand: offItem.brand,
                category: 'Carbohydrates',
                servingSize: offItem.servingSize || 100,
                servingUnit: offItem.servingUnit || 'g',
                calories: offItem.calories,
                protein: offItem.protein,
                carbs: offItem.carbs,
                fat: offItem.fat,
                fiber: offItem.fiber,
                source: 'OpenFoodFacts Global Database',
              };
              return (
                <div
                  key={asFoodItem.id}
                  className="flex items-stretch py-2.5 px-2 -mx-0.5 rounded-xl hover:bg-[var(--color-surface-raised)]/40 transition-colors group"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectFood(asFoodItem);
                      setServingMultiplier(1);
                      setSelectedPortionId('default');
                    }}
                    className="flex-1 min-w-0 min-h-[48px] flex items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-[var(--color-text)] group-hover:text-[var(--color-accent)] truncate">
                          {asFoodItem.name}
                        </span>
                        {asFoodItem.brand && (
                          <span className="text-[10px] text-[var(--color-text-subtle)] truncate">
                            • {asFoodItem.brand}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 tabular-nums">
                        {asFoodItem.servingSize} {asFoodItem.servingUnit} • {asFoodItem.calories} kcal • P:{' '}
                        {asFoodItem.protein}g C: {asFoodItem.carbs}g F: {asFoodItem.fat}g
                      </div>
                    </div>
                    <div className="w-7 h-7 rounded-lg bg-[var(--color-surface-raised)] text-[var(--color-accent)] flex items-center justify-center shrink-0 group-hover:bg-[var(--color-accent)] group-hover:text-[var(--color-on-accent)] transition-colors">
                      <Plus className="w-4 h-4" />
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Suggest / Add Custom Food Prompt */}
      <div className="pt-3 pb-1 text-center border-t border-[var(--color-border)] mt-2">
        <button
          type="button"
          onClick={() => onRequestCustomFood(searchQuery || '')}
          className="text-xs font-semibold text-[var(--color-accent)] hover:underline inline-flex items-center gap-1"
        >
          <Plus className="w-3 h-3" />
          <span>Can't find a food? Suggest or add a custom food to Atlas</span>
        </button>
      </div>
    </div>
  );
}
