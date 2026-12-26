import { useMemo, useState } from 'react';

export interface BarDatum {
  label: string;
  value: number;
  unit?: string;
  secondaryValue?: number;
  subLabel?: string;
  color?: string;
  segments?: Array<{ label: string; value: number; color: string }>;
}

interface BarChartProps {
  data: BarDatum[];
  height?: number;
  expanded?: boolean;
  unit?: string;
  referenceValue?: number;
  referenceLabel?: string;
  referenceColor?: string;
  horizontal?: boolean;
  ariaLabel?: string;
  valueFormatter?: (v: number) => string;
  emptyMessage?: string;
  allowNegative?: boolean;
}

/**
 * Scientific editorial SVG bar chart supporting vertical, stacked, signed (+/-),
 * and horizontal modes with hairline gridlines and accessible hover tooltips.
 */
export function BarChart({
  data,
  height = 190,
  expanded = false,
  unit = '',
  referenceValue,
  referenceLabel,
  referenceColor = 'var(--color-text-muted)',
  horizontal = false,
  ariaLabel = 'Bar chart',
  valueFormatter,
  emptyMessage = 'No data in selected range.',
  allowNegative = false,
}: BarChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const fmt = (v: number) =>
    valueFormatter ? valueFormatter(v) : `${Number.isInteger(v) ? v : v.toFixed(1)}${unit ? ` ${unit}` : ''}`;

  const bounds = useMemo(() => {
    if (data.length === 0) return { min: 0, max: 1 };
    const values = data.map((d) =>
      d.segments ? d.segments.reduce((s, seg) => s + seg.value, 0) : d.value
    );
    if (referenceValue !== undefined && Number.isFinite(referenceValue)) {
      values.push(referenceValue);
    }
    const rawMin = allowNegative ? Math.min(0, ...values) : 0;
    const rawMax = Math.max(...values, 0);
    if (rawMin === rawMax) return { min: 0, max: rawMax || 1 };
    const pad = (rawMax - rawMin) * 0.1;
    return {
      min: allowNegative ? rawMin - pad : 0,
      max: rawMax + pad,
    };
  }, [data, referenceValue, allowNegative]);

  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-2xl bg-[var(--color-surface-sunken)] border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-subtle)] px-4"
        style={{ height }}
      >
        {emptyMessage}
      </div>
    );
  }

  if (horizontal) {
    const maxVal = Math.max(...data.map((d) => d.value), 1);
    return (
      <div role="img" aria-label={ariaLabel} className="space-y-2.5">
        {data.map((d, idx) => {
          const pct = Math.max(0, Math.min(100, (d.value / maxVal) * 100));
          return (
            <div key={`${d.label}-${idx}`} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--color-text)] truncate">{d.label}</span>
                <span className="tabular-nums font-bold text-[var(--color-text-muted)] shrink-0">
                  {fmt(d.value)}
                  {d.subLabel ? <span className="font-normal text-[var(--color-text-subtle)] ml-1">{d.subLabel}</span> : null}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[var(--color-surface-sunken)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(pct, d.value > 0 ? 3 : 0)}%`,
                    backgroundColor: d.color || 'var(--color-accent)',
                    opacity: idx === 0 ? 1 : Math.max(0.45, 0.9 - idx * 0.08),
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  const width = expanded ? 820 : 520;
  const chartHeight = expanded ? Math.max(height, 300) : height;
  const padLeft = 44;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 30;
  const innerW = width - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;
  const range = bounds.max - bounds.min || 1;
  const yOf = (v: number) => padTop + innerH - ((v - bounds.min) / range) * innerH;
  const zeroY = yOf(0);
  const slotW = innerW / data.length;
  const barW = Math.max(4, Math.min(expanded ? 42 : 34, slotW * 0.66));

  const yTicks = [bounds.min, (bounds.min + bounds.max) / 2, bounds.max];
  const maxLabels = expanded ? 12 : 7;
  const labelStep = Math.max(1, Math.ceil(data.length / maxLabels));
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
        {/* Horizontal hairline gridlines */}
        {yTicks.map((t, i) => {
          const y = yOf(t);
          return (
            <g key={i}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="var(--color-border)"
                strokeWidth="1"
                strokeDasharray={t === 0 ? undefined : '2 3'}
                opacity={t === 0 ? 0.9 : 0.6}
              />
              <text
                x={padLeft - 6}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fill="var(--color-text-subtle)"
                className="tabular-nums"
              >
                {Math.abs(t) >= 1000 ? `${(t / 1000).toFixed(1)}k` : Math.round(t)}
              </text>
            </g>
          );
        })}

        {/* Zero axis when allowNegative */}
        {allowNegative && (
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={zeroY}
            y2={zeroY}
            stroke="var(--color-text-subtle)"
            strokeWidth="1"
          />
        )}

        {/* Bars */}
        {data.map((d, idx) => {
          const cx = padLeft + slotW * idx + slotW / 2;
          const x = cx - barW / 2;
          const isHovered = hoveredIdx === idx;

          if (d.segments && d.segments.length > 0) {
            let acc = 0;
            return (
              <g
                key={`${d.label}-${idx}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                className="cursor-pointer"
              >
                <rect
                  x={padLeft + slotW * idx}
                  y={padTop}
                  width={slotW}
                  height={innerH}
                  fill="transparent"
                />
                {d.segments.map((seg, sIdx) => {
                  const yTop = yOf(acc + seg.value);
                  const yBot = yOf(acc);
                  acc += seg.value;
                  return (
                    <rect
                      key={sIdx}
                      x={x}
                      y={yTop}
                      width={barW}
                      height={Math.max(0, yBot - yTop)}
                      rx={sIdx === d.segments!.length - 1 ? 2.5 : 0}
                      fill={seg.color}
                      opacity={hoveredIdx === null || isHovered ? 0.92 : 0.45}
                    />
                  );
                })}
                {(idx % labelStep === 0 || idx === data.length - 1) && (
                  <text
                    x={cx}
                    y={chartHeight - 10}
                    textAnchor="middle"
                    fontSize="11"
                    fill={isHovered ? 'var(--color-text)' : 'var(--color-text-subtle)'}
                    fontWeight={isHovered ? 700 : 400}
                    className="tabular-nums"
                  >
                    {d.label}
                  </text>
                )}
              </g>
            );
          }

          const valY = yOf(d.value);
          const rectY = Math.min(valY, zeroY);
          const rectH = Math.max(1.5, Math.abs(zeroY - valY));

          return (
            <g
              key={`${d.label}-${idx}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              className="cursor-pointer"
            >
              <rect
                x={padLeft + slotW * idx}
                y={padTop}
                width={slotW}
                height={innerH}
                fill="transparent"
              />
              <rect
                x={x}
                y={rectY}
                width={barW}
                height={rectH}
                rx={2.5}
                fill={d.color || (allowNegative && d.value > 0 ? 'var(--color-warning)' : 'var(--color-accent)')}
                opacity={hoveredIdx === null || isHovered ? 0.9 : 0.42}
              />
              {(idx % labelStep === 0 || idx === data.length - 1) && (
                <text
                  x={cx}
                  y={chartHeight - 10}
                  textAnchor="middle"
                  fontSize="11"
                  fill={isHovered ? 'var(--color-text)' : 'var(--color-text-subtle)'}
                  fontWeight={isHovered ? 700 : 400}
                  className="tabular-nums"
                >
                  {d.label}
                </text>
              )}
            </g>
          );
        })}

        {/* Dashed reference line */}
        {referenceValue !== undefined && Number.isFinite(referenceValue) && (
          <g>
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={yOf(referenceValue)}
              y2={yOf(referenceValue)}
              stroke={referenceColor}
              strokeWidth="1.5"
              strokeDasharray="5 4"
            />
            {referenceLabel && (
              <text
                x={width - padRight - 2}
                y={Math.max(12, yOf(referenceValue) - 5)}
                textAnchor="end"
                fontSize="11"
                fontWeight="700"
                fill={referenceColor}
              >
                {referenceLabel}
              </text>
            )}
          </g>
        )}
      </svg>

      {hovered && hoveredIdx !== null && (
        <div
          className="pointer-events-none absolute top-1 z-20 px-2.5 py-1.5 rounded-xl bg-[var(--color-surface-raised)] border border-[var(--color-border)] shadow-lg text-[11px] leading-tight whitespace-nowrap"
          style={{
            left: `${Math.min(72, Math.max(4, ((hoveredIdx + 0.5) / data.length) * 100))}%`,
            transform: 'translateX(-50%)',
          }}
        >
          <div className="font-bold text-[var(--color-text)]">{hovered.label}</div>
          {hovered.segments ? (
            <div className="space-y-0.5 mt-0.5">
              {hovered.segments.map((seg) => (
                <div key={seg.label} className="flex items-center justify-between gap-3 tabular-nums text-[var(--color-text-muted)]">
                  <span>{seg.label}</span>
                  <span className="font-semibold text-[var(--color-text)]">{Math.round(seg.value)}{unit ? ` ${unit}` : ''}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="tabular-nums text-[var(--color-text-muted)]">
              <strong className="text-[var(--color-text)]">{fmt(hovered.value)}</strong>
              {hovered.subLabel ? ` · ${hovered.subLabel}` : ''}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
