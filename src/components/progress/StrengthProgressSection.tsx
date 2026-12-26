import { useMemo, useState } from 'react';
import { Award } from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import {
  calculateGlobalVolumeHistory,
  calculateRoutineVolumeHistory,
  formatWeight,
  isSubstantiveWorkout,
} from '../../utils/engine';
import {
  buildDateCountHeatmap,
  computeExerciseE1rmSeries,
  computeMuscleGroupVolume,
  computeRecentPrs,
  filterByDateRange,
  ProgressTimeRange,
} from '../../utils/progressAnalytics';
import { AnatomicalMuscle, computeMuscleOutputAnalysis } from '../../utils/muscleScore';
import { TrendChart } from '../common/TrendChart';
import { ChartCard } from '../common/charts/ChartCard';
import { BarChart } from '../common/charts/BarChart';
import { HeatmapGrid } from '../common/charts/HeatmapGrid';

interface StrengthProgressSectionProps {
  range: ProgressTimeRange;
}

export function StrengthProgressSection({ range }: StrengthProgressSectionProps) {
  const { state } = useFitness();
  const { completedWorkouts, exercises, weights, profile } = state;

  const [selectedRoutine, setSelectedRoutine] = useState<string>('all');
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>('');
  const [selectedMuscle, setSelectedMuscle] = useState<AnatomicalMuscle | ''>('');
  const [hideZeroImports, setHideZeroImports] = useState<boolean>(true);

  const visibleWorkouts = useMemo(
    () =>
      completedWorkouts.filter(
        (w) => !w.linkedSessionId && (!hideZeroImports || isSubstantiveWorkout(w))
      ),
    [completedWorkouts, hideZeroImports]
  );

  const routineVolumeData = useMemo(
    () => calculateRoutineVolumeHistory(visibleWorkouts),
    [visibleWorkouts]
  );

  const globalVolumeData = useMemo(
    () => calculateGlobalVolumeHistory(visibleWorkouts),
    [visibleWorkouts]
  );

  const rangeGlobalCount = useMemo(
    () => filterByDateRange(globalVolumeData, (d) => d.date, range).filter((d) => d.volumeKg > 0).length,
    [globalVolumeData, range]
  );

  const availableRoutineNames = useMemo(
    () => Object.keys(routineVolumeData).filter((name) => (routineVolumeData[name]?.length || 0) > 0),
    [routineVolumeData]
  );

  const activeVolumeSeries = useMemo(() => {
    const raw =
      selectedRoutine === 'all'
        ? globalVolumeData
        : routineVolumeData[selectedRoutine] || [];
    return filterByDateRange(raw, (d) => d.date, range).filter((d) => d.volumeKg > 0);
  }, [selectedRoutine, globalVolumeData, routineVolumeData, range]);

  const totalRangeVolumeKg = useMemo(
    () => activeVolumeSeries.reduce((sum, d) => sum + d.volumeKg, 0),
    [activeVolumeSeries]
  );

  // Exercises that actually appear in completed workouts (for e1RM picker)
  const loggedExercises = useMemo(() => {
    const counts = new Map<string, { id: string; name: string; count: number }>();
    const byId = new Map(exercises.map((e) => [e.id, e]));
    for (const w of completedWorkouts) {
      for (const ex of w.exercises) {
        if (!ex.sets.some((s) => s.isCompleted && s.actualReps > 0)) continue;
        const cur = counts.get(ex.exerciseId) || {
          id: ex.exerciseId,
          name: byId.get(ex.exerciseId)?.name || ex.exerciseName || 'Exercise',
          count: 0,
        };
        cur.count += 1;
        counts.set(ex.exerciseId, cur);
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count);
  }, [completedWorkouts, exercises]);

  const activeExerciseId =
    selectedExerciseId && loggedExercises.some((e) => e.id === selectedExerciseId)
      ? selectedExerciseId
      : loggedExercises[0]?.id || '';

  const e1rmSeries = useMemo(() => {
    if (!activeExerciseId) return [];
    return computeExerciseE1rmSeries(
      completedWorkouts,
      activeExerciseId,
      exercises,
      weights,
      profile.weightKg,
      range
    );
  }, [completedWorkouts, activeExerciseId, exercises, weights, profile.weightKg, range]);

  const muscleVolume = useMemo(
    () => computeMuscleGroupVolume(completedWorkouts, exercises, weights, profile.weightKg, range),
    [completedWorkouts, exercises, weights, profile.weightKg, range]
  );

  const muscleOutput = useMemo(
    () => computeMuscleOutputAnalysis(completedWorkouts, exercises, weights, profile.weightKg, range),
    [completedWorkouts, exercises, weights, profile.weightKg, range]
  );

  const activeMuscle: AnatomicalMuscle | '' =
    selectedMuscle && muscleOutput.ranked.some((m) => m.muscle === selectedMuscle)
      ? selectedMuscle
      : muscleOutput.ranked[0]?.muscle || '';

  const activeMuscleTrend = activeMuscle ? muscleOutput.trendsByMuscle[activeMuscle] || [] : [];

  const recentPrs = useMemo(
    () => computeRecentPrs(completedWorkouts, exercises, weights, profile.weightKg, 6),
    [completedWorkouts, exercises, weights, profile.weightKg]
  );

  const workoutHeatmap = useMemo(
    () => buildDateCountHeatmap(visibleWorkouts.map((w) => w.startTime)),
    [visibleWorkouts]
  );

  const heatmapWeeks = range === '1Y' || range === 'All' ? 20 : range === '6M' ? 16 : 12;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={() => setHideZeroImports((v) => !v)}
          aria-pressed={hideZeroImports}
          className={`min-h-[34px] px-3 py-1 rounded-xl text-[11px] font-semibold border transition-colors ${
            hideZeroImports
              ? 'bg-[var(--color-surface-raised)] border-[var(--color-accent)]/40 text-[var(--color-text)]'
              : 'bg-[var(--color-surface-sunken)] border-[var(--color-border)] text-[var(--color-text-subtle)]'
          }`}
        >
          {hideZeroImports ? 'Filter: >0 kg only' : 'Showing 0 kg imports'}
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 1. Strength Volume Progression */}
        <ChartCard
          title="Strength Volume Progression"
          subtitle={`${Math.round(totalRangeVolumeKg).toLocaleString()} kg across ${activeVolumeSeries.length} sessions`}
          legend={[{ label: 'Session Volume', color: 'var(--color-accent)', swatch: 'line' }]}
        >
          {(expanded) => (
            <div className="space-y-3">
              {availableRoutineNames.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setSelectedRoutine('all')}
                    className={`px-3 py-1 rounded-xl text-[11px] font-semibold shrink-0 transition-all ${
                      selectedRoutine === 'all'
                        ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                        : 'bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border border-[var(--color-border)]'
                    }`}
                  >
                    All ({rangeGlobalCount})
                  </button>
                  {availableRoutineNames.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setSelectedRoutine(name)}
                      className={`px-3 py-1 rounded-xl text-[11px] font-semibold shrink-0 transition-all ${
                        selectedRoutine === name
                          ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                          : 'bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border border-[var(--color-border)]'
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              )}

              <TrendChart
                title="Workout Volume Progression"
                data={activeVolumeSeries.map((d) => ({
                  xLabel: d.date.length >= 10 ? d.date.slice(5) : d.date,
                  primaryValue: d.volumeKg,
                  unit: 'kg',
                }))}
                primaryLabel="Volume"
                emptyMessage="Log at least 2 sessions in this range to see volume curves."
                height={expanded ? 320 : 175}
                expanded={expanded}
              />
            </div>
          )}
        </ChartCard>

        {/* 2. Estimated 1RM (e1RM) by Exercise */}
        <ChartCard
          title="Estimated 1RM Progression"
          subtitle="Tracks assisted machines using your latest logged bodyweight"
          rightBadge={
            loggedExercises.length > 0 ? (
              <select
                aria-label="Select exercise for e1RM chart"
                value={activeExerciseId}
                onChange={(e) => setSelectedExerciseId(e.target.value)}
                className="max-w-[145px] bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl px-2 py-1 text-[11px] font-semibold text-[var(--color-text)] focus:outline-none"
              >
                {loggedExercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            ) : null
          }
          legend={[{ label: 'e1RM (Epley)', color: 'var(--color-accent)', swatch: 'line' }]}
        >
          {(expanded) => (
            <TrendChart
              title="Exercise e1RM"
              data={e1rmSeries.map((pt) => ({
                xLabel: pt.xLabel,
                primaryValue: pt.e1rmKg,
                unit: 'kg',
              }))}
              primaryLabel="e1RM"
              emptyMessage="Log at least 2 working sets of this exercise in range."
              height={expanded ? 320 : 175}
              expanded={expanded}
            />
          )}
        </ChartCard>

        {/* 3. Working Sets & Volume by Muscle Group */}
        <ChartCard
          title="Muscle Group Volume"
          subtitle={`Effective working sets in selected window (${range})`}
        >
          {() => (
            <BarChart
              horizontal
              ariaLabel="Working sets by muscle group"
              data={muscleVolume.map((m) => ({
                label: m.muscleGroup,
                value: m.sets,
                subLabel: `· ${m.volumeKg.toLocaleString()} kg`,
              }))}
              valueFormatter={(v) => `${Math.round(v)} sets`}
              emptyMessage="No completed working sets in this range."
            />
          )}
        </ChartCard>

        {/* 4. Training Frequency Heatmap */}
        <ChartCard
          title="Training Frequency"
          subtitle={`${visibleWorkouts.length} substantive workouts logged`}
        >
          {(expanded) => (
            <HeatmapGrid
              values={workoutHeatmap}
              weeks={heatmapWeeks}
              expanded={expanded}
              unitLabel="workouts"
              ariaLabel="Training frequency heatmap"
            />
          )}
        </ChartCard>

        {/* 5. Anatomical Muscle Output Score (RI-weighted 24-muscle matrix) */}
        <ChartCard
          title="Muscle Output Score"
          subtitle="Relative-intensity weighted output (Volume × RI × recruitment)"
        >
          {() => (
            <BarChart
              horizontal
              ariaLabel="Anatomical muscle output scores"
              data={muscleOutput.ranked.slice(0, 12).map((m) => ({
                label: m.muscle,
                value: m.totalOutput,
                subLabel: `· ${m.weightedSets} sets (${m.avgOutputPerSession.toLocaleString()}/sess)`,
              }))}
              valueFormatter={(v) => `${Math.round(v).toLocaleString()} pts`}
              emptyMessage="Log working strength sets to compute anatomical muscle output."
            />
          )}
        </ChartCard>

        {/* 6. Per-Muscle Output Progression */}
        <ChartCard
          title="Muscle Output Progression"
          subtitle="Session-by-session weighted mechanical output"
          rightBadge={
            muscleOutput.ranked.length > 0 ? (
              <select
                aria-label="Select anatomical muscle"
                value={activeMuscle}
                onChange={(e) => setSelectedMuscle(e.target.value as AnatomicalMuscle)}
                className="max-w-[155px] bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl px-2 py-1 text-[11px] font-semibold text-[var(--color-text)] focus:outline-none"
              >
                {muscleOutput.ranked.map((m) => (
                  <option key={m.muscle} value={m.muscle}>
                    {m.muscle}
                  </option>
                ))}
              </select>
            ) : null
          }
          legend={[{ label: 'Output Score', color: 'var(--color-accent)', swatch: 'line' }]}
        >
          {(expanded) => (
            <TrendChart
              title="Muscle Output Trend"
              data={activeMuscleTrend.map((pt) => ({
                xLabel: pt.xLabel,
                primaryValue: pt.outputScore,
                unit: 'pts',
              }))}
              primaryLabel={activeMuscle || 'Output'}
              emptyMessage="Log at least 2 sessions targeting this muscle in range."
              height={expanded ? 320 : 175}
              expanded={expanded}
            />
          )}
        </ChartCard>
      </div>

      {/* 5. Recent Personal Records */}
      <section className="p-4 sm:p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-[var(--color-accent)]" />
            <span>Personal Records (e1RM)</span>
          </h3>
          <span className="text-[11px] font-semibold text-[var(--color-text-subtle)]">
            Top {recentPrs.length}
          </span>
        </div>

        {recentPrs.length === 0 ? (
          <p className="text-xs text-[var(--color-text-subtle)] py-3 text-center">
            Complete a strength workout to unlock personal record tracking.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {recentPrs.map((pr) => (
              <div
                key={pr.exerciseId}
                className="p-3 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--color-text)] truncate">{pr.name}</div>
                  <div className="text-[11px] text-[var(--color-text-subtle)] tabular-nums">
                    {formatWeight(pr.weightKg, profile.unitSystem)} × {pr.reps} · {pr.date.slice(5)}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-black text-[var(--color-accent)] tabular-nums">
                    {formatWeight(pr.e1rmKg, profile.unitSystem)}
                  </div>
                  <div className="text-[11px] text-[var(--color-text-subtle)]">e1RM</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
