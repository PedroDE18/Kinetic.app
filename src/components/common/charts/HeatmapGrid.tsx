import { useMemo, useState } from 'react';
import { getLocalDateString } from '../../../utils/engine';

export interface HeatmapDay {
  date: string; // YYYY-MM-DD
  count: number;
  label?: string;
}

interface HeatmapGridProps {
  values: Map<string, number>;
  weeks?: number;
  expanded?: boolean;
  ariaLabel?: string;
  unitLabel?: string;
  onCellClick?: (date: string, count: number) => void;
}

/**
 * Clean calendar consistency heatmap (Mon–Sun rows × N weeks)
 * styled strictly with Eunoia monochromatic surface/accent tokens.
 */
export function HeatmapGrid({
  values,
  weeks = 12,
  expanded = false,
  ariaLabel = 'Consistency heatmap',
  unitLabel = 'entries',
  onCellClick,
}: HeatmapGridProps) {
  const [hovered, setHovered] = useState<HeatmapDay | null>(null);
  const displayWeeks = expanded ? Math.max(weeks, 24) : weeks;

  const { columns, maxCount } = useMemo(() => {
    const today = new Date(`${getLocalDateString()}T12:00:00`);
    const dayOfWeek = (today.getDay() + 6) % 7; // Mon=0 .. Sun=6
    const endSunday = new Date(today);
    endSunday.setDate(today.getDate() + (6 - dayOfWeek));

    const totalDays = displayWeeks * 7;
    const startDate = new Date(endSunday);
    startDate.setDate(endSunday.getDate() - totalDays + 1);

    const cols: HeatmapDay[][] = [];
    let max = 1;

    for (let w = 0; w < displayWeeks; w++) {
      const col: HeatmapDay[] = [];
      for (let d = 0; d < 7; d++) {
        const cur = new Date(startDate);
        cur.setDate(startDate.getDate() + w * 7 + d);
        const y = cur.getFullYear();
        const m = String(cur.getMonth() + 1).padStart(2, '0');
        const day = String(cur.getDate()).padStart(2, '0');
        const iso = `${y}-${m}-${day}`;
        const count = values.get(iso) || 0;
        if (count > max) max = count;
        col.push({ date: iso, count });
      }
      cols.push(col);
    }

    return { columns: cols, maxCount: max };
  }, [values, displayWeeks]);

  const opacityFor = (count: number) => {
    if (count <= 0) return 0;
    const ratio = count / maxCount;
    if (ratio <= 0.33) return 0.32;
    if (ratio <= 0.66) return 0.62;
    return 1;
  };

  const dayLabels = ['M', '', 'W', '', 'F', '', 'S'];

  return (
    <div className="space-y-2 select-none" role="img" aria-label={ariaLabel}>
      <div className="flex gap-1.5 items-start overflow-x-auto pb-1">
        <div className="grid grid-rows-7 gap-1 shrink-0 pr-0.5 text-[11px] leading-none text-[var(--color-text-subtle)]">
          {dayLabels.map((lbl, idx) => (
            <div key={idx} className={`${expanded ? 'h-6' : 'h-3.5 sm:h-4'} flex items-center`}>
              {lbl}
            </div>
          ))}
        </div>

        <div className="flex gap-1 flex-1 min-w-0 justify-between">
          {columns.map((col, wIdx) => (
            <div key={wIdx} className={`grid grid-rows-7 gap-1 flex-1 ${expanded ? 'min-w-[20px]' : 'min-w-[12px]'}`}>
              {col.map((cell) => {
                const op = opacityFor(cell.count);
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onMouseEnter={() => setHovered(cell)}
                    onMouseLeave={() => setHovered(null)}
                    onClick={() => onCellClick?.(cell.date, cell.count)}
                    aria-label={`${cell.date}: ${cell.count} ${unitLabel}`}
                    className={`${expanded ? 'h-6' : 'h-3.5 sm:h-4'} w-full rounded-[4px] border border-[var(--color-border)]/60 transition-transform hover:scale-110 ${
                      onCellClick ? 'cursor-pointer' : 'cursor-default'
                    }`}
                    style={{
                      backgroundColor: op > 0 ? 'var(--color-accent)' : 'var(--color-surface-sunken)',
                      opacity: op > 0 ? op : 1,
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] text-[var(--color-text-subtle)]">
        <span>
          {hovered ? (
            <>
              <strong className="text-[var(--color-text)] tabular-nums">{hovered.date}</strong>:{' '}
              {hovered.count} {unitLabel}
            </>
          ) : (
            `Last ${displayWeeks} weeks`
          )}
        </span>
        <span className="inline-flex items-center gap-1">
          <span>Less</span>
          {[0, 0.32, 0.62, 1].map((op, i) => (
            <span
              key={i}
              className="w-2.5 h-2.5 rounded-[3px] border border-[var(--color-border)]/60"
              style={{
                backgroundColor: op > 0 ? 'var(--color-accent)' : 'var(--color-surface-sunken)',
                opacity: op > 0 ? op : 1,
              }}
            />
          ))}
          <span>More</span>
        </span>
      </div>
    </div>
  );
}
