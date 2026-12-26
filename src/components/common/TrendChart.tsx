import { useState } from 'react';

export interface ChartDataPoint {
  xLabel: string;
  primaryValue: number;
  secondaryValue?: number; // e.g. raw scale weigh-in when primary is smoothed trend
  isProjected?: boolean;
  unit?: string;
  notes?: string;
}

export interface TrendChartProps {
  title: string;
  data: ChartDataPoint[];
  primaryLabel?: string;
  secondaryLabel?: string;
  emptyMessage?: string;
  height?: number;
  expanded?: boolean;
  showAreaGradient?: boolean;
  compact?: boolean;
}

/**
 * Greedy pixel-spacing selector that prevents x-axis labels from overlapping
 * regardless of data point count (always keeps endpoints and >= minGapPx spacing).
 */
export function selectVisibleLabelIndices(
  points: { x: number }[],
  minGapPx = 58
): Set<number> {
  const visible = new Set<number>();
  if (points.length === 0) return visible;
  if (points.length === 1) {
    visible.add(0);
    return visible;
  }
  visible.add(0);
  let lastX = points[0].x;
  const endX = points[points.length - 1].x;
  for (let i = 1; i < points.length - 1; i++) {
    if (points[i].x - lastX >= minGapPx && endX - points[i].x >= minGapPx) {
      visible.add(i);
      lastX = points[i].x;
    }
  }
  visible.add(points.length - 1);
  return visible;
}

export function TrendChart({
  title,
  data,
  primaryLabel = 'Primary',
  secondaryLabel = 'Raw',
  emptyMessage = 'Not enough data to graph yet',
  height = 160,
  expanded = false,
  showAreaGradient = true,
  compact = false,
}: TrendChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (!data || data.length < 2) {
    return (
      <div
        className="h-full flex items-center justify-center text-[var(--color-text-subtle)] text-xs p-4 text-center"
        style={{ minHeight: height }}
      >
        {emptyMessage}
      </div>
    );
  }

  const primaryVals = data.map((d) => d.primaryValue);
  const secondaryVals = data
    .map((d) => d.secondaryValue)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const allVals = [...primaryVals, ...secondaryVals];

  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const padding = (rawMax - rawMin) * 0.1 || (rawMax ? rawMax * 0.05 : 1);
  const min = rawMin - padding;
  const max = rawMax + padding;
  const range = max - min || 1;

  const width = expanded ? 820 : 480;
  const chartHeight = expanded ? Math.max(height, 300) : height;
  const padLeft = compact ? 6 : 16;
  const padRight = compact ? 6 : 16;
  const padTop = compact ? 6 : 18;
  const padBottom = compact ? 6 : 26;

  const usableWidth = width - padLeft - padRight;
  const usableHeight = chartHeight - padTop - padBottom;

  const points = data.map((d, idx) => {
    const x = padLeft + (idx / (data.length - 1)) * usableWidth;
    const yPrimary = chartHeight - padBottom - ((d.primaryValue - min) / range) * usableHeight;
    const ySecondary =
      d.secondaryValue !== undefined
        ? chartHeight - padBottom - ((d.secondaryValue - min) / range) * usableHeight
        : undefined;

    return {
      x,
      yPrimary,
      ySecondary,
      data: d,
    };
  });

  const polylineCoords = points.map((p) => `${p.x},${p.yPrimary}`).join(' ');
  const solidPoints = points.filter((p) => !p.data.isProjected);
  const projectedPoints = points.filter((p) => p.data.isProjected);
  const hasProjectedTail = projectedPoints.length > 0 && solidPoints.length > 0;
  const solidPolylineCoords = hasProjectedTail
    ? solidPoints.map((p) => `${p.x},${p.yPrimary}`).join(' ')
    : polylineCoords;
  const projectedPolylineCoords = hasProjectedTail
    ? [solidPoints[solidPoints.length - 1], ...projectedPoints].map((p) => `${p.x},${p.yPrimary}`).join(' ')
    : '';
  const areaCoords = `${points[0].x},${chartHeight - padBottom} ${polylineCoords} ${
    points[points.length - 1].x
  },${chartHeight - padBottom}`;

  const activePoint = !compact && activeIndex !== null && points[activeIndex] ? points[activeIndex] : null;
  const activeLeftPct = activePoint ? (activePoint.x / width) * 100 : 50;
  const tooltipStyle =
    activeLeftPct < 22
      ? { left: '0%' }
      : activeLeftPct > 78
        ? { right: '0%' }
        : { left: `${activeLeftPct}%` };
  const tooltipTransformClass =
    activeLeftPct < 22 || activeLeftPct > 78 ? '-translate-y-full' : '-translate-x-1/2 -translate-y-full';

  const visibleLabelIndices = compact ? new Set<number>() : selectVisibleLabelIndices(points, 58);

  return (
    <div
      className="relative w-full overflow-visible select-none"
      onMouseLeave={compact ? undefined : () => setActiveIndex(null)}
    >
      {/* Active Point Floating Tooltip */}
      {activePoint && (
        <div
          className={`absolute -top-1 bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-xl px-2.5 py-1 text-[11px] shadow-lg pointer-events-none transform ${tooltipTransformClass} z-20 text-[var(--color-text)] flex items-center gap-2 whitespace-nowrap animate-fade-in`}
          style={tooltipStyle}
        >
          <span className="font-semibold text-[var(--color-text-muted)]">
            {activePoint.data.xLabel}:
          </span>
          <span className="font-bold text-[var(--color-accent)]">
            {activePoint.data.primaryValue} {activePoint.data.unit || ''}
          </span>
          {activePoint.data.isProjected && (
            <span className="text-[10px] text-[var(--color-text-muted)] italic">
              (Expected)
            </span>
          )}
          {activePoint.data.secondaryValue !== undefined && (
            <span className="text-[10px] text-[var(--color-text-subtle)]">
              ({secondaryLabel}: {activePoint.data.secondaryValue})
            </span>
          )}
        </div>
      )}

      {/* SVG Vector Chart */}
      <svg
        viewBox={`0 0 ${width} ${chartHeight}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-auto max-h-[60vh] block overflow-visible touch-none"
        role="img"
        aria-label={`${title} chart showing ${data.length} records. Latest value is ${
          data[data.length - 1].primaryValue
        } ${data[data.length - 1].unit || ''}.`}
      >
        <defs>
          <linearGradient id={`trendGrad-${title.replace(/\s+/g, '')}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: 'var(--color-accent)', stopOpacity: 0.28 }} />
            <stop offset="100%" style={{ stopColor: 'var(--color-accent)', stopOpacity: 0 }} />
          </linearGradient>
        </defs>

        {/* Horizontal reference grid lines */}
        {!compact && (
          <>
            <line
              x1={padLeft}
              y1={padTop + usableHeight * 0.25}
              x2={width - padRight}
              y2={padTop + usableHeight * 0.25}
              style={{ stroke: 'var(--color-border)', strokeDasharray: '3 3' }}
            />
            <line
              x1={padLeft}
              y1={padTop + usableHeight * 0.75}
              x2={width - padRight}
              y2={padTop + usableHeight * 0.75}
              style={{ stroke: 'var(--color-border)', strokeDasharray: '3 3' }}
            />
          </>
        )}

        {/* Gradient Fill under primary line */}
        {showAreaGradient && (
          <polygon
            points={areaCoords}
            fill={`url(#trendGrad-${title.replace(/\s+/g, '')})`}
          />
        )}

        {/* Secondary Scatter Dots (e.g. raw weigh-ins) */}
        {!compact &&
          points.map((p, idx) => {
            if (p.ySecondary === undefined) return null;
            return (
              <circle
                key={`sec-${idx}`}
                cx={p.x}
                cy={p.ySecondary}
                r={activeIndex === idx ? '3.5' : '2'}
                opacity={activeIndex === idx ? '0.9' : '0.4'}
                style={{ fill: 'var(--color-accent)' }}
              />
            );
          })}

        {/* Primary Polyline Trend Line */}
        <polyline
          fill="none"
          strokeWidth={compact ? '2' : '2.5'}
          style={{ stroke: 'var(--color-accent)' }}
          strokeLinecap="round"
          strokeLinejoin="round"
          points={solidPolylineCoords}
        />
        {hasProjectedTail && (
          <polyline
            fill="none"
            strokeWidth={compact ? '2' : '2.5'}
            strokeDasharray="4 4"
            opacity="0.8"
            style={{ stroke: 'var(--color-accent)' }}
            strokeLinecap="round"
            strokeLinejoin="round"
            points={projectedPolylineCoords}
          />
        )}

        {/* Active crosshair vertical guideline */}
        {activePoint && (
          <line
            x1={activePoint.x}
            y1={padTop}
            x2={activePoint.x}
            y2={chartHeight - padBottom}
            style={{ stroke: 'var(--color-accent)', strokeDasharray: '2 2', strokeWidth: 1.5 }}
          />
        )}

        {/* Data points & hit-targets */}
        {!compact &&
          points.map((p, idx) => {
            const isLabelVisible = visibleLabelIndices.has(idx);
            const showVisualDot = data.length <= 12 || activeIndex === idx;

            return (
              <g
                key={`pt-${idx}`}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIndex(idx)}
                onTouchStart={() => setActiveIndex(idx)}
              >
                {/* Invisible large hit target for touch accessibility */}
                <circle cx={p.x} cy={p.yPrimary} r="14" fill="transparent" />

                {/* Visual Dot on Trend Curve */}
                {showVisualDot && (
                  <circle
                    cx={p.x}
                    cy={p.yPrimary}
                    r={activeIndex === idx ? '5' : '3'}
                    strokeWidth="2"
                    style={{
                      fill: 'var(--color-surface)',
                      stroke: 'var(--color-accent)',
                      transition: 'r 0.15s ease',
                    }}
                  />
                )}

                {/* X-axis label (non-overlapping pixel-spaced) */}
                {isLabelVisible && (
                  <text
                    x={p.x}
                    y={chartHeight - 4}
                    textAnchor="middle"
                    style={{ fill: 'var(--color-text-subtle)' }}
                    fontSize="11"
                    fontWeight="600"
                  >
                    {p.data.xLabel}
                  </text>
                )}
              </g>
            );
          })}
      </svg>

      {/* Screen-Reader Accessible Summary Table (hidden visually, available for AT) */}
      <div className="sr-only">
        <table>
          <caption>{title} data history</caption>
          <thead>
            <tr>
              <th scope="col">Date / Label</th>
              <th scope="col">{primaryLabel}</th>
              {secondaryVals.length > 0 && <th scope="col">{secondaryLabel}</th>}
            </tr>
          </thead>
          <tbody>
            {data.map((d, i) => (
              <tr key={i}>
                <td>{d.xLabel}</td>
                <td>
                  {d.primaryValue} {d.unit || ''}
                </td>
                {d.secondaryValue !== undefined && (
                  <td>
                    {d.secondaryValue} {d.unit || ''}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
