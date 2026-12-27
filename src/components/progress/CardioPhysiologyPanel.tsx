import { useMemo, useState } from 'react';
import { Activity, HeartPulse, Info, TrendingDown } from 'lucide-react';
import type { CardioSession } from '../../types';
import { estimateCardioThresholds, formatPaceSec } from '../../utils/cardioPhysiology';
import { ChartCard } from '../common/charts/ChartCard';
import { TrendChart } from '../common/TrendChart';

interface CardioPhysiologyPanelProps {
  sessions: CardioSession[];
  modality: string;
  isImperial: boolean;
}

const ZONE_META: Record<1 | 2 | 3 | 4 | 5, { name: string; color: string }> = {
  1: { name: 'Z1 Recovery', color: 'var(--color-text-subtle)' },
  2: { name: 'Z2 Aerobic', color: 'var(--color-success)' },
  3: { name: 'Z3 Tempo', color: 'var(--color-warning)' },
  4: { name: 'Z4 Threshold', color: 'var(--color-accent)' },
  5: { name: 'Z5 VO2max', color: 'var(--color-danger)' },
};

function formatDurationCompact(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

function formatPaceOrSpeed(
  paceSecPerKm: number | undefined,
  speedKmh: number | undefined,
  modality: string,
  isImperial: boolean
): string {
  if (modality === 'cycling') {
    if (!speedKmh || speedKmh <= 0) return '--';
    return `${(isImperial ? speedKmh * 0.621371 : speedKmh).toFixed(1)} ${isImperial ? 'mph' : 'km/h'}`;
  }
  if (!paceSecPerKm || paceSecPerKm <= 0) return '--';
  const adjusted = isImperial ? paceSecPerKm * 1.60934 : paceSecPerKm;
  return `${formatPaceSec(adjusted)}/${isImperial ? 'mi' : 'km'}`;
}

function ConfidenceBadge({ level, title }: { level: 'high' | 'medium' | 'low'; title?: string }) {
  const styles =
    level === 'high'
      ? 'bg-[var(--color-success-soft)] text-[var(--color-success)] border-[var(--color-success)]/30'
      : level === 'medium'
        ? 'bg-[var(--color-surface-raised)] text-[var(--color-text)] border-[var(--color-border)]'
        : 'bg-[var(--color-surface-sunken)] text-[var(--color-text-subtle)] border-[var(--color-border)]';
  return (
    <span
      title={title}
      className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full border shrink-0 ${styles}`}
    >
      {level === 'high' ? 'High' : level === 'medium' ? 'Med' : 'Est'}
    </span>
  );
}

function hrrSourceLabel(source: string): string {
  switch (source) {
    case 'fit_event':
      return 'Garmin 2-min Recovery HR';
    case 'fit_cooldown':
      return '.FIT 1 Hz cooldown';
    case 'interval_rest':
      return 'Interval rest laps';
    default:
      return '24/7 ~2-min HR stream';
  }
}

export function CardioPhysiologyPanel({ sessions, modality, isImperial }: CardioPhysiologyPanelProps) {
  const [hrrChartMode, setHrrChartMode] = useState<'drop' | 'baseline'>('drop');

  const summary = useMemo(
    () => estimateCardioThresholds(sessions, { modality }),
    [sessions, modality]
  );

  const { zoneAggregates, totalZoneSeconds, lt1, lt2, hrrSummary, decouplingTrend, z2PaceTrend } = summary;
  const hasAnyData =
    totalZoneSeconds > 0 || lt1 !== null || lt2 !== null || hrrSummary.totalCount > 0 || decouplingTrend.length > 0;

  if (!hasAnyData) {
    return (
      <section className="p-4 sm:p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-2 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HeartPulse className="w-4 h-4 text-[var(--color-accent)]" />
            <h3 className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
              Physiology · Zones, LT1/LT2 & HR Recovery
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-[var(--color-text-subtle)]">Awaiting .FIT sync</span>
        </div>
        <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
          Your next Garmin Personal API sync automatically downloads raw <code className="text-[11px]">.FIT</code>{' '}
          activity telemetry and 24/7 HR streams to compute <strong>Pace @ Z1–Z5</strong>, estimated{' '}
          <strong>LT1 / LT2</strong>, <strong>Aerobic Decoupling (Pa:Hr)</strong>, and{' '}
          <strong>post-exercise Heart Rate Recovery (HRR)</strong>.
        </p>
        <p className="text-[11px] text-[var(--color-text-subtle)] flex items-start gap-1.5">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Tip: stand or walk calmly for 1–2 min after stopping a run/workout before saving for high-precision 1 Hz
            HRR60/HRR120 readings.
          </span>
        </p>
      </section>
    );
  }

  const latestHrr = hrrSummary.latest;
  const latestDropLabel =
    latestHrr?.hrr60Bpm !== undefined
      ? `-${latestHrr.hrr60Bpm} bpm`
      : latestHrr?.hrr120Bpm !== undefined
        ? `-${latestHrr.hrr120Bpm} bpm`
        : '--';
  const latestDropTag =
    latestHrr?.hrr60Bpm !== undefined ? 'HRR 1m' : latestHrr?.hrr120Bpm !== undefined ? 'HRR 2m' : 'HRR';

  const hrrTrendData =
    hrrChartMode === 'drop'
      ? hrrSummary.trend
          .filter((p) => p.hrr120Bpm !== undefined || p.hrr60Bpm !== undefined)
          .map((p) => ({
            xLabel: p.label,
            primaryValue: p.hrr60Bpm ?? p.hrr120Bpm!,
            unit: 'bpm drop',
          }))
      : hrrSummary.trend
          .filter((p) => typeof p.minutesToBaseline === 'number')
          .map((p) => ({
            xLabel: p.label,
            primaryValue: p.minutesToBaseline!,
            unit: 'min',
          }));

  const decouplingData = decouplingTrend.map((d) => ({
    xLabel: d.xLabel,
    primaryValue: d.decouplingPct,
    unit: '%',
  }));

  const z2SpeedData = z2PaceTrend.map((p) => {
    const speedKmh = 3600 / p.paceSecPerKm;
    return {
      xLabel: p.xLabel,
      primaryValue: Number((isImperial ? speedKmh * 0.621371 : speedKmh).toFixed(2)),
      unit: isImperial ? 'mph' : 'km/h',
    };
  });

  return (
    <div className="space-y-4">
      {/* Thresholds & HR Recovery KPI Strip */}
      <section className="p-4 sm:p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <HeartPulse className="w-4 h-4 text-[var(--color-accent)]" />
            <span className="text-xs uppercase font-bold tracking-wider text-[var(--color-text-muted)]">
              Thresholds & Autonomic Recovery
            </span>
          </div>
          <span className="text-[11px] font-semibold text-[var(--color-text-subtle)] tabular-nums">
            {summary.enrichedSessionCount} enriched session{summary.enrichedSessionCount === 1 ? '' : 's'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {/* LT1 */}
          <div className="bg-[var(--color-surface-sunken)] p-3.5 rounded-2xl border border-[var(--color-border)] space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] uppercase font-bold text-[var(--color-text-subtle)]">
                LT1 · Aerobic
              </span>
              {lt1 && <ConfidenceBadge level={lt1.confidence} title={lt1.method} />}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-base font-black text-[var(--color-text)] tabular-nums">
                {lt1?.hrBpm ? `${lt1.hrBpm} bpm` : '--'}
              </span>
              <span className="text-xs font-semibold text-[var(--color-text-muted)] tabular-nums">
                {formatPaceOrSpeed(lt1?.paceSecPerKm, lt1?.speedKmh, modality, isImperial)}
              </span>
            </div>
            <p className="text-[10px] text-[var(--color-text-subtle)] leading-snug truncate" title={lt1?.method}>
              {lt1 ? lt1.method : 'Needs steady run ≥ 28m with HR'}
            </p>
          </div>

          {/* LT2 */}
          <div className="bg-[var(--color-surface-sunken)] p-3.5 rounded-2xl border border-[var(--color-border)] space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] uppercase font-bold text-[var(--color-text-subtle)]">
                LT2 · Threshold
              </span>
              {lt2 && <ConfidenceBadge level={lt2.confidence} title={lt2.method} />}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-base font-black text-[var(--color-text)] tabular-nums">
                {lt2?.hrBpm ? `${lt2.hrBpm} bpm` : '--'}
              </span>
              <span className="text-xs font-semibold text-[var(--color-text-muted)] tabular-nums">
                {formatPaceOrSpeed(lt2?.paceSecPerKm, lt2?.speedKmh, modality, isImperial)}
              </span>
            </div>
            <p className="text-[10px] text-[var(--color-text-subtle)] leading-snug truncate" title={lt2?.method}>
              {lt2 ? lt2.method : 'Needs sustained 20–30m effort'}
            </p>
          </div>

          {/* HR Recovery */}
          <div className="bg-[var(--color-surface-sunken)] p-3.5 rounded-2xl border border-[var(--color-border)] space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] uppercase font-bold text-[var(--color-text-subtle)] flex items-center gap-1">
                <TrendingDown className="w-3 h-3 text-[var(--color-accent)]" />
                {latestDropTag}
              </span>
              {latestHrr && (
                <ConfidenceBadge
                  level={latestHrr.confidence}
                  title={hrrSourceLabel(latestHrr.source)}
                />
              )}
            </div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-base font-black text-[var(--color-text)] tabular-nums">
                {latestDropLabel}
              </span>
              {latestHrr?.recoveryRateBpmPerMin !== undefined && (
                <span className="text-xs font-semibold text-[var(--color-text-muted)] tabular-nums">
                  {latestHrr.recoveryRateBpmPerMin} bpm/m
                </span>
              )}
            </div>
            <p className="text-[10px] text-[var(--color-text-subtle)] leading-snug tabular-nums">
              {latestHrr
                ? [
                    latestHrr.minutesToBaseline !== undefined
                      ? `Baseline in ~${latestHrr.minutesToBaseline}m`
                      : null,
                    hrrSummary.avgRateBpmPerMin !== undefined
                      ? `Avg ${hrrSummary.avgRateBpmPerMin} bpm/m`
                      : null,
                    hrrSourceLabel(latestHrr.source),
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : 'No post-exercise HR drop recorded yet'}
            </p>
          </div>
        </div>
      </section>

      {/* Pace & Time by Heart Rate Zone */}
      {totalZoneSeconds > 0 && (
        <ChartCard
          title="Pace by Heart Rate Zone (Z1–Z5)"
          subtitle={`Total tracked time: ${formatDurationCompact(totalZoneSeconds)} · Moving steady samples`}
        >
          {() => (
            <div className="space-y-2.5 pt-1">
              {/* Proportional stacked distribution bar */}
              <div className="h-3 w-full rounded-full overflow-hidden flex bg-[var(--color-surface-sunken)] border border-[var(--color-border)]/70">
                {zoneAggregates.map((z) =>
                  z.pctOfTotal > 0 ? (
                    <div
                      key={z.zone}
                      style={{
                        width: `${z.pctOfTotal}%`,
                        backgroundColor: ZONE_META[z.zone].color,
                      }}
                      title={`${ZONE_META[z.zone].name}: ${z.pctOfTotal}%`}
                    />
                  ) : null
                )}
              </div>

              <div className="divide-y divide-[var(--color-border)]/60">
                {zoneAggregates.map((z) => (
                  <div
                    key={z.zone}
                    className="py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: ZONE_META[z.zone].color }}
                      />
                      <div className="min-w-0">
                        <span className="font-bold text-[var(--color-text)] block leading-tight">
                          {ZONE_META[z.zone].name}
                        </span>
                        <span className="text-[10px] text-[var(--color-text-subtle)] tabular-nums">
                          {z.minBpm && z.maxBpm ? `${z.minBpm}–${z.maxBpm} bpm` : z.avgHrBpm ? `Avg ${z.avgHrBpm} bpm` : '--'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 tabular-nums text-right">
                      <span className="text-[11px] font-semibold text-[var(--color-text-muted)] w-12">
                        {z.totalSeconds > 0 ? formatDurationCompact(z.totalSeconds) : '--'}
                      </span>
                      <span className="text-[11px] text-[var(--color-text-subtle)] w-8">
                        {z.totalSeconds > 0 ? `${z.pctOfTotal}%` : ''}
                      </span>
                      <span className="font-bold text-[var(--color-text)] w-20">
                        {formatPaceOrSpeed(z.avgPaceSecPerKm, z.avgSpeedKmh, modality, isImperial)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </ChartCard>
      )}

      {/* Physiology Trend Charts Grid */}
      {(hrrTrendData.length >= 2 || decouplingData.length >= 2 || z2SpeedData.length >= 2) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {hrrTrendData.length >= 2 && (
            <ChartCard
              title="HR Recovery Trend"
              subtitle={
                hrrChartMode === 'drop'
                  ? 'Post-exercise bpm drop (higher = faster vagal reactivation)'
                  : 'Estimated minutes to return near baseline (RHR + 10 bpm)'
              }
              rightBadge={
                hrrSummary.trend.some((p) => p.minutesToBaseline !== undefined) ? (
                  <div className="flex bg-[var(--color-surface-sunken)] rounded-lg p-0.5 border border-[var(--color-border)] text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setHrrChartMode('drop')}
                      className={`px-2 py-0.5 rounded-md ${
                        hrrChartMode === 'drop'
                          ? 'bg-[var(--color-surface-raised)] text-[var(--color-accent)]'
                          : 'text-[var(--color-text-subtle)]'
                      }`}
                    >
                      bpm
                    </button>
                    <button
                      type="button"
                      onClick={() => setHrrChartMode('baseline')}
                      className={`px-2 py-0.5 rounded-md ${
                        hrrChartMode === 'baseline'
                          ? 'bg-[var(--color-surface-raised)] text-[var(--color-accent)]'
                          : 'text-[var(--color-text-subtle)]'
                      }`}
                    >
                      min→base
                    </button>
                  </div>
                ) : undefined
              }
            >
              {(expanded) => (
                <TrendChart
                  title="Heart Rate Recovery"
                  data={hrrTrendData}
                  primaryLabel={hrrChartMode === 'drop' ? 'HR Drop' : 'Time to Baseline'}
                  emptyMessage="Sync at least 2 sessions with post-exercise HR data."
                  height={expanded ? 320 : 165}
                  expanded={expanded}
                />
              )}
            </ChartCard>
          )}

          {decouplingData.length >= 2 && (
            <ChartCard
              title="Aerobic Decoupling (Pa:Hr)"
              subtitle="Cardiac drift between 1st & 2nd half (≤ 5% = LT1 base)"
              rightBadge={
                <span className="text-[10px] font-semibold text-[var(--color-text-subtle)] flex items-center gap-1">
                  <Activity className="w-3 h-3" /> ≤5% target
                </span>
              }
            >
              {(expanded) => (
                <TrendChart
                  title="Aerobic Decoupling"
                  data={decouplingData}
                  primaryLabel="Drift"
                  emptyMessage="Sync at least 2 runs ≥ 24 min to compute Pa:Hr drift."
                  height={expanded ? 320 : 165}
                  expanded={expanded}
                />
              )}
            </ChartCard>
          )}

          {z2SpeedData.length >= 2 && (
            <ChartCard
              title="Zone 2 Speed Trend"
              subtitle={`Steady moving speed inside Z2 (${isImperial ? 'mph' : 'km/h'} — higher = fitter)`}
            >
              {(expanded) => (
                <TrendChart
                  title="Zone 2 Speed"
                  data={z2SpeedData}
                  primaryLabel="Z2 Speed"
                  emptyMessage="Log at least 2 sessions with ≥ 5 min in Zone 2."
                  height={expanded ? 320 : 165}
                  expanded={expanded}
                />
              )}
            </ChartCard>
          )}
        </div>
      )}
    </div>
  );
}
