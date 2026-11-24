interface MacroSummaryGridProps {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  variant?: 'raised' | 'sunken';
  precision?: number;
}

export function MacroSummaryGrid({
  calories,
  protein,
  carbs,
  fat,
  variant = 'raised',
  precision = 1,
}: MacroSummaryGridProps) {
  const cellBg =
    variant === 'sunken' ? 'bg-[var(--color-surface-sunken)]' : 'bg-[var(--color-surface-raised)]';
  const fmt = (val: number) => (precision === 0 ? Math.round(val) : Number(val.toFixed(precision)));

  return (
    <div className="grid grid-cols-4 gap-2 text-center">
      <div className={`${cellBg} rounded-xl py-2 px-1`}>
        <span className="text-[10px] text-[var(--color-accent)] uppercase font-semibold block">
          Calories
        </span>
        <span className="text-sm font-bold text-[var(--color-text)] tabular-nums">
          {Math.round(calories)}
          <span className="text-[10px] font-normal text-[var(--color-text-muted)] ml-0.5">kcal</span>
        </span>
      </div>
      <div className={`${cellBg} rounded-xl py-2 px-1`}>
        <span className="text-[10px] text-[var(--color-success)] uppercase font-semibold block">
          Protein
        </span>
        <span className="text-sm font-bold text-[var(--color-text)] tabular-nums">
          {fmt(protein)}g
        </span>
      </div>
      <div className={`${cellBg} rounded-xl py-2 px-1`}>
        <span className="text-[10px] text-[var(--color-warning)] uppercase font-semibold block">
          Carbs
        </span>
        <span className="text-sm font-bold text-[var(--color-text)] tabular-nums">
          {fmt(carbs)}g
        </span>
      </div>
      <div className={`${cellBg} rounded-xl py-2 px-1`}>
        <span className="text-[10px] text-[var(--color-danger)] uppercase font-semibold block">
          Fat
        </span>
        <span className="text-sm font-bold text-[var(--color-text)] tabular-nums">
          {fmt(fat)}g
        </span>
      </div>
    </div>
  );
}
