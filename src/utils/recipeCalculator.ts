import { RecipeIngredient } from '../types';

export interface MacroTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface RecipeCalculationResult {
  total: MacroTotals;
  perServing: MacroTotals;
  servings: number;
}

/**
 * Calculates total and per-serving nutrition for a composite recipe
 */
export function calculateRecipeTotals(
  ingredients: RecipeIngredient[],
  servings: number = 1
): RecipeCalculationResult {
  const safeServings = Math.max(1, Math.round(servings) || 1);

  const total = ingredients.reduce(
    (acc, ing) => ({
      calories: acc.calories + (Number(ing.calories) || 0),
      protein: acc.protein + (Number(ing.protein) || 0),
      carbs: acc.carbs + (Number(ing.carbs) || 0),
      fat: acc.fat + (Number(ing.fat) || 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  const perServing: MacroTotals = {
    calories: Math.round(total.calories / safeServings),
    protein: Number((total.protein / safeServings).toFixed(1)),
    carbs: Number((total.carbs / safeServings).toFixed(1)),
    fat: Number((total.fat / safeServings).toFixed(1)),
  };

  return {
    total: {
      calories: Math.round(total.calories),
      protein: Number(total.protein.toFixed(1)),
      carbs: Number(total.carbs.toFixed(1)),
      fat: Number(total.fat.toFixed(1)),
    },
    perServing,
    servings: safeServings,
  };
}

/**
 * Scales an ingredient from a base FoodItem given a new amount
 */
export function scaleIngredientFromFood(
  food: {
    id: string;
    name: string;
    servingSize: number;
    servingUnit: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  },
  amount: number
): RecipeIngredient {
  const safeAmount = Math.max(0.1, Number(amount) || 1);
  const ratio = food.servingSize > 0 ? safeAmount / food.servingSize : 1;

  return {
    id: `ing-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    foodId: food.id,
    name: food.name,
    amount: safeAmount,
    unit: food.servingUnit || 'g',
    calories: Math.round(food.calories * ratio),
    protein: Number((food.protein * ratio).toFixed(1)),
    carbs: Number((food.carbs * ratio).toFixed(1)),
    fat: Number((food.fat * ratio).toFixed(1)),
  };
}

export interface PortionOption {
  id: string;
  label: string;
  servingSize: number;
  servingUnit: string;
  scaleFromBase: number;
}

/**
 * Generates selectable serving size presets for a FoodItem (default serving, 1g/1ml precision,
 * and standard plate/household portions when measured in g or ml).
 */
export function getPortionOptions(food: {
  servingSize: number;
  servingUnit: string;
}): PortionOption[] {
  const baseSize = food.servingSize > 0 ? food.servingSize : 100;
  const rawUnit = (food.servingUnit || 'g').trim();
  const lowerUnit = rawUnit.toLowerCase();

  const options: PortionOption[] = [
    {
      id: 'default',
      label: `${baseSize} ${rawUnit}`,
      servingSize: baseSize,
      servingUnit: rawUnit,
      scaleFromBase: 1,
    },
  ];

  const isGram = lowerUnit === 'g' || lowerUnit.startsWith('g ') || lowerUnit.startsWith('g(');
  const isMl = lowerUnit === 'ml' || lowerUnit.startsWith('ml ') || lowerUnit.startsWith('ml(');

  if (!isGram && !isMl) return options;

  const baseToken = isGram ? 'g' : 'ml';
  const presets: Array<{ size: number; label: string }> = isGram
    ? baseSize < 80
      ? [
          { size: 1, label: '1 g' },
          { size: 15, label: '15 g (1 tbsp)' },
          { size: 50, label: '50 g' },
          { size: 100, label: '100 g' },
        ]
      : [
          { size: 1, label: '1 g' },
          { size: 100, label: '100 g' },
          { size: 150, label: '150 g (medium portion)' },
          { size: 200, label: '200 g (large portion)' },
          { size: 250, label: '250 g (full plate)' },
        ]
    : [
        { size: 1, label: '1 ml' },
        { size: 15, label: '15 ml (1 tbsp)' },
        { size: 100, label: '100 ml' },
        { size: 150, label: '150 ml (1 small glass)' },
        { size: 200, label: '200 ml (1 glass)' },
        { size: 250, label: '250 ml (1 cup)' },
      ];

  for (const preset of presets) {
    if (Math.abs(preset.size - baseSize) < 0.01) continue;
    options.push({
      id: `${baseToken}-${preset.size}`,
      label: preset.label,
      servingSize: preset.size,
      servingUnit: baseToken,
      scaleFromBase: preset.size / baseSize,
    });
  }

  return options;
}
