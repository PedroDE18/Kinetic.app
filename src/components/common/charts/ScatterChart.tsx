import { useMemo, useState } from 'react';

export interface ScatterPoint {
  x: number;
  y: number;
  label?: string;
  date?: string;
  color?: string;
}

interface ScatterChartProps {
  data: ScatterPoint[];
  height?: number;
  expanded?: boolean;
  xLabel: string;
  yLabel: string;
  xFormatter?: (v: number) => string;
  yFormatter?: (v: number) => string;
  showTrendline?: boolean;
  ariaLabel?: string;
  emptyMessage?: string;
}

function computeLinearFit(points: ScatterPoint[]) {
  if (points.length < 3) return null;
  const n = points.length;
  const sumX = points.reduce((s, p) => s + p.x, 0);
  const sumY = points.reduce((s, p) => s + p.y, 0);
  const sumXY = points.reduce((s, p) => s + p.x * p.y, 0);
  const sumXX = points.reduce((s, p) => s + p.x * p.x, 0);
  const denom = n * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-9) return null;
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

/**
 * Clean scientific scatter plot with hairline axes, optional OLS trendline,
 * and interactive tooltips.
 */
export function ScatterChart({
  data,
  height = 195,
  expanded = false,
  xLabel,
  yLabel,
  xFormatter = (v) => v.toFixed(1),
  yFormatter = (v) => v.toFixed(1),
  showTrendline = true,
  ariaLabel = 'Scatter plot',
  emptyMessage = 'Need at least 2 paired observations to plot.',
}: ScatterChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const bounds = useMemo(() => {
    if (data.length === 0) return { minX: 0, maxX: 1, minY: 0, maxY: 1 };
    const xs = data.map((d) => d.x);
    const ys = data.map((d) => d.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const padX = (maxX - minX || 1) * 0.1;
    const padY = (maxY - minY || 1) * 0.14;
    return {
      minX: minX - padX,
      maxX: maxX + padX,
      minY: minY - padY,
      maxY: maxY + padY,
    };
  }, [data]);

  const trend = useMemo(() => (showTrendline ? computeLinearFit(data) : null), [data, showTrendline]);

  if (data.length < 2) {
    return (
      <div
        className="flex items-center justify-center rounded-2xl bg-[var(--color-surface-sunken)] border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-subtle)] px-4 text-center"
        style={{ height }}
      >
        {emptyMessage}
      </div>
    );
  }

  const width = expanded ? 820 : 520;
  const chartHeight = expanded ? Math.max(height, 300) : height;
  const padLeft = 48;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 38;
  const innerW = width - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;
  const xOf = (x: number) => padLeft + ((x - bounds.minX) / (bounds.maxX - bounds.minX || 1)) * innerW;
  const yOf = (y: number) => padTop + innerH - ((y - bounds.minY) / (bounds.maxY - bounds.minY || 1)) * innerH;

  const yTicks = [bounds.minY, (bounds.minY + bounds.maxY) / 2, bounds.maxY];
  const xTicks = [bounds.minX, (bounds.minX + bounds.maxX) / 2, bounds.maxX];
  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="relative overflow-visible select-none">
      <svg
        role="img"
        aria-label={ariaLabel}
        viewBox={`0 0 ${width} ${chartHeight}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-auto max-h-[60vh] block overflow-visible"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {/* Hairline grid */}
        {yTicks.map((t, i) => (
          <g key={`y-${i}`}>
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={yOf(t)}
              y2={yOf(t)}
              stroke="var(--color-border)"
              strokeWidth="1"
              strokeDasharray="2 3"
              opacity={0.6}
            />
            <text
              x={padLeft - 6}
              y={yOf(t) + 4}
              textAnchor="end"
              fontSize="11"
              fill="var(--color-text-subtle)"
              className="tabular-nums"
            >
              {yFormatter(t)}
            </text>
          </g>
        ))}

        {xTicks.map((t, i) => (
          <text
            key={`x-${i}`}
            x={xOf(t)}
            y={chartHeight - 18}
            textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}
            fontSize="11"
            fill="var(--color-text-subtle)"
            className="tabular-nums"
          >
            {xFormatter(t)}
          </text>
        ))}

        {/* Axis labels */}
        <text
          x={padLeft + innerW / 2}
          y={chartHeight - 2}
          textAnchor="middle"
          fontSize="11"
          fill="var(--color-text-muted)"
          fontWeight="600"
        >
          {xLabel}
        </text>
        <text
          x={12}
          y={padTop + innerH / 2}
          textAnchor="middle"
          fontSize="11"
          fill="var(--color-text-muted)"
          fontWeight="600"
          transform={`rotate(-90 12 ${padTop + innerH / 2})`}
        >
          {yLabel}
        </text>

        {/* OLS trendline */}
        {trend && (
          <line
            x1={xOf(bounds.minX)}
            y1={Math.max(padTop, Math.min(padTop + innerH, yOf(trend.slope * bounds.minX + trend.intercept)))}
            x2={xOf(bounds.maxX)}
            y2={Math.max(padTop, Math.min(padTop + innerH, yOf(trend.slope * bounds.maxX + trend.intercept)))}
            stroke="var(--color-text-muted)"
            strokeWidth="1.5"
            strokeDasharray="5 4"
            opacity={0.75}
          />
        )}

        {/* Dots */}
        {data.map((pt, idx) => {
          const isHovered = hoveredIdx === idx;
          return (
            <circle
              key={`${pt.date || pt.label || idx}-${idx}`}
              cx={xOf(pt.x)}
              cy={yOf(pt.y)}
              r={isHovered ? 6 : 4.2}
              fill={pt.color || 'var(--color-accent)'}
              stroke="var(--color-surface)"
              strokeWidth="1.5"
              opacity={hoveredIdx === null || isHovered ? 0.9 : 0.35}
              className="cursor-pointer transition-all"
              onMouseEnter={() => setHoveredIdx(idx)}
            />
          );
        })}
      </svg>

      {hovered && (
        <div className="pointer-events-none absolute top-1 right-2 z-20 px-2.5 py-1.5 rounded-xl bg-[var(--color-surface-raised)] border border-[var(--color-border)] shadow-lg text-[11px] leading-tight">
          {(hovered.label || hovered.date) && (
            <div className="font-bold text-[var(--color-text)]">{hovered.label || hovered.date}</div>
          )}
          <div className="tabular-nums text-[var(--color-text-muted)]">
            {xLabel}: <strong className="text-[var(--color-text)]">{xFormatter(hovered.x)}</strong>
          </div>
          <div className="tabular-nums text-[var(--color-text-muted)]">
            {yLabel}: <strong className="text-[var(--color-text)]">{yFormatter(hovered.y)}</strong>
          </div>
        </div>
      )}
    </div>
  );
}
