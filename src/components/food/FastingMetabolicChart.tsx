import { useMemo } from 'react';
import { computeFastingMetabolicState } from '../../utils/fasting';

interface FastingMetabolicChartProps {
  elapsedMs: number;
}

/**
 * Interactive Cahill 5-Stage Metabolic Fuel Origin Chart showing Exogenous,
 * Glycogen, and Gluconeogenesis/Ketolysis curves with a live fasting marker.
 */
export function FastingMetabolicChart({ elapsedMs }: FastingMetabolicChartProps) {
  const state = useMemo(() => computeFastingMetabolicState(elapsedMs), [elapsedMs]);

  const width = 320;
  const height = 128;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 18;
  const padBottom = 22;
  const usableW = width - padLeft - padRight;
  const usableH = height - padTop - padBottom;

  const toX = (ratio: number) => padLeft + Math.max(0, Math.min(1, ratio)) * usableW;
  // Scale 0..12 g/h cleanly for Stages II-V while clamping high initial exogenous peak (40 g/h) to top
  const toY = (gph: number) => {
    const capped = Math.min(12, Math.max(0, gph));
    return height - padBottom - (capped / 12) * usableH;
  };

  // Sample curve points across 0..72h
  const sampleHours = [0, 1, 2, 3, 4, 6, 8, 12, 16, 20, 24, 28, 32, 40, 48, 60, 72];
  const samples = sampleHours.map((h) => computeFastingMetabolicState(h * 3600_000));

  const exoPath = samples
    .filter((s) => s.elapsedHours <= 4.5)
    .map((s) => `${toX(s.markerXRatio)},${toY(s.exogenousGph)}`)
    .join(' ');
  const glyPath = samples
    .filter((s) => s.elapsedHours >= 2 && s.elapsedHours <= 32)
    .map((s) => `${toX(s.markerXRatio)},${toY(s.glycogenGph)}`)
    .join(' ');
  const gngPath = samples
    .filter((s) => s.elapsedHours >= 4)
    .map((s) => `${toX(s.markerXRatio)},${toY(s.gluconeogenesisGph)}`)
    .join(' ');

  const markerX = toX(state.markerXRatio);
  const activeGph = Math.max(state.exogenousGph, state.glycogenGph, state.gluconeogenesisGph);
  const markerY = toY(activeGph);

  const dividers = [
    { label: 'I', h: 4, ratio: (4 / 32) * 0.72 },
    { label: 'II', h: 16, ratio: (16 / 32) * 0.72 },
    { label: 'III', h: 32, ratio: 0.72 },
    { label: 'IV', h: 48, ratio: 0.72 + ((48 - 32) / 40) * 0.28 },
  ];

  return (
    <div className="p-3 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent)]">
          Stage {state.stage} • {state.elapsedHours.toFixed(1)}h
        </span>
        <span className="text-[11px] font-bold text-[var(--color-text)] truncate">
          {state.title}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={`Metabolic fasting stage ${state.stage}: ${state.title} at ${state.elapsedHours.toFixed(1)} hours`}
      >
        {/* Baseline */}
        <line
          x1={padLeft}
          y1={height - padBottom}
          x2={width - padRight}
          y2={height - padBottom}
          stroke="var(--color-border)"
          strokeWidth="1"
        />

        {/* Stage dividers */}
        {dividers.map((d) => {
          const x = toX(d.ratio);
          return (
            <g key={d.label}>
              <line
                x1={x}
                y1={padTop - 4}
                x2={x}
                y2={height - padBottom}
                stroke="var(--color-border)"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
              <text
                x={x}
                y={height - 6}
                textAnchor="middle"
                className="text-[8px] fill-[var(--color-text-subtle)] font-medium"
              >
                {d.h}h
              </text>
            </g>
          );
        })}

        {/* Stage Roman Numerals */}
        {[
          { label: 'I', r: 0.045 },
          { label: 'II', r: 0.22 },
          { label: 'III', r: 0.54 },
          { label: 'IV', r: 0.78 },
          { label: 'V', r: 0.92 },
        ].map((s) => (
          <text
            key={s.label}
            x={toX(s.r)}
            y={10}
            textAnchor="middle"
            className={`text-[8px] font-bold ${
              state.stage === s.label ? 'fill-[var(--color-accent)]' : 'fill-[var(--color-text-subtle)]'
            }`}
          >
            {s.label}
          </text>
        ))}

        {/* 1. Exogenous curve (solid muted) */}
        <polyline
          points={exoPath}
          fill="none"
          stroke="var(--color-text-muted)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />

        {/* 2. Glycogen curve (dotted warning) */}
        <polyline
          points={glyPath}
          fill="none"
          stroke="var(--color-warning)"
          strokeWidth="2"
          strokeDasharray="2.5 2.5"
          strokeLinecap="round"
        />

        {/* 3. Gluconeogenesis / Ketolysis curve (dashed accent) */}
        <polyline
          points={gngPath}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="2.2"
          strokeDasharray="5 3"
          strokeLinecap="round"
        />

        {/* Live Vertical Cursor & Active Point */}
        <line
          x1={markerX}
          y1={padTop - 2}
          x2={markerX}
          y2={height - padBottom}
          stroke="var(--color-accent)"
          strokeWidth="1.5"
          opacity="0.7"
        />
        <circle
          cx={markerX}
          cy={markerY}
          r="5"
          fill="var(--color-accent)"
          opacity="0.25"
        />
        <circle
          cx={markerX}
          cy={markerY}
          r="3.2"
          fill="var(--color-accent)"
          stroke="var(--color-surface)"
          strokeWidth="1.5"
        />
      </svg>

      {/* Legend & Active Fuel Metadata */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)] pt-0.5 border-t border-[var(--color-border)]/60">
        <div className="flex items-center gap-2.5">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-0.5 bg-[var(--color-text-muted)] inline-block" />
            Exogenous
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-0 border-t-2 border-dotted border-[var(--color-warning)] inline-block" />
            Glycogen
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-0 border-t-2 border-dashed border-[var(--color-accent)] inline-block" />
            GNG / Ketosis
          </span>
        </div>
        <span className="font-semibold text-[var(--color-text)]">
          Brain: {state.brainFuel}
        </span>
      </div>
    </div>
  );
}
