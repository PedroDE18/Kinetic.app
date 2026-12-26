import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  AnatomicalMuscle,
  MuscleExerciseContribution,
  MuscleOutputSummary,
  MuscleOutputTrendPoint,
} from '../../utils/muscleScore';
import { TrendChart } from '../common/TrendChart';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';

type MetricMode = 'totalOutput' | 'avgOutputPerSession' | 'weightedSets';

interface AnatomicalBodyMapProps {
  ranked: MuscleOutputSummary[];
  trendsByMuscle: Partial<Record<AnatomicalMuscle, MuscleOutputTrendPoint[]>>;
  contributionsByMuscle: Partial<Record<AnatomicalMuscle, MuscleExerciseContribution[]>>;
}

interface MuscleOverlay {
  muscle: AnatomicalMuscle;
  label: string;
  paths: string[];
}

/**
 * Calibrated clickable overlays aligned to public/assets/muscle-map-ref.png (612x612).
 * Front figure center x=174 (y=28..582). Back figure center x=438 (offset +264px).
 * Rendered with mix-blend-multiply so the crisp anatomical line art always shines through.
 */
const OVERLAY_REGIONS: MuscleOverlay[] = [
  // ================= FRONT (center x = 174) =================
  {
    muscle: 'Trapezius',
    label: 'Trapezius (Upper)',
    paths: [
      'M138,118 L161,105 L163,122 L126,125 Z',
      'M210,118 L187,105 L185,122 L222,125 Z',
    ],
  },
  {
    muscle: 'Anterior Delts',
    label: 'Anterior Delts',
    paths: [
      'M108,125 C118,121 129,124 131,138 L124,158 C111,156 102,148 102,136 Z',
      'M240,125 C230,121 219,124 217,138 L224,158 C237,156 246,148 246,136 Z',
    ],
  },
  {
    muscle: 'Lateral Delts',
    label: 'Lateral Delts',
    paths: [
      'M98,136 C100,128 105,127 108,138 L108,166 C98,163 94,151 98,136 Z',
      'M250,136 C248,128 243,127 240,138 L240,166 C250,163 254,151 250,136 Z',
    ],
  },
  {
    muscle: 'Upper Pec',
    label: 'Upper Pec',
    paths: [
      'M131,130 L172,134 L172,150 L127,149 Z',
      'M217,130 L176,134 L176,150 L221,149 Z',
    ],
  },
  {
    muscle: 'Mid/Lower Pec',
    label: 'Mid / Lower Pec',
    paths: [
      'M126,151 L172,151 L172,179 C150,183 130,178 124,167 Z',
      'M222,151 L176,151 L176,179 C198,183 218,178 224,167 Z',
    ],
  },
  {
    muscle: 'Serratus Anterior',
    label: 'Serratus Anterior',
    paths: [
      'M125,176 L138,183 L137,212 L125,204 Z',
      'M223,176 L210,183 L211,212 L223,204 Z',
    ],
  },
  {
    muscle: 'Biceps',
    label: 'Biceps',
    paths: [
      'M96,166 C109,163 118,170 119,186 L112,219 C100,221 92,213 92,196 Z',
      'M252,166 C239,163 230,170 229,186 L236,219 C248,221 256,213 256,196 Z',
    ],
  },
  {
    muscle: 'Brachialis',
    label: 'Brachialis',
    paths: [
      'M89,192 L95,193 L98,224 L90,222 Z',
      'M259,192 L253,193 L250,224 L258,222 Z',
    ],
  },
  {
    muscle: 'Brachioradialis',
    label: 'Forearms / Brachioradialis',
    paths: [
      'M84,225 C94,222 104,225 107,238 L94,295 C83,296 76,290 77,276 Z',
      'M264,225 C254,222 244,225 241,238 L254,295 C265,296 272,290 271,276 Z',
    ],
  },
  {
    muscle: 'Rectus Abdominis',
    label: 'Rectus Abdominis',
    paths: [
      'M150,183 L198,183 L197,208 L151,208 Z',
      'M151,210 L197,210 L196,236 L152,236 Z',
      'M152,239 L196,239 L192,277 L156,277 Z',
    ],
  },
  {
    muscle: 'Obliques',
    label: 'Obliques',
    paths: [
      'M131,191 L149,188 L150,264 L129,254 C126,234 127,211 131,191 Z',
      'M217,191 L199,188 L198,264 L219,254 C222,234 221,211 217,191 Z',
    ],
  },
  {
    muscle: 'Iliopsoas',
    label: 'Hip Flexors (Iliopsoas)',
    paths: [
      'M136,272 L156,282 L150,312 L132,300 Z',
      'M212,272 L192,282 L198,312 L216,300 Z',
    ],
  },
  {
    muscle: 'TFL',
    label: 'TFL',
    paths: [
      'M122,278 L134,284 L132,318 L120,310 Z',
      'M226,278 L214,284 L216,318 L228,310 Z',
    ],
  },
  {
    muscle: 'Quadriceps',
    label: 'Quadriceps',
    paths: [
      'M120,308 C136,304 152,312 162,332 L156,416 C142,424 128,420 123,402 C117,372 117,338 120,308 Z',
      'M228,308 C212,304 196,312 186,332 L192,416 C206,424 220,420 225,402 C231,372 231,338 228,308 Z',
    ],
  },
  {
    muscle: 'Adductors',
    label: 'Adductors',
    paths: [
      'M154,306 L172,306 L163,372 L151,354 Z',
      'M194,306 L176,306 L185,372 L197,354 Z',
    ],
  },
  {
    muscle: 'Gastrocnemius',
    label: 'Calves (Front)',
    paths: [
      'M123,440 C133,435 144,442 146,462 L139,518 C130,520 124,510 122,492 Z',
      'M225,440 C215,435 204,442 202,462 L209,518 C218,520 224,510 226,492 Z',
    ],
  },

  // ================= BACK (center x = 438, offset +264) =================
  {
    muscle: 'Trapezius',
    label: 'Trapezius (Upper / Mid / Lower)',
    paths: ['M422,94 L454,94 L478,125 L438,214 L398,125 Z'],
  },
  {
    muscle: 'Posterior Delts',
    label: 'Posterior Delts',
    paths: [
      'M369,129 C381,120 397,123 402,138 L394,160 C379,163 367,154 366,141 Z',
      'M507,129 C495,120 479,123 474,138 L482,160 C497,163 509,154 510,141 Z',
    ],
  },
  {
    muscle: 'Rotator Cuff',
    label: 'Rotator Cuff (Infra / Supra)',
    paths: [
      'M395,140 L418,139 L415,169 L392,166 Z',
      'M481,140 L458,139 L461,169 L484,166 Z',
    ],
  },
  {
    muscle: 'Rhomboids',
    label: 'Rhomboids',
    paths: [
      'M418,142 L436,152 L436,192 L414,180 Z',
      'M458,142 L440,152 L440,192 L462,180 Z',
    ],
  },
  {
    muscle: 'Latissimus Dorsi',
    label: 'Latissimus Dorsi & Teres',
    paths: [
      'M386,168 L416,184 L434,234 L402,248 C390,224 385,196 386,168 Z',
      'M490,168 L460,184 L442,234 L474,248 C486,224 491,196 490,168 Z',
    ],
  },
  {
    muscle: 'Triceps',
    label: 'Triceps',
    paths: [
      'M359,168 C372,164 382,172 383,190 L376,225 C363,227 355,216 355,198 Z',
      'M517,168 C504,164 494,172 493,190 L500,225 C513,227 521,216 521,198 Z',
    ],
  },
  {
    muscle: 'Erector Spinae',
    label: 'Erector Spinae (Lower Back)',
    paths: [
      'M416,214 L436,214 L435,282 L412,275 Z',
      'M460,214 L440,214 L441,282 L464,275 Z',
    ],
  },
  {
    muscle: 'Gluteus Medius',
    label: 'Gluteus Medius & Minimus',
    paths: [
      'M393,268 L418,266 L414,291 L390,287 Z',
      'M483,268 L458,266 L462,291 L486,287 Z',
    ],
  },
  {
    muscle: 'Gluteus Maximus',
    label: 'Gluteus Maximus',
    paths: [
      'M392,288 L436,283 L436,337 C411,346 390,335 388,313 Z',
      'M484,288 L440,283 L440,337 C465,346 486,335 488,313 Z',
    ],
  },
  {
    muscle: 'Hamstrings',
    label: 'Hamstrings',
    paths: [
      'M390,342 C407,348 424,347 431,358 L424,426 C409,432 396,426 391,412 C386,388 386,366 390,342 Z',
      'M486,342 C469,348 452,347 445,358 L452,426 C467,432 480,426 485,412 C490,388 490,366 486,342 Z',
    ],
  },
  {
    muscle: 'Gastrocnemius',
    label: 'Gastrocnemius',
    paths: [
      'M389,440 C403,434 419,438 423,456 L416,496 C401,500 390,494 388,478 Z',
      'M487,440 C473,434 457,438 453,456 L460,496 C475,500 486,494 488,478 Z',
    ],
  },
  {
    muscle: 'Soleus',
    label: 'Soleus',
    paths: [
      'M393,497 L415,496 L412,532 L396,532 Z',
      'M483,497 L461,496 L464,532 L480,532 Z',
    ],
  },
];

/**
 * Monochrome B&W overlay opacity/shade: higher muscle output renders progressively darker.
 * Used with mix-blend-mode: multiply over the reference line-art PNG so every line stays crisp.
 */
function getOverlayStyle(ratio: number, isHovered: boolean): { fill: string; opacity: number } {
  if (ratio <= 0) {
    return isHovered ? { fill: '#111111', opacity: 0.14 } : { fill: 'transparent', opacity: 0 };
  }
  const clamped = Math.max(0.12, Math.min(1, ratio));
  return {
    fill: '#111111',
    opacity: Number((0.18 + clamped * 0.72 + (isHovered ? 0.08 : 0)).toFixed(2)),
  };
}

export function AnatomicalBodyMap({
  ranked,
  trendsByMuscle,
  contributionsByMuscle,
}: AnatomicalBodyMapProps) {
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

  const hoveredSummary = hoveredMuscle ? summaryMap.get(hoveredMuscle) : undefined;
  const selectedSummary = selectedMuscle ? summaryMap.get(selectedMuscle) : undefined;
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

  return (
    <section className="p-4 sm:p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text)]">
            Muscle Output Map
          </h3>
          <p className="text-[11px] text-[var(--color-text-subtle)]">
            Darker shading = higher stimulus (% from your plan). Click any muscle for progression.
          </p>
        </div>

        <div className="inline-flex bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl p-0.5 text-[11px]">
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

      {/* Hover status readout */}
      <div className="min-h-[28px] px-3 py-1 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]/70 flex items-center justify-between text-xs">
        {hoveredMuscle ? (
          <>
            <span className="font-bold text-[var(--color-text)]">{hoveredMuscle}</span>
            <span className="tabular-nums text-[var(--color-text-muted)]">
              {hoveredSummary
                ? `${formatMetric(hoveredSummary[metric])} · ${hoveredSummary.sessionCount} sess`
                : 'No stimulus in range'}
            </span>
          </>
        ) : (
          <span className="text-[11px] text-[var(--color-text-subtle)]">
            Hover or tap any muscle region to inspect {metricLabel.toLowerCase()}
          </span>
        )}
      </div>

      {/* Crisp B&W Reference Anatomy PNG + Multiply Monochrome Overlays */}
      <div className="bg-white border border-neutral-200 rounded-2xl p-2 sm:p-4 flex flex-col items-center">
        <div className="grid grid-cols-2 w-full max-w-[520px] text-center text-[11px] font-bold uppercase tracking-widest text-neutral-500 mb-1">
          <span>Front</span>
          <span>Back</span>
        </div>
        <svg
          viewBox="0 0 612 612"
          className="w-full max-w-[520px] h-auto select-none"
          role="img"
          aria-label="Front and back anatomical muscle output map"
        >
          {/* Base crisp line-art reference */}
          <image
            href="./assets/muscle-map-ref.png"
            x="0"
            y="0"
            width="612"
            height="612"
            preserveAspectRatio="xMidYMid meet"
          />

          {/* Interactive monochrome muscle overlays blended with multiply */}
          <g style={{ mixBlendMode: 'multiply' }}>
            {OVERLAY_REGIONS.map((region, idx) => {
              const val = valueMap.get(region.muscle) || 0;
              const ratio = maxVal > 0 ? val / maxVal : 0;
              const isHovered = hoveredMuscle === region.muscle;
              const style = getOverlayStyle(ratio, isHovered);

              return (
                <g
                  key={`${region.muscle}-${idx}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${region.label}: ${val > 0 ? Math.round(val).toLocaleString() : '0'}`}
                  onMouseEnter={() => setHoveredMuscle(region.muscle)}
                  onMouseLeave={() => setHoveredMuscle(null)}
                  onFocus={() => setHoveredMuscle(region.muscle)}
                  onBlur={() => setHoveredMuscle(null)}
                  onClick={() => setSelectedMuscle(region.muscle)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedMuscle(region.muscle);
                    }
                  }}
                  className="cursor-pointer outline-none"
                >
                  {region.paths.map((d, i) => (
                    <path
                      key={i}
                      d={d}
                      fill={style.fill}
                      fillOpacity={style.opacity}
                      stroke={isHovered ? '#000000' : 'transparent'}
                      strokeWidth={isHovered ? 2.2 : 0}
                      strokeLinejoin="round"
                      className="transition-all duration-150"
                    />
                  ))}
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Monochrome Intensity Legend */}
      <div className="flex items-center justify-center gap-2 text-[11px] text-[var(--color-text-subtle)]">
        <span>Low</span>
        <div
          className="h-2.5 w-32 rounded-full border border-neutral-300"
          style={{
            background: 'linear-gradient(90deg, #f4f4f4 0%, #b3b3b3 40%, #525252 75%, #111111 100%)',
          }}
        />
        <span>Peak</span>
      </div>

      {/* Accessible Top Muscles Chips */}
      {ranked.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {ranked.slice(0, 12).map((item) => {
            const pct = maxVal > 0 ? Math.round((item[metric] / maxVal) * 100) : 0;
            const lightness = Math.round(90 - (pct / 100) * 80);
            return (
              <button
                key={item.muscle}
                type="button"
                onClick={() => setSelectedMuscle(item.muscle)}
                className="px-2.5 py-1 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] hover:border-[var(--color-text)] text-[11px] font-semibold text-[var(--color-text)] inline-flex items-center gap-1.5 transition-colors"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-neutral-400 shrink-0"
                  style={{ backgroundColor: `hsl(0, 0%, ${lightness}%)` }}
                />
                <span>{item.muscle}</span>
                <span className="text-[var(--color-text-subtle)] tabular-nums">
                  {metric === 'weightedSets' ? item.weightedSets : Math.round(item[metric]).toLocaleString()}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Click-to-Inspect Muscle Progression Popup */}
      {selectedMuscle && (
        <MuscleProgressModal
          muscle={selectedMuscle}
          summary={selectedSummary}
          grandTotal={grandTotal}
          trend={selectedTrend}
          contributions={selectedContribs}
          onClose={() => setSelectedMuscle(null)}
        />
      )}
    </section>
  );
}

function MuscleProgressModal({
  muscle,
  summary,
  grandTotal,
  trend,
  contributions,
  onClose,
}: {
  muscle: AnatomicalMuscle;
  summary?: MuscleOutputSummary;
  grandTotal: number;
  trend: MuscleOutputTrendPoint[];
  contributions: MuscleExerciseContribution[];
  onClose: () => void;
}) {
  useBodyScrollLock(true);
  const sharePct =
    summary && grandTotal > 0 ? ((summary.totalOutput / grandTotal) * 100).toFixed(1) : '0.0';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`${muscle} progression`}
      onClick={onClose}
    >
      <div
        className="bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              Muscle Output Progression
            </div>
            <h4 className="text-lg font-black text-[var(--color-text)]">{muscle}</h4>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close muscle progression modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-3 gap-2">
          <div className="p-3 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]">
            <div className="text-[11px] text-[var(--color-text-subtle)]">Total Output</div>
            <div className="text-base font-black text-[var(--color-text)] tabular-nums">
              {summary ? summary.totalOutput.toLocaleString() : '0'}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]">
            <div className="text-[11px] text-[var(--color-text-subtle)]">Weighted Sets</div>
            <div className="text-base font-black text-[var(--color-text)] tabular-nums">
              {summary ? summary.weightedSets : '0'}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]">
            <div className="text-[11px] text-[var(--color-text-subtle)]">Share</div>
            <div className="text-base font-black text-[var(--color-text)] tabular-nums">
              {sharePct}%
            </div>
          </div>
        </div>

        {/* TrendChart */}
        <div className="p-3 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)]">
          <TrendChart
            title={`${muscle} output trend`}
            data={trend.map((pt) => ({
              xLabel: pt.xLabel,
              primaryValue: pt.outputScore,
              unit: 'pts',
            }))}
            primaryLabel="Output"
            emptyMessage="Log at least 2 sessions targeting this muscle to see progression."
            height={190}
          />
        </div>

        {/* Exercise Contribution Breakdown */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
            Contributing Exercises (% stimulus from plan)
          </div>
          {contributions.length === 0 ? (
            <p className="text-xs text-[var(--color-text-subtle)]">
              No logged working sets contributed to {muscle} in this range.
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
              {contributions.map((c) => (
                <div
                  key={c.exerciseName}
                  className="px-3 py-2.5 bg-[var(--color-surface)] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-[var(--color-text)] truncate block">
                      {c.exerciseName}
                    </span>
                    <span className="text-[11px] text-[var(--color-text-subtle)]">
                      {c.recruitmentPct}% recruitment weight
                    </span>
                  </div>
                  <span className="font-bold text-[var(--color-text)] tabular-nums shrink-0">
                    {c.output.toLocaleString()} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
