import { useState } from 'react';
import { WeightTrendProjection, UnitSystem } from '../../types';
import { convertKgToLb, formatDisplayDate } from '../../utils/engine';

interface WeightProjectionConeChartProps {
  projection: WeightTrendProjection;
  showPrimary?: boolean;
  secondaryProjection?: WeightTrendProjection;
  secondaryLabel?: string;
  inferredProjection?: WeightTrendProjection;
  inferredLabel?: string;
  unitSystem?: UnitSystem;
  height?: number;
}

export function WeightProjectionConeChart({
  projection,
  showPrimary = true,
  secondaryProjection,
  secondaryLabel = 'Mean Logged Intake',
  inferredProjection,
  inferredLabel = 'Inferred Intake',
  unitSystem = 'metric',
  height = 200,
}: WeightProjectionConeChartProps) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const isImperial = unitSystem === 'imperial';
  const unit = isImperial ? 'lbs' : 'kg';
  const displayVal = (kg: number) =>
    Number((isImperial ? convertKgToLb(kg) : kg).toFixed(1));

  // Build full series: starting point (Today / Week 0) + 12 weeks
  const todayPoint = {
    date: 'Today',
    daysFromNow: 0,
    weeksFromNow: 0,
    medianKg: projection.currentTrendWeightKg,
    conservativeKg: projection.currentTrendWeightKg,
    aggressiveKg: projection.currentTrendWeightKg,
  };

  const points = [todayPoint, ...projection.projectionPoints];
  const secondaryPoints = secondaryProjection
    ? [
        {
          ...todayPoint,
          medianKg: secondaryProjection.currentTrendWeightKg,
        },
        ...secondaryProjection.projectionPoints,
      ]
    : null;

  const inferredPoints = inferredProjection
    ? [
        {
          ...todayPoint,
          medianKg: inferredProjection.currentTrendWeightKg,
        },
        ...inferredProjection.projectionPoints,
      ]
    : null;

  // Calculate Y min and max across all visible trajectories and optional target
  const allValues: number[] = [];
  if (showPrimary || (!secondaryPoints && !inferredPoints)) {
    points.forEach((p) => {
      allValues.push(
        displayVal(p.medianKg),
        displayVal(p.conservativeKg),
        displayVal(p.aggressiveKg)
      );
    });
  }

  if (secondaryPoints) {
    secondaryPoints.forEach((p) => {
      allValues.push(displayVal(p.medianKg));
    });
  }

  if (inferredPoints) {
    inferredPoints.forEach((p) => {
      allValues.push(displayVal(p.medianKg));
    });
  }

  if (projection.targetWeightKg !== undefined) {
    allValues.push(displayVal(projection.targetWeightKg));
  }

  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const padding = (rawMax - rawMin) * 0.12 || 2;
  const min = Math.max(0, rawMin - padding);
  const max = rawMax + padding;
  const range = max - min || 1;

  // ViewBox dimensions
  const width = 360;
  const padLeft = 18;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 26;

  const usableWidth = width - padLeft - padRight;
  const usableHeight = height - padTop - padBottom;

  const toY = (val: number) =>
    height - padBottom - ((val - min) / range) * usableHeight;

  const coordinates = points.map((p, idx) => {
    const x = padLeft + (idx / (points.length - 1)) * usableWidth;
    const yMedian = toY(displayVal(p.medianKg));
    const yConservative = toY(displayVal(p.conservativeKg));
    const yAggressive = toY(displayVal(p.aggressiveKg));
    return { x, yMedian, yConservative, yAggressive, point: p };
  });

  const secondaryCoordinates = secondaryPoints
    ? secondaryPoints.map((p, idx) => {
        const x = padLeft + (idx / Math.max(1, secondaryPoints.length - 1)) * usableWidth;
        const yMedian = toY(displayVal(p.medianKg));
        return { x, yMedian, point: p };
      })
    : null;

  const inferredCoordinates = inferredPoints
    ? inferredPoints.map((p, idx) => {
        const x = padLeft + (idx / Math.max(1, inferredPoints.length - 1)) * usableWidth;
        const yMedian = toY(displayVal(p.medianKg));
        return { x, yMedian, point: p };
      })
    : null;

  // Build polygon path for the confidence cone (p10 to p90)
  // Forward along conservative/top boundary, backward along aggressive/bottom boundary
  const topCoords = coordinates.map((c) => {
    // Top visual is the higher Y value (lower y coordinate in SVG)
    const yTop = Math.min(c.yConservative, c.yAggressive);
    return `${c.x},${yTop}`;
  });

  const bottomCoords = [...coordinates].reverse().map((c) => {
    // Bottom visual is lower Y value (higher y coordinate in SVG)
    const yBottom = Math.max(c.yConservative, c.yAggressive);
    return `${c.x},${yBottom}`;
  });

  const conePolygonPoints = [...topCoords, ...bottomCoords].join(' ');

  // Median trajectory polyline
  const medianPolyline = coordinates
    .map((c) => `${c.x},${c.yMedian}`)
    .join(' ');

  const secondaryPolyline = secondaryCoordinates
    ? secondaryCoordinates.map((c) => `${c.x},${c.yMedian}`).join(' ')
    : null;

  const inferredPolyline = inferredCoordinates
    ? inferredCoordinates.map((c) => `${c.x},${c.yMedian}`).join(' ')
    : null;

  // Target Goal line
  const targetY =
    projection.targetWeightKg !== undefined
      ? toY(displayVal(projection.targetWeightKg))
      : undefined;

  const activeCoord = activeIdx !== null ? coordinates[activeIdx] : null;
  const activeSecondaryCoord =
    activeIdx !== null && secondaryCoordinates ? secondaryCoordinates[activeIdx] : null;
  const activeInferredCoord =
    activeIdx !== null && inferredCoordinates ? inferredCoordinates[activeIdx] : null;

  return (
    <div className="space-y-2 select-none">
      <div className="relative w-full overflow-visible">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible"
          style={{ maxHeight: height }}
          onMouseLeave={() => setActiveIdx(null)}
        >
          <defs>
            {/* Subtle cone shading */}
            <linearGradient id="coneGradient" x1="0" y1="0" x2="1" y2="0">
              <stop
                offset="0%"
                stopColor="var(--color-text)"
                stopOpacity="0.04"
              />
              <stop
                offset="100%"
                stopColor="var(--color-text)"
                stopOpacity="0.12"
              />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Baseline */}
          <line
            x1={padLeft}
            y1={height - padBottom}
            x2={width - padRight}
            y2={height - padBottom}
            stroke="var(--color-border)"
            strokeWidth="1"
          />

          {/* Target Goal Line if provided */}
          {targetY !== undefined && targetY >= padTop && targetY <= height - padBottom && (
            <g>
              <line
                x1={padLeft}
                y1={targetY}
                x2={width - padRight}
                y2={targetY}
                stroke="var(--color-accent)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                opacity="0.75"
              />
              <text
                x={width - padRight}
                y={targetY - 5}
                textAnchor="end"
                className="text-[11px] font-bold fill-[var(--color-accent)] opacity-85 uppercase tracking-wider"
              >
                Goal {displayVal(projection.targetWeightKg!)} {unit}
              </text>
            </g>
          )}

          {/* Shaded Confidence Cone (p10 to p90) */}
          {showPrimary && (
            <>
              <polygon points={conePolygonPoints} fill="url(#coneGradient)" />

              {/* Confidence Cone Border Edges */}
              <polyline
                points={topCoords.join(' ')}
                fill="none"
                stroke="var(--color-border)"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
              <polyline
                points={[...bottomCoords].reverse().join(' ')}
                fill="none"
                stroke="var(--color-border)"
                strokeWidth="1"
                strokeDasharray="2 2"
              />

              {/* Median Trajectory Line (Solid Ink) */}
              <polyline
                points={medianPolyline}
                fill="none"
                stroke="var(--color-accent)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {/* Secondary Trajectory Line (Current Mean Logged Intake) */}
          {secondaryPolyline && (
            <polyline
              points={secondaryPolyline}
              fill="none"
              stroke="var(--color-text-muted)"
              strokeWidth="2"
              strokeDasharray="5 3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Inferred Trajectory Line (Actual Energy Delta) */}
          {inferredPolyline && (
            <polyline
              points={inferredPolyline}
              fill="none"
              stroke="var(--color-warning)"
              strokeWidth="2"
              strokeDasharray="2 3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Milestone Key Markers */}
          {coordinates.map((c, idx) => {
            const totalWeeks = points.length - 1;
            const step = totalWeeks <= 4 ? 2 : totalWeeks <= 12 ? 4 : 8;
            const isMilestone = idx === 0 || idx === totalWeeks || idx % step === 0;
            if (!isMilestone) return null;

            return (
              <g key={`marker-${idx}`}>
                {showPrimary && (
                  <circle
                    cx={c.x}
                    cy={c.yMedian}
                    r="3.5"
                    fill="var(--color-surface)"
                    stroke="var(--color-accent)"
                    strokeWidth="2"
                  />
                )}
                <text
                  x={c.x}
                  y={height - 8}
                  textAnchor="middle"
                  className="text-[11px] fill-[var(--color-text-subtle)] font-medium"
                >
                  {idx === 0 ? 'Today' : `W${idx}`}
                </text>
              </g>
            );
          })}

          {/* Active Hover / Touch Indicator */}
          {activeCoord && (
            <g>
              <line
                x1={activeCoord.x}
                y1={padTop}
                x2={activeCoord.x}
                y2={height - padBottom}
                stroke="var(--color-accent)"
                strokeWidth="1"
                strokeDasharray="2 2"
                opacity="0.8"
              />
              {activeSecondaryCoord && (
                <circle
                  cx={activeSecondaryCoord.x}
                  cy={activeSecondaryCoord.yMedian}
                  r="4"
                  fill="var(--color-text-muted)"
                  stroke="var(--color-surface)"
                  strokeWidth="1.5"
                />
              )}
              {activeInferredCoord && (
                <circle
                  cx={activeInferredCoord.x}
                  cy={activeInferredCoord.yMedian}
                  r="4"
                  fill="var(--color-warning)"
                  stroke="var(--color-surface)"
                  strokeWidth="1.5"
                />
              )}
              {showPrimary && (
                <circle
                  cx={activeCoord.x}
                  cy={activeCoord.yMedian}
                  r="5"
                  fill="var(--color-accent)"
                  stroke="var(--color-surface)"
                  strokeWidth="2"
                />
              )}
            </g>
          )}

          {/* Transparent touch interaction hitboxes */}
          {coordinates.map((c, idx) => (
            <rect
              key={`hitbox-${idx}`}
              x={c.x - usableWidth / (points.length * 2)}
              y={0}
              width={usableWidth / points.length}
              height={height}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setActiveIdx(idx)}
              onTouchStart={() => setActiveIdx(idx)}
            />
          ))}
        </svg>

        {/* Dynamic Tooltip */}
        {activeCoord && (() => {
          const leftPct = (activeCoord.x / width) * 100;
          const posStyle =
            leftPct < 22 ? { left: '0%' } : leftPct > 78 ? { right: '0%' } : { left: `${leftPct}%` };
          const transformCls = leftPct < 22 || leftPct > 78 ? '' : '-translate-x-1/2';
          return (
          <div
            className={`absolute top-1 z-20 pointer-events-none transition-all duration-150 transform ${transformCls} bg-[var(--color-surface-raised)] border border-[var(--color-border)] rounded-xl px-2.5 py-1.5 shadow-md text-center text-xs whitespace-nowrap`}
            style={posStyle}
          >
            <div className="text-[10px] uppercase font-bold text-[var(--color-text-subtle)]">
              {activeCoord.point.weeksFromNow === 0
                ? 'Today'
                : `Week ${activeCoord.point.weeksFromNow} • ${formatDisplayDate(
                    activeCoord.point.date
                  )}`}
            </div>
            {showPrimary && (
              <div className="font-bold text-[var(--color-accent)] text-xs mt-0.5">
                {secondaryProjection || inferredProjection ? 'Planned: ' : ''}
                {displayVal(activeCoord.point.medianKg)} {unit}
              </div>
            )}
            {activeSecondaryCoord && (
              <div className="text-[10px] font-semibold text-[var(--color-text-muted)] mt-0.5">
                {secondaryLabel}: {displayVal(activeSecondaryCoord.point.medianKg)} {unit}
              </div>
            )}
            {activeInferredCoord && (
              <div className="text-[10px] font-semibold text-[var(--color-warning)] mt-0.5">
                {inferredLabel}: {displayVal(activeInferredCoord.point.medianKg)} {unit}
              </div>
            )}
            {showPrimary && activeCoord.point.weeksFromNow > 0 && (
              <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                Range: {displayVal(activeCoord.point.conservativeKg)} –{' '}
                {displayVal(activeCoord.point.aggressiveKg)} {unit}
              </div>
            )}
          </div>
          );
        })()}
      </div>

      {/* Chart Legend */}
      <div className="flex items-center justify-center gap-4 text-[10px] text-[var(--color-text-muted)] pt-1 flex-wrap">
        {showPrimary && (
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[var(--color-accent)] rounded-full" />
            <span>{secondaryProjection || inferredProjection ? 'Target Plan (p50)' : 'Expected Median (p50)'}</span>
          </div>
        )}
        {secondaryProjection && (
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-0 border-t-2 border-dashed border-[var(--color-text-muted)]" />
            <span>{secondaryLabel}</span>
          </div>
        )}
        {inferredProjection && (
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-0 border-t-2 border-dotted border-[var(--color-warning)]" />
            <span>{inferredLabel}</span>
          </div>
        )}
        {showPrimary && (
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-2 bg-[var(--color-border)] rounded-xs opacity-70" />
            <span>Confidence Cone (p10–p90)</span>
          </div>
        )}
        {projection.targetWeightKg !== undefined && (
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-0 border-t border-dashed border-[var(--color-accent)]" />
            <span>Target Goal ({displayVal(projection.targetWeightKg)} {unit})</span>
          </div>
        )}
      </div>
    </div>
  );
}
