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

interface MuscleRegion {
  muscle: AnatomicalMuscle;
  label: string;
  paths: string[];
}

const FRONT_REGIONS: MuscleRegion[] = [
  {
    muscle: 'Trapezius',
    label: 'Trapezius',
    paths: ['M69,48 L88,43 L88,53 L62,56 Z', 'M131,48 L112,43 L112,53 L138,56 Z'],
  },
  {
    muscle: 'Anterior Delts',
    label: 'Anterior Delts',
    paths: ['M53,58 C59,54 68,54 71,62 L69,75 C60,76 52,72 50,65 Z', 'M147,58 C141,54 132,54 129,62 L131,75 C140,76 148,72 150,65 Z'],
  },
  {
    muscle: 'Lateral Delts',
    label: 'Lateral Delts',
    paths: ['M44,64 C47,59 52,58 53,66 L55,83 C47,83 42,76 44,64 Z', 'M156,64 C153,59 148,58 147,66 L145,83 C153,83 158,76 156,64 Z'],
  },
  {
    muscle: 'Upper Pec',
    label: 'Upper Pec',
    paths: ['M72,58 L98,60 L98,70 L70,69 Z', 'M128,58 L102,60 L102,70 L130,69 Z'],
  },
  {
    muscle: 'Mid/Lower Pec',
    label: 'Mid / Lower Pec',
    paths: ['M70,71 L98,72 L98,90 C84,91 73,88 68,82 Z', 'M130,71 L102,72 L102,90 C116,91 127,88 132,82 Z'],
  },
  {
    muscle: 'Serratus Anterior',
    label: 'Serratus Anterior',
    paths: ['M65,86 L72,89 L72,107 L64,102 Z', 'M135,86 L128,89 L128,107 L136,102 Z'],
  },
  {
    muscle: 'Biceps',
    label: 'Biceps',
    paths: ['M45,86 C54,84 61,88 62,100 L59,122 C50,124 44,118 44,106 Z', 'M155,86 C146,84 139,88 138,100 L141,122 C150,124 156,118 156,106 Z'],
  },
  {
    muscle: 'Brachialis',
    label: 'Brachialis',
    paths: ['M41,105 L46,106 L48,128 L42,127 Z', 'M159,105 L154,106 L152,128 L158,127 Z'],
  },
  {
    muscle: 'Brachioradialis',
    label: 'Forearms / Brachioradialis',
    paths: ['M38,131 C45,129 52,132 54,142 L48,176 C40,178 35,173 35,163 Z', 'M162,131 C155,129 148,132 146,142 L152,176 C160,178 165,173 165,163 Z'],
  },
  {
    muscle: 'Rectus Abdominis',
    label: 'Rectus Abdominis',
    paths: [
      'M86,93 L114,93 L114,109 L86,109 Z',
      'M86,112 L114,112 L113,128 L87,128 Z',
      'M87,131 L113,131 L111,149 L89,149 Z',
    ],
  },
  {
    muscle: 'Obliques',
    label: 'Obliques',
    paths: ['M72,96 L84,95 L86,145 L71,138 C68,124 68,108 72,96 Z', 'M128,96 L116,95 L114,145 L129,138 C132,124 132,108 128,96 Z'],
  },
  {
    muscle: 'Iliopsoas',
    label: 'Hip Flexors (Iliopsoas)',
    paths: ['M78,150 L94,152 L91,170 L76,165 Z', 'M122,150 L106,152 L109,170 L124,165 Z'],
  },
  {
    muscle: 'TFL',
    label: 'TFL',
    paths: ['M65,152 L74,154 L72,178 L62,174 Z', 'M135,152 L126,154 L128,178 L138,174 Z'],
  },
  {
    muscle: 'Quadriceps',
    label: 'Quadriceps',
    paths: [
      'M63,179 C75,174 88,177 93,190 L91,250 C81,257 68,255 64,244 C59,224 59,200 63,179 Z',
      'M137,179 C125,174 112,177 107,190 L109,250 C119,257 132,255 136,244 C141,224 141,200 137,179 Z',
    ],
  },
  {
    muscle: 'Adductors',
    label: 'Adductors',
    paths: ['M92,176 L98,176 L96,228 L89,220 Z', 'M108,176 L102,176 L104,228 L111,220 Z'],
  },
  {
    muscle: 'Gastrocnemius',
    label: 'Calves (Front / Tibialis)',
    paths: ['M67,270 C74,267 84,269 87,280 L83,318 C75,321 69,317 67,308 Z', 'M133,270 C126,267 116,269 113,280 L117,318 C125,321 131,317 133,308 Z'],
  },
];

const BACK_REGIONS: MuscleRegion[] = [
  {
    muscle: 'Trapezius',
    label: 'Trapezius (Upper / Mid / Lower)',
    paths: ['M88,43 L112,43 L127,59 L100,98 L73,59 Z'],
  },
  {
    muscle: 'Posterior Delts',
    label: 'Posterior Delts',
    paths: ['M47,62 C55,55 66,57 70,66 L66,80 C55,82 47,77 46,69 Z', 'M153,62 C145,55 134,57 130,66 L134,80 C145,82 153,77 154,69 Z'],
  },
  {
    muscle: 'Rotator Cuff',
    label: 'Rotator Cuff (Infra/Supra)',
    paths: ['M66,68 L77,67 L78,84 L67,83 Z', 'M134,68 L123,67 L122,84 L133,83 Z'],
  },
  {
    muscle: 'Rhomboids',
    label: 'Rhomboids',
    paths: ['M80,68 L98,74 L98,96 L79,90 Z', 'M120,68 L102,74 L102,96 L121,90 Z'],
  },
  {
    muscle: 'Latissimus Dorsi',
    label: 'Latissimus Dorsi & Teres',
    paths: ['M63,84 L82,92 L95,126 L75,132 C66,118 62,102 63,84 Z', 'M137,84 L118,92 L105,126 L125,132 C134,118 138,102 137,84 Z'],
  },
  {
    muscle: 'Triceps',
    label: 'Triceps',
    paths: ['M44,86 C53,84 61,88 61,103 L57,126 C48,128 43,121 43,108 Z', 'M156,86 C147,84 139,88 139,103 L143,126 C152,128 157,121 157,108 Z'],
  },
  {
    muscle: 'Erector Spinae',
    label: 'Erector Spinae',
    paths: ['M87,102 L98,102 L98,150 L85,146 Z', 'M113,102 L102,102 L102,150 L115,146 Z'],
  },
  {
    muscle: 'Gluteus Medius',
    label: 'Gluteus Medius & Minimus',
    paths: ['M66,148 L82,147 L80,164 L64,162 Z', 'M134,148 L118,147 L120,164 L136,162 Z'],
  },
  {
    muscle: 'Gluteus Maximus',
    label: 'Gluteus Maximus',
    paths: ['M66,164 L98,158 L98,191 C82,196 67,190 64,177 Z', 'M134,164 L102,158 L102,191 C118,196 133,190 136,177 Z'],
  },
  {
    muscle: 'Hamstrings',
    label: 'Hamstrings',
    paths: [
      'M64,193 C77,196 89,195 94,204 L91,252 C80,257 68,254 64,244 C60,227 60,210 64,193 Z',
      'M136,193 C123,196 111,195 106,204 L109,252 C120,257 132,254 136,244 C140,227 140,210 136,193 Z',
    ],
  },
  {
    muscle: 'Gastrocnemius',
    label: 'Gastrocnemius',
    paths: ['M65,267 C75,263 86,266 89,278 L84,300 C74,303 66,299 64,289 Z', 'M135,267 C125,263 114,266 111,278 L116,300 C126,303 134,299 136,289 Z'],
  },
  {
    muscle: 'Soleus',
    label: 'Soleus',
    paths: ['M68,302 L83,301 L81,326 L70,326 Z', 'M132,302 L117,301 L119,326 L130,326 Z'],
  },
];

/**
 * Monochrome B&W fill intensity scale: higher muscle output renders progressively darker.
 */
function getMonochromeFill(ratio: number, isHovered: boolean): string {
  if (ratio <= 0) return isHovered ? '#d4d4d0' : '#f1f0ec';
  const clamped = Math.max(0.08, Math.min(1, ratio));
  // Luminance goes from ~84% (light gray) down to ~8% (deep black)
  const lightness = Math.round(84 - clamped * 76);
  return `hsl(0, 0%, ${lightness}%)`;
}

function BodySilhouette({
  title,
  regions,
  valueMap,
  maxVal,
  hoveredMuscle,
  onHover,
  onSelect,
}: {
  title: string;
  regions: MuscleRegion[];
  valueMap: Map<AnatomicalMuscle, number>;
  maxVal: number;
  hoveredMuscle: AnatomicalMuscle | null;
  onHover: (m: AnatomicalMuscle | null) => void;
  onSelect: (m: AnatomicalMuscle) => void;
}) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-[11px] font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-1">
        {title}
      </span>
      <svg
        viewBox="0 0 200 350"
        className="w-full max-w-[195px] h-auto select-none"
        role="img"
        aria-label={`${title} anatomical muscle output map`}
      >
        {/* Clean monochrome anatomical body outline */}
        <g fill="#fafaf8" stroke="#222222" strokeWidth="1.4" strokeLinejoin="round">
          {/* Head */}
          <ellipse cx="100" cy="23" rx="14" ry="17" />
          {/* Neck */}
          <rect x="92" y="38" width="16" height="10" rx="4" />
          {/* Torso frame */}
          <path d="M62,53 C78,46 122,46 138,53 L145,78 L137,148 L138,188 L100,192 L62,188 L63,148 L55,78 Z" />
          {/* Left & Right arms */}
          <path d="M55,58 L41,105 L33,168 L41,182 L49,179 L56,125 L65,82 Z" />
          <path d="M145,58 L159,105 L167,168 L159,182 L151,179 L144,125 L135,82 Z" />
          {/* Legs */}
          <path d="M62,184 L60,248 L65,326 L70,340 L84,340 L85,325 L92,250 L98,190 Z" />
          <path d="M138,184 L140,248 L135,326 L130,340 L116,340 L115,325 L108,250 L102,190 Z" />
        </g>

        {/* Interactive muscle groups */}
        {regions.map((region) => {
          const val = valueMap.get(region.muscle) || 0;
          const ratio = maxVal > 0 ? val / maxVal : 0;
          const isHovered = hoveredMuscle === region.muscle;
          const fill = getMonochromeFill(ratio, isHovered);

          return (
            <g
              key={`${title}-${region.muscle}`}
              role="button"
              tabIndex={0}
              aria-label={`${region.label}: ${val > 0 ? Math.round(val).toLocaleString() : '0'}`}
              onMouseEnter={() => onHover(region.muscle)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(region.muscle)}
              onBlur={() => onHover(null)}
              onClick={() => onSelect(region.muscle)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(region.muscle);
                }
              }}
              className="cursor-pointer outline-none"
            >
              {region.paths.map((d, i) => (
                <path
                  key={i}
                  d={d}
                  fill={fill}
                  stroke={isHovered ? '#000000' : '#444444'}
                  strokeWidth={isHovered ? 1.8 : 0.8}
                  strokeLinejoin="round"
                  className="transition-colors duration-150"
                />
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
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
            Hover or tap a muscle region to inspect {metricLabel.toLowerCase()}
          </span>
        )}
      </div>

      {/* Monochrome Front & Back SVG Bodies */}
      <div className="grid grid-cols-2 gap-2 sm:gap-6 items-center justify-items-center bg-[#fafaf8] border border-neutral-200 rounded-2xl p-3 sm:p-5">
        <BodySilhouette
          title="Front"
          regions={FRONT_REGIONS}
          valueMap={valueMap}
          maxVal={maxVal}
          hoveredMuscle={hoveredMuscle}
          onHover={setHoveredMuscle}
          onSelect={setSelectedMuscle}
        />
        <BodySilhouette
          title="Back"
          regions={BACK_REGIONS}
          valueMap={valueMap}
          maxVal={maxVal}
          hoveredMuscle={hoveredMuscle}
          onHover={setHoveredMuscle}
          onSelect={setSelectedMuscle}
        />
      </div>

      {/* Monochrome Intensity Legend */}
      <div className="flex items-center justify-center gap-2 text-[11px] text-[var(--color-text-subtle)]">
        <span>Low</span>
        <div
          className="h-2.5 w-32 rounded-full border border-neutral-300"
          style={{
            background: 'linear-gradient(90deg, #f1f0ec 0%, #a3a3a0 45%, #3a3a3a 80%, #141414 100%)',
          }}
        />
        <span>Peak</span>
      </div>

      {/* Accessible Top Muscles Chips */}
      {ranked.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {ranked.slice(0, 12).map((item) => {
            const pct = maxVal > 0 ? Math.round((item[metric] / maxVal) * 100) : 0;
            return (
              <button
                key={item.muscle}
                type="button"
                onClick={() => setSelectedMuscle(item.muscle)}
                className="px-2.5 py-1 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] hover:border-[var(--color-text)] text-[11px] font-semibold text-[var(--color-text)] inline-flex items-center gap-1.5 transition-colors"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-neutral-400 shrink-0"
                  style={{ backgroundColor: getMonochromeFill(pct / 100, false) }}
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
