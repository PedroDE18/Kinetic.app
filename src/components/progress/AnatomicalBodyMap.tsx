import { useEffect, useId, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  ANATOMICAL_MUSCLES,
  AnatomicalMuscle,
  MuscleExerciseContribution,
  MuscleOutputSummary,
  MuscleOutputTrendPoint,
} from '../../utils/muscleScore';
import { TrendChart } from '../common/TrendChart';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import {
  MUSCLE_MAP_PATHS,
  SPLIT_SEAM_CURVES,
  SPLIT_SHAPES,
  UNIFIED_CLIP_PATHS,
} from './muscleMapPaths';

type MetricMode = 'totalOutput' | 'avgOutputPerSession' | 'weightedSets';
type RgbStop = readonly [number, readonly [number, number, number]];

interface AnatomicalBodyMapProps {
  ranked: MuscleOutputSummary[];
  trendsByMuscle: Partial<Record<AnatomicalMuscle, MuscleOutputTrendPoint[]>>;
  contributionsByMuscle: Partial<Record<AnatomicalMuscle, MuscleExerciseContribution[]>>;
}

const LIGHT_PLATE = '#f4f3ef';
const DARK_PLATE = '#1c1b19';

/**
 * Light mode warm graphite ramp (peak softened to #2e2c29 so internal ink lines
 * remain razor sharp even at 100% stimulus).
 */
const LIGHT_STOPS: ReadonlyArray<RgbStop> = [
  [0.0, [244, 243, 239]], // #f4f3ef archival paper
  [0.16, [219, 215, 206]], // #dbd7ce faint ash
  [0.35, [188, 182, 170]], // #bcb6aa warm mist
  [0.55, [145, 139, 128]], // #918b80 slate stone
  [0.76, [95, 91, 84]], // #5f5b54 charcoal graphite
  [1.0, [46, 44, 41]], // #2e2c29 deep warm graphite
];

/**
 * Dark mode inverted engraving ramp (dark charcoal -> warm ivory peak)
 * paired with inverted line art blended via screen over #1c1b19.
 */
const DARK_STOPS: ReadonlyArray<RgbStop> = [
  [0.0, [36, 35, 32]], // #242320 plate dark
  [0.16, [64, 62, 58]], // #403e3a faint charcoal
  [0.35, [99, 95, 88]], // #635f58 muted slate
  [0.55, [141, 136, 127]], // #8d887f warm stone
  [0.76, [184, 179, 168]], // #b8b3a8 silver parchment
  [1.0, [230, 227, 219]], // #e6e3db warm ivory peak
];

const LIGHT_GRADIENT =
  'linear-gradient(90deg, #f4f3ef 0%, #dbd7ce 16%, #bcb6aa 35%, #918b80 55%, #5f5b54 76%, #2e2c29 100%)';
const DARK_GRADIENT =
  'linear-gradient(90deg, #242320 0%, #403e3a 16%, #635f58 35%, #8d887f 55%, #b8b3a8 76%, #e6e3db 100%)';

/**
 * Tracks Eunoia's active theme class (.theme-light vs default obsidian dark)
 * on document.documentElement so the engraving plate, line art, fills, swatches,
 * and legend stay 100% synchronized.
 */
function useIsLightTheme(): boolean {
  const [isLight, setIsLight] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.classList.contains('theme-light');
  });

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setIsLight(root.classList.contains('theme-light'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return isLight;
}

/**
 * Perceptual gamma curve (0.52) spreads mid-range muscles (35%–75%) clearly
 * across the monochrome ramp so Glutes, Pec, Lats, Gastroc, Hams, and Soleus
 * read distinctly from one another and from peak stimulus. All displayed numbers
 * remain strictly linear and unadjusted.
 */
function perceptualRatio(rawRatio: number): number {
  if (rawRatio <= 0) return 0;
  return Math.pow(Math.min(1, rawRatio), 0.52);
}

function interpolateStops(visualRatio: number, isLight: boolean): string {
  const stops = isLight ? LIGHT_STOPS : DARK_STOPS;
  const t = Math.max(0, Math.min(1, visualRatio));
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (t <= t1) {
      const u = (t - t0) / Math.max(1e-6, t1 - t0);
      const r = Math.round(c0[0] + u * (c1[0] - c0[0]));
      const g = Math.round(c0[1] + u * (c1[1] - c0[1]));
      const b = Math.round(c0[2] + u * (c1[2] - c0[2]));
      return `rgb(${r}, ${g}, ${b})`;
    }
  }
  const last = stops[stops.length - 1][1];
  return `rgb(${last[0]}, ${last[1]}, ${last[2]})`;
}

function getSwatchColor(rawRatio: number, isLight: boolean): string {
  if (rawRatio <= 0) return isLight ? LIGHT_PLATE : '#242320';
  return interpolateStops(Math.max(0.18, perceptualRatio(rawRatio)), isLight);
}

function getMuscleFill(rawRatio: number, isHovered: boolean, isLight: boolean): string {
  if (rawRatio <= 0) {
    if (!isHovered) return 'transparent';
    return isLight ? 'rgba(46, 44, 41, 0.10)' : 'rgba(230, 227, 219, 0.12)';
  }
  const floorRatio = Math.max(0.18, perceptualRatio(rawRatio));
  if (!isHovered) return interpolateStops(floorRatio, isLight);
  const nudged = floorRatio > 0.72 ? floorRatio - 0.12 : floorRatio + 0.12;
  return interpolateStops(nudged, isLight);
}

const MUSCLE_DESCRIPTIONS: Partial<Record<AnatomicalMuscle, string>> = {
  'Upper Pec': 'Upper Pec (Clavicular)',
  'Mid/Lower Pec': 'Mid / Lower Pec',
  'Latissimus Dorsi': 'Latissimus Dorsi & Teres',
  'Gluteus Medius': 'Gluteus Medius',
  'Gluteus Minimus': 'Gluteus Minimus',
  'Erector Spinae': 'Erector Spinae (Lower Back)',
  'Rotator Cuff': 'Rotator Cuff (Infra / Supra)',
  'Brachioradialis': 'Forearms / Brachioradialis',
  'Iliopsoas': 'Hip Flexors (Iliopsoas)',
};

export function AnatomicalBodyMap({
  ranked,
  trendsByMuscle,
  contributionsByMuscle,
}: AnatomicalBodyMapProps) {
  const isLight = useIsLightTheme();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [metric, setMetric] = useState<MetricMode>('totalOutput');
  const [hoveredMuscle, setHoveredMuscle] = useState<AnatomicalMuscle | null>(null);
  const [selectedMuscle, setSelectedMuscle] = useState<AnatomicalMuscle | null>(null);

  const summaryMap = useMemo(() => new Map(ranked.map((r) => [r.muscle, r])), [ranked]);

  const { valueMap, maxVal, grandTotal } = useMemo(() => {
    const map = new Map<AnatomicalMuscle, number>();
    let max = 0;
    let sum = 0;
    for (const r of ranked) {
      const v = r[metric];
      map.set(r.muscle, v);
      if (v > max) max = v;
      sum += r.totalOutput;
    }
    return { valueMap: map, maxVal: max, grandTotal: sum };
  }, [ranked, metric]);

  const sortedByMetric = useMemo(
    () => [...ranked].sort((a, b) => b[metric] - a[metric]),
    [ranked, metric]
  );

  const hoveredSummary = hoveredMuscle ? summaryMap.get(hoveredMuscle) : undefined;
  const hoveredRatio =
    hoveredMuscle && maxVal > 0 ? (valueMap.get(hoveredMuscle) || 0) / maxVal : 0;

  const selectedSummary = selectedMuscle ? summaryMap.get(selectedMuscle) : undefined;
  const selectedRatio =
    selectedMuscle && maxVal > 0 ? (valueMap.get(selectedMuscle) || 0) / maxVal : 0;
  const selectedTrend = selectedMuscle ? trendsByMuscle[selectedMuscle] || [] : [];
  const selectedContribs = selectedMuscle ? contributionsByMuscle[selectedMuscle] || [] : [];

  const metricLabel =
    metric === 'totalOutput'
      ? 'Total Output'
      : metric === 'avgOutputPerSession'
        ? 'Avg / Session'
        : 'Weighted Sets';

  const formatMetric = (v: number) =>
    metric === 'weightedSets' ? `${v.toFixed(1)} sets` : `${Math.round(v).toLocaleString()} pts`;

  const formatCompactMetric = (v: number) =>
    metric === 'weightedSets' ? `${v.toFixed(1)}` : Math.round(v).toLocaleString();

  const plateBg = isLight ? LIGHT_PLATE : DARK_PLATE;
  const legendGradient = isLight ? LIGHT_GRADIENT : DARK_GRADIENT;
  const labelInk = isLight ? '#5f5b54' : '#9c968b';
  const dividerInk = isLight ? 'rgba(46, 44, 41, 0.14)' : 'rgba(230, 227, 219, 0.13)';
  const seamInk = isLight ? 'rgba(46, 44, 41, 0.28)' : 'rgba(230, 227, 219, 0.30)';
  const hoverRingInk = isLight ? '#2e2c29' : '#f4f1ea';

  const getFill = (muscle: AnatomicalMuscle) => {
    const val = valueMap.get(muscle) || 0;
    const ratio = maxVal > 0 ? val / maxVal : 0;
    return getMuscleFill(ratio, hoveredMuscle === muscle, isLight);
  };

  const getStroke = (fill: string) => (fill === 'transparent' ? 'none' : fill);

  const muscleHandlers = (muscle: AnatomicalMuscle) => {
    const val = valueMap.get(muscle) || 0;
    const accessibleLabel = `${MUSCLE_DESCRIPTIONS[muscle] || muscle}: ${
      val > 0 ? formatMetric(val) : 'no stimulus'
    }`;
    return {
      role: 'button' as const,
      tabIndex: 0,
      'aria-label': accessibleLabel,
      onMouseEnter: () => setHoveredMuscle(muscle),
      onMouseLeave: () => setHoveredMuscle(null),
      onFocus: () => setHoveredMuscle(muscle),
      onBlur: () => setHoveredMuscle(null),
      onClick: () => setSelectedMuscle(muscle),
      onKeyDown: (e: React.KeyboardEvent<SVGGElement>) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setSelectedMuscle(muscle);
        }
      },
      className: 'cursor-pointer focus:outline-none',
    };
  };

  const clipIds = {
    pecLeft: `${uid}-pec-l`,
    pecRight: `${uid}-pec-r`,
    deltLeft: `${uid}-delt-l`,
    deltRight: `${uid}-delt-r`,
    trapLeft: `${uid}-trap-l`,
    trapRight: `${uid}-trap-r`,
  };

  const renderSplitHoverRing = (muscle: AnatomicalMuscle | null) => {
    if (!muscle) return null;
    switch (muscle) {
      case 'Upper Pec':
        return (
          <>
            <path d={SPLIT_SHAPES.pecLeftUpper} clipPath={`url(#${clipIds.pecLeft})`} fill="none" stroke={hoverRingInk} strokeWidth="1.4" strokeLinejoin="round" />
            <path d={SPLIT_SHAPES.pecRightUpper} clipPath={`url(#${clipIds.pecRight})`} fill="none" stroke={hoverRingInk} strokeWidth="1.4" strokeLinejoin="round" />
          </>
        );
      case 'Mid/Lower Pec':
        return (
          <>
            <path d={SPLIT_SHAPES.pecLeftLower} clipPath={`url(#${clipIds.pecLeft})`} fill="none" stroke={hoverRingInk} strokeWidth="1.4" strokeLinejoin="round" />
            <path d={SPLIT_SHAPES.pecRightLower} clipPath={`url(#${clipIds.pecRight})`} fill="none" stroke={hoverRingInk} strokeWidth="1.4" strokeLinejoin="round" />
          </>
        );
      case 'Lateral Delts':
        return (
          <>
            <path d={SPLIT_SHAPES.deltLeftLateral} clipPath={`url(#${clipIds.deltLeft})`} fill="none" stroke={hoverRingInk} strokeWidth="1.4" strokeLinejoin="round" />
            <path d={SPLIT_SHAPES.deltRightLateral} clipPath={`url(#${clipIds.deltRight})`} fill="none" stroke={hoverRingInk} strokeWidth="1.4" strokeLinejoin="round" />
          </>
        );
      case 'Anterior Delts':
        return (
          <>
            <path d={SPLIT_SHAPES.deltLeftAnterior} clipPath={`url(#${clipIds.deltLeft})`} fill="none" stroke={hoverRingInk} strokeWidth="1.4" strokeLinejoin="round" />
            <path d={SPLIT_SHAPES.deltRightAnterior} clipPath={`url(#${clipIds.deltRight})`} fill="none" stroke={hoverRingInk} strokeWidth="1.4" strokeLinejoin="round" />
          </>
        );
      case 'Rhomboids':
        return (
          <>
            <path d={SPLIT_SHAPES.rhomboidLeft} clipPath={`url(#${clipIds.trapLeft})`} fill="none" stroke={hoverRingInk} strokeWidth="1.35" strokeLinejoin="round" />
            <path d={SPLIT_SHAPES.rhomboidRight} clipPath={`url(#${clipIds.trapRight})`} fill="none" stroke={hoverRingInk} strokeWidth="1.35" strokeLinejoin="round" />
          </>
        );
      case 'Trapezius':
        return (
          <>
            <path d={UNIFIED_CLIP_PATHS.trapLeft} fill="none" stroke={hoverRingInk} strokeWidth="1.35" strokeLinejoin="round" />
            <path d={UNIFIED_CLIP_PATHS.trapRight} fill="none" stroke={hoverRingInk} strokeWidth="1.35" strokeLinejoin="round" />
            {MUSCLE_MAP_PATHS.Trapezius.map((d, i) => (
              <path key={i} d={d} fill="none" stroke={hoverRingInk} strokeWidth="1.35" strokeLinejoin="round" />
            ))}
          </>
        );
      default:
        return MUSCLE_MAP_PATHS[muscle]?.map((d, i) => (
          <path key={i} d={d} fill="none" stroke={hoverRingInk} strokeWidth="1.35" strokeLinejoin="round" />
        ));
    }
  };

  return (
    <section
      className="scroll-mt-20 p-4 sm:p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl shadow-xs space-y-4"
      aria-label="Anatomical Muscle Output Map"
    >
      {/* Header & Metric Toggle */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text)]">
            Muscle Output Map
          </h3>
          <p className="text-[11px] text-[var(--color-text-subtle)]">
            Monochrome shading scaled to stimulus (% from your plan). Click any muscle for
            progression.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Muscle map metric"
          className="inline-flex bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl p-0.5 text-[11px]"
        >
          {(
            [
              ['totalOutput', 'Total'],
              ['avgOutputPerSession', 'Avg/Sess'],
              ['weightedSets', 'Sets'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={metric === key}
              onClick={() => setMetric(key)}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                metric === key
                  ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-xs'
                  : 'text-[var(--color-text-subtle)] hover:text-[var(--color-text)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Hover / Active Readout Bar */}
      <div className="min-h-[34px] px-3 py-1.5 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]/80 flex items-center justify-between gap-3 text-xs">
        {hoveredMuscle ? (
          <>
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full border border-[var(--color-border)] shrink-0"
                style={{ backgroundColor: getSwatchColor(hoveredRatio, isLight) }}
              />
              <span className="font-bold text-[var(--color-text)] truncate">
                {MUSCLE_DESCRIPTIONS[hoveredMuscle] || hoveredMuscle}
              </span>
            </div>
            <span className="tabular-nums text-[11px] font-medium text-[var(--color-text-muted)] shrink-0">
              {hoveredSummary
                ? `${formatMetric(hoveredSummary[metric])} · ${hoveredSummary.sessionCount} sess · ${Math.round(hoveredRatio * 100)}%`
                : 'No stimulus in range'}
            </span>
          </>
        ) : (
          <span className="text-[11px] text-[var(--color-text-subtle)]">
            Hover or tap any muscle region to inspect {metricLabel.toLowerCase()}
          </span>
        )}
      </div>

      {/* Gallery Plate + Ranked Breakdown (2-column on desktop, stacked on mobile) */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_256px] gap-4 items-stretch">
        {/* Archival Anatomical Engraving Plate */}
        <div
          className="relative rounded-2xl border border-[var(--color-border)] px-0.5 py-2 sm:px-3 sm:py-3 flex flex-col items-center justify-center overflow-hidden transition-colors duration-200"
          style={{ backgroundColor: plateBg }}
        >
          <div className="relative w-full max-w-[540px]">
            <svg
              viewBox="36 0 540 594"
              className="w-full h-auto block select-none"
              role="img"
              aria-label="Front and back anatomical muscle output map"
            >
              <defs>
                <clipPath id={clipIds.pecLeft}>
                  <path d={UNIFIED_CLIP_PATHS.pecLeft} />
                </clipPath>
                <clipPath id={clipIds.pecRight}>
                  <path d={UNIFIED_CLIP_PATHS.pecRight} />
                </clipPath>
                <clipPath id={clipIds.deltLeft}>
                  <path d={UNIFIED_CLIP_PATHS.deltLeft} />
                </clipPath>
                <clipPath id={clipIds.deltRight}>
                  <path d={UNIFIED_CLIP_PATHS.deltRight} />
                </clipPath>
                <clipPath id={clipIds.trapLeft}>
                  <path d={UNIFIED_CLIP_PATHS.trapLeft} />
                </clipPath>
                <clipPath id={clipIds.trapRight}>
                  <path d={UNIFIED_CLIP_PATHS.trapRight} />
                </clipPath>
              </defs>

              {/* Layer 1: Archival backing (warm paper in light, deep charcoal in dark) */}
              <rect x="36" y="0" width="540" height="594" fill={plateBg} />

              {/* Subtle editorial plate labels aligned to figure centers (x=174, x=438) */}
              <text
                x="174"
                y="16"
                textAnchor="middle"
                fill={labelInk}
                fontSize="12"
                fontWeight="700"
                letterSpacing="3.4"
                className="pointer-events-none select-none"
              >
                FRONT
              </text>
              <text
                x="438"
                y="16"
                textAnchor="middle"
                fill={labelInk}
                fontSize="12"
                fontWeight="700"
                letterSpacing="3.4"
                className="pointer-events-none select-none"
              >
                BACK
              </text>

              {/* Hairline vertical engraving rule separating front & back plates */}
              <line
                x1="306"
                y1="26"
                x2="306"
                y2="584"
                stroke={dividerInk}
                strokeWidth="0.9"
                className="pointer-events-none"
              />

              {/* Layer 2A: Non-split pixel-exact enclosed muscle contour fills */}
              <g>
                {ANATOMICAL_MUSCLES.map((muscle) => {
                  const paths = MUSCLE_MAP_PATHS[muscle];
                  if (!paths || paths.length === 0) return null;
                  const fill = getFill(muscle);
                  const stroke = getStroke(fill);
                  return (
                    <g key={muscle} {...muscleHandlers(muscle)}>
                      {paths.map((d, i) => (
                        <path
                          key={i}
                          d={d}
                          fill={fill}
                          stroke={stroke}
                          strokeWidth="1.05"
                          strokeLinejoin="round"
                          className="transition-[fill,stroke] duration-150 ease-out"
                        />
                      ))}
                    </g>
                  );
                })}
              </g>

              {/* Layer 2B: Razor-sharp <clipPath> split compartments (shared Bezier seams!) */}
              {/* Back Trapezius base (full unified contours) + mirror-symmetric Rhomboids inset */}
              <g {...muscleHandlers('Trapezius')}>
                <path
                  d={UNIFIED_CLIP_PATHS.trapLeft}
                  fill={getFill('Trapezius')}
                  stroke={getStroke(getFill('Trapezius'))}
                  strokeWidth="1.05"
                  strokeLinejoin="round"
                  className="transition-[fill,stroke] duration-150 ease-out"
                />
                <path
                  d={UNIFIED_CLIP_PATHS.trapRight}
                  fill={getFill('Trapezius')}
                  stroke={getStroke(getFill('Trapezius'))}
                  strokeWidth="1.05"
                  strokeLinejoin="round"
                  className="transition-[fill,stroke] duration-150 ease-out"
                />
              </g>
              <g {...muscleHandlers('Rhomboids')}>
                <path
                  d={SPLIT_SHAPES.rhomboidLeft}
                  clipPath={`url(#${clipIds.trapLeft})`}
                  fill={getFill('Rhomboids')}
                  stroke={getStroke(getFill('Rhomboids'))}
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                  className="transition-[fill,stroke] duration-150 ease-out"
                />
                <path
                  d={SPLIT_SHAPES.rhomboidRight}
                  clipPath={`url(#${clipIds.trapRight})`}
                  fill={getFill('Rhomboids')}
                  stroke={getStroke(getFill('Rhomboids'))}
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                  className="transition-[fill,stroke] duration-150 ease-out"
                />
              </g>

              {/* Front Chest: Upper Pec vs Mid/Lower Pec clipped identically to unified pec contours */}
              <g {...muscleHandlers('Upper Pec')}>
                <path
                  d={SPLIT_SHAPES.pecLeftUpper}
                  clipPath={`url(#${clipIds.pecLeft})`}
                  fill={getFill('Upper Pec')}
                  stroke={getStroke(getFill('Upper Pec'))}
                  strokeWidth="1.0"
                  strokeLinejoin="round"
                  className="transition-[fill,stroke] duration-150 ease-out"
                />
                <path
                  d={SPLIT_SHAPES.pecRightUpper}
                  clipPath={`url(#${clipIds.pecRight})`}
                  fill={getFill('Upper Pec')}
                  stroke={getStroke(getFill('Upper Pec'))}
                  strokeWidth="1.0"
                  strokeLinejoin="round"
                  className="transition-[fill,stroke] duration-150 ease-out"
                />
              </g>
              <g {...muscleHandlers('Mid/Lower Pec')}>
                <path
                  d={SPLIT_SHAPES.pecLeftLower}
                  clipPath={`url(#${clipIds.pecLeft})`}
                  fill={getFill('Mid/Lower Pec')}
                  stroke={getStroke(getFill('Mid/Lower Pec'))}
                  strokeWidth="1.0"
                  strokeLinejoin="round"
                  className="transition-[fill,stroke] duration-150 ease-out"
                />
                <path
                  d={SPLIT_SHAPES.pecRightLower}
                  clipPath={`url(#${clipIds.pecRight})`}
                  fill={getFill('Mid/Lower Pec')}
                  stroke={getStroke(getFill('Mid/Lower Pec'))}
                  strokeWidth="1.0"
                  strokeLinejoin="round"
                  className="transition-[fill,stroke] duration-150 ease-out"
                />
              </g>

              {/* Front Deltoids: Lateral vs Anterior clipped identically to unified delt contours */}
              <g {...muscleHandlers('Lateral Delts')}>
                <path
                  d={SPLIT_SHAPES.deltLeftLateral}
                  clipPath={`url(#${clipIds.deltLeft})`}
                  fill={getFill('Lateral Delts')}
                  stroke={getStroke(getFill('Lateral Delts'))}
                  strokeWidth="1.0"
                  strokeLinejoin="round"
                  className="transition-[fill,stroke] duration-150 ease-out"
                />
                <path
                  d={SPLIT_SHAPES.deltRightLateral}
                  clipPath={`url(#${clipIds.deltRight})`}
                  fill={getFill('Lateral Delts')}
                  stroke={getStroke(getFill('Lateral Delts'))}
                  strokeWidth="1.0"
                  strokeLinejoin="round"
                  className="transition-[fill,stroke] duration-150 ease-out"
                />
              </g>
              <g {...muscleHandlers('Anterior Delts')}>
                <path
                  d={SPLIT_SHAPES.deltLeftAnterior}
                  clipPath={`url(#${clipIds.deltLeft})`}
                  fill={getFill('Anterior Delts')}
                  stroke={getStroke(getFill('Anterior Delts'))}
                  strokeWidth="1.0"
                  strokeLinejoin="round"
                  className="transition-[fill,stroke] duration-150 ease-out"
                />
                <path
                  d={SPLIT_SHAPES.deltRightAnterior}
                  clipPath={`url(#${clipIds.deltRight})`}
                  fill={getFill('Anterior Delts')}
                  stroke={getStroke(getFill('Anterior Delts'))}
                  strokeWidth="1.0"
                  strokeLinejoin="round"
                  className="transition-[fill,stroke] duration-150 ease-out"
                />
              </g>

              {/* Delicate internal seam curves clipped cleanly inside each unified contour */}
              <g className="pointer-events-none" fill="none" stroke={seamInk} strokeWidth="0.7" strokeLinecap="round">
                <path d={SPLIT_SEAM_CURVES.pecLeft} clipPath={`url(#${clipIds.pecLeft})`} />
                <path d={SPLIT_SEAM_CURVES.pecRight} clipPath={`url(#${clipIds.pecRight})`} />
                <path d={SPLIT_SEAM_CURVES.deltLeft} clipPath={`url(#${clipIds.deltLeft})`} />
                <path d={SPLIT_SEAM_CURVES.deltRight} clipPath={`url(#${clipIds.deltRight})`} />
                <path d={SPLIT_SEAM_CURVES.rhomboidLeft} clipPath={`url(#${clipIds.trapLeft})`} />
                <path d={SPLIT_SEAM_CURVES.rhomboidRight} clipPath={`url(#${clipIds.trapRight})`} />
              </g>

              {/* Refined contour lift on hovered/focused muscle (below ink layer) */}
              {hoveredMuscle && (
                <g className="pointer-events-none">{renderSplitHoverRing(hoveredMuscle)}</g>
              )}

              {/* Layer 3: Crisp reference ink line-art ON TOP
                  Light: multiply (ink black lines over warm archival paper)
                  Dark:  invert(1) + screen (muted ivory lines over dark charcoal) */}
              <image
                href="./assets/muscle-map-ref.png"
                x="0"
                y="0"
                width="612"
                height="612"
                preserveAspectRatio="xMidYMid meet"
                style={
                  isLight
                    ? { mixBlendMode: 'multiply', opacity: 0.92 }
                    : { filter: 'invert(1)', mixBlendMode: 'screen', opacity: 0.84 }
                }
                className="pointer-events-none"
              />
            </svg>
          </div>
        </div>

        {/* Right Panel on Desktop: Ranked Stimulus Breakdown + Intensity Scale */}
        <aside className="hidden lg:flex flex-col justify-between gap-4 p-3.5 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]">
          <div className="space-y-2.5 min-h-0 flex-1">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              <span>Top Muscles</span>
              <span className="text-[var(--color-text-subtle)] font-semibold normal-case tracking-normal">
                {metric === 'weightedSets' ? 'sets' : 'pts'}
              </span>
            </div>

            {sortedByMetric.length === 0 ? (
              <p className="text-[11px] text-[var(--color-text-subtle)] py-4">
                Log working sets to rank muscle output.
              </p>
            ) : (
              <div className="space-y-1.5">
                {sortedByMetric.slice(0, 12).map((item) => {
                  const rawRatio = maxVal > 0 ? item[metric] / maxVal : 0;
                  const isActive =
                    hoveredMuscle === item.muscle || selectedMuscle === item.muscle;
                  return (
                    <button
                      key={item.muscle}
                      type="button"
                      onMouseEnter={() => setHoveredMuscle(item.muscle)}
                      onMouseLeave={() => setHoveredMuscle(null)}
                      onFocus={() => setHoveredMuscle(item.muscle)}
                      onBlur={() => setHoveredMuscle(null)}
                      onClick={() => setSelectedMuscle(item.muscle)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-xl border transition-colors space-y-1 ${
                        isActive
                          ? 'bg-[var(--color-surface)] border-[var(--color-text)]'
                          : 'bg-[var(--color-surface)]/55 border-transparent hover:border-[var(--color-border)] hover:bg-[var(--color-surface)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="flex items-center gap-1.5 min-w-0 font-semibold text-[var(--color-text)]">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-[var(--color-border)] shrink-0"
                            style={{ backgroundColor: getSwatchColor(rawRatio, isLight) }}
                          />
                          <span className="truncate">{item.muscle}</span>
                        </span>
                        <span className="tabular-nums font-bold text-[var(--color-text-muted)] shrink-0">
                          {formatCompactMetric(item[metric])}
                        </span>
                      </div>
                      <div className="h-1 w-full rounded-full bg-[var(--color-surface-sunken)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--color-text)]"
                          style={{ width: `${Math.max(4, Math.round(rawRatio * 100))}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Theme-synced 6-stop legend inside desktop sidebar */}
          <div className="pt-2.5 border-t border-[var(--color-border)]/80 space-y-1.5">
            <div
              className="h-2 w-full rounded-full border border-[var(--color-border)]"
              style={{ background: legendGradient }}
            />
            <div className="flex items-center justify-between text-[11px] text-[var(--color-text-subtle)] tabular-nums">
              <span>No load</span>
              <span>Peak{maxVal > 0 ? ` (${formatCompactMetric(maxVal)})` : ''}</span>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile / Tablet Legend + Wrapping Muscle Chips */}
      <div className="lg:hidden space-y-3 pb-1">
        <div className="flex items-center justify-center gap-2.5 text-[11px] text-[var(--color-text-subtle)]">
          <span className="font-medium">No load</span>
          <div
            className="h-2.5 w-40 sm:w-48 rounded-full border border-[var(--color-border)]"
            style={{ background: legendGradient }}
          />
          <span className="font-medium tabular-nums">
            Peak{maxVal > 0 ? ` (${formatCompactMetric(maxVal)})` : ''}
          </span>
        </div>

        {sortedByMetric.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--color-border-subtle)]/80">
            {sortedByMetric.slice(0, 12).map((item) => {
              const rawRatio = maxVal > 0 ? item[metric] / maxVal : 0;
              const isActive = hoveredMuscle === item.muscle || selectedMuscle === item.muscle;
              return (
                <button
                  key={item.muscle}
                  type="button"
                  onMouseEnter={() => setHoveredMuscle(item.muscle)}
                  onMouseLeave={() => setHoveredMuscle(null)}
                  onFocus={() => setHoveredMuscle(item.muscle)}
                  onBlur={() => setHoveredMuscle(null)}
                  onClick={() => setSelectedMuscle(item.muscle)}
                  className={`px-2.5 py-1 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    isActive
                      ? 'bg-[var(--color-surface-raised)] border-[var(--color-text)] text-[var(--color-text)]'
                      : 'bg-[var(--color-surface-sunken)] border-[var(--color-border)] hover:border-[var(--color-text-muted)] text-[var(--color-text)]'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-[var(--color-border)] shrink-0"
                    style={{ backgroundColor: getSwatchColor(rawRatio, isLight) }}
                  />
                  <span>{item.muscle}</span>
                  <span className="text-[var(--color-text-subtle)] tabular-nums">
                    {formatCompactMetric(item[metric])}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Click-to-Inspect Muscle Progression Modal */}
      {selectedMuscle && (
        <MuscleProgressModal
          muscle={selectedMuscle}
          summary={selectedSummary}
          ratio={selectedRatio}
          grandTotal={grandTotal}
          trend={selectedTrend}
          contributions={selectedContribs}
          isLight={isLight}
          onClose={() => setSelectedMuscle(null)}
        />
      )}
    </section>
  );
}

function MuscleProgressModal({
  muscle,
  summary,
  ratio,
  grandTotal,
  trend,
  contributions,
  isLight,
  onClose,
}: {
  muscle: AnatomicalMuscle;
  summary?: MuscleOutputSummary;
  ratio: number;
  grandTotal: number;
  trend: MuscleOutputTrendPoint[];
  contributions: MuscleExerciseContribution[];
  isLight: boolean;
  onClose: () => void;
}) {
  useBodyScrollLock(true);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const sharePct =
    summary && grandTotal > 0 ? ((summary.totalOutput / grandTotal) * 100).toFixed(1) : '0.0';
  const totalContribOutput = contributions.reduce((sum, c) => sum + c.output, 0);
  const peakPct = Math.round(ratio * 100);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`${muscle} progression`}
      onClick={onClose}
    >
      <div
        className="bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              Muscle Output Progression
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h4 className="text-lg font-black tracking-tight text-[var(--color-text)]">
                {MUSCLE_DESCRIPTIONS[muscle] || muscle}
              </h4>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[11px] font-semibold text-[var(--color-text-muted)] tabular-nums">
                <span
                  className="w-2 h-2 rounded-full border border-[var(--color-border)]"
                  style={{ backgroundColor: getSwatchColor(ratio, isLight) }}
                />
                {peakPct}% of peak
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close muscle progression modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-text-muted)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary KPI Row */}
        <div className="grid grid-cols-3 gap-2">
          <div className="p-3 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] space-y-0.5">
            <div className="text-[11px] text-[var(--color-text-subtle)]">Total Output</div>
            <div className="text-base font-black text-[var(--color-text)] tabular-nums">
              {summary ? summary.totalOutput.toLocaleString() : '0'}
            </div>
            <div className="text-[11px] text-[var(--color-text-subtle)] tabular-nums">
              {summary ? `${summary.sessionCount} sessions` : '0 sessions'}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] space-y-0.5">
            <div className="text-[11px] text-[var(--color-text-subtle)]">Weighted Sets</div>
            <div className="text-base font-black text-[var(--color-text)] tabular-nums">
              {summary ? summary.weightedSets.toFixed(1) : '0.0'}
            </div>
            <div className="text-[11px] text-[var(--color-text-subtle)] tabular-nums">
              {summary ? `Avg ${summary.avgOutputPerSession.toLocaleString()}` : 'Avg 0'}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] space-y-0.5">
            <div className="text-[11px] text-[var(--color-text-subtle)]">Plan Share</div>
            <div className="text-base font-black text-[var(--color-text)] tabular-nums">
              {sharePct}%
            </div>
            <div className="text-[11px] text-[var(--color-text-subtle)]">of total load</div>
          </div>
        </div>

        {/* Session Progression TrendChart with explicit unit context */}
        <div className="p-3 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              Session Trend
            </span>
            <span className="text-[11px] font-medium text-[var(--color-text-subtle)] tabular-nums">
              pts / session
            </span>
          </div>
          <TrendChart
            title={`${muscle.replace(/[^a-zA-Z0-9\s]/g, ' ')} output trend`}
            data={trend.map((pt) => ({
              xLabel: pt.xLabel,
              primaryValue: pt.outputScore,
              unit: 'pts',
            }))}
            primaryLabel="Output"
            emptyMessage="Log at least 2 sessions targeting this muscle to see progression."
            height={185}
          />
        </div>

        {/* Contributing Exercises with Visual % Share Bars */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              Contributing Exercises
            </div>
            <span className="text-[11px] text-[var(--color-text-subtle)]">
              % share of stimulus
            </span>
          </div>

          {contributions.length === 0 ? (
            <p className="text-xs text-[var(--color-text-subtle)] py-2">
              No logged working sets contributed to {muscle} in this range.
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border)] rounded-2xl border border-[var(--color-border)] overflow-hidden bg-[var(--color-surface)]">
              {contributions.map((c) => {
                const contribShare =
                  totalContribOutput > 0 ? (c.output / totalContribOutput) * 100 : 0;
                return (
                  <div key={c.exerciseName} className="px-3.5 py-2.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--color-text)] truncate">
                        {c.exerciseName}
                      </span>
                      <span className="font-bold text-[var(--color-text)] tabular-nums shrink-0">
                        {c.output.toLocaleString()} pts
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--color-surface-sunken)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--color-text)] transition-[width] duration-300"
                        style={{ width: `${Math.max(2, Math.min(100, contribShare))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--color-text-subtle)] tabular-nums">
                      <span>{c.recruitmentPct}% recruitment weight</span>
                      <span>{contribShare.toFixed(1)}% of muscle load</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
