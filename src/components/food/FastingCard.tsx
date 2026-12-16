import { useEffect, useMemo, useState } from 'react';
import { Clock, Play, Square, Trash2, Edit2, CheckCircle2, Flame, X } from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { FastingProtocolId } from '../../types';
import {
  FASTING_PROTOCOLS,
  computeEatingWindow,
  computeFastMetrics,
  computeFastingStats,
  formatFastDuration,
  formatMinutesCompact,
} from '../../utils/fasting';
import { getTranslations, LOCALE_MAP, resolveInitialLanguage } from '../../utils/i18n';
import { FastingMetabolicChart } from './FastingMetabolicChart';

function toLocalDateTimeInput(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function FastingCard() {
  const {
    state,
    updateFastingConfig,
    startFast,
    updateActiveFastStart,
    endFast,
    cancelActiveFast,
    deleteFastingLog,
  } = useFitness();

  const { fastingConfig, activeFast, fastingLogs, profile } = state;
  const lang = profile.language || resolveInitialLanguage();
  const t = getTranslations(lang);
  const locale = LOCALE_MAP[lang] || 'en-US';

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showHistory, setShowHistory] = useState(false);
  const [editingStart, setEditingStart] = useState(false);
  const [startInput, setStartInput] = useState('');
  const [customFastHours, setCustomFastHours] = useState(String(fastingConfig.fastingHours));
  const [customEatHours, setCustomEatHours] = useState(String(fastingConfig.eatingHours));

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    const id = setInterval(tick, 1000);
    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) tick();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    return () => {
      clearInterval(id);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }, []);

  const metrics = useMemo(
    () => (activeFast ? computeFastMetrics(activeFast, nowMs) : null),
    [activeFast, nowMs]
  );

  const eatingWindow = useMemo(
    () => (!activeFast ? computeEatingWindow(fastingConfig, fastingLogs, nowMs) : null),
    [activeFast, fastingConfig, fastingLogs, nowMs]
  );

  const stats = useMemo(() => computeFastingStats(fastingLogs), [fastingLogs]);

  const handleSelectProtocol = (protocol: FastingProtocolId) => {
    if (protocol === 'custom') {
      const f = Math.min(72, Math.max(1, Number(customFastHours) || 16));
      const e = Math.min(23, Math.max(1, Number(customEatHours) || 8));
      updateFastingConfig({ protocol: 'custom', fastingHours: f, eatingHours: e });
      return;
    }
    const preset = FASTING_PROTOCOLS.find((p) => p.id === protocol);
    if (preset) {
      setCustomFastHours(String(preset.fastingHours));
      setCustomEatHours(String(preset.eatingHours));
      updateFastingConfig({
        protocol,
        fastingHours: preset.fastingHours,
        eatingHours: preset.eatingHours,
      });
    }
  };

  const handleSaveCustom = () => {
    const f = Math.min(72, Math.max(1, Number(customFastHours) || 16));
    const e = Math.min(23, Math.max(1, Number(customEatHours) || 8));
    setCustomFastHours(String(f));
    setCustomEatHours(String(e));
    updateFastingConfig({ protocol: 'custom', fastingHours: f, eatingHours: e });
  };

  const handleOpenEditStart = () => {
    if (!activeFast) return;
    setStartInput(toLocalDateTimeInput(activeFast.startedAt));
    setEditingStart(true);
  };

  const handleSaveEditStart = () => {
    if (!startInput) return;
    const parsed = new Date(startInput);
    if (Number.isFinite(parsed.getTime())) {
      updateActiveFastStart(parsed.toISOString());
    }
    setEditingStart(false);
  };

  const formatTimeShort = (iso: string) =>
    new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

  const formatDateShort = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, { month: 'short', day: 'numeric' });

  return (
    <section className="k-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-[var(--color-accent)]" />
          <h3 className="k-section-title">{t.fasting.title}</h3>
        </div>
        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text-muted)] tabular-nums">
          {fastingConfig.protocol === 'custom'
            ? `${fastingConfig.fastingHours}:${fastingConfig.eatingHours}`
            : fastingConfig.protocol}
        </span>
      </div>

      {/* Protocol Selector */}
      <div className="flex flex-wrap gap-1.5">
        {FASTING_PROTOCOLS.map((p) => {
          const isSelected = fastingConfig.protocol === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSelectProtocol(p.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                isSelected
                  ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                  : 'bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              {p.id === 'custom' ? t.fasting.custom : p.label}
            </button>
          );
        })}
      </div>

      {fastingConfig.protocol === 'custom' && (
        <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]">
          <label className="text-[11px] text-[var(--color-text-muted)] space-y-1">
            <span>{t.fasting.fastingHours}</span>
            <input
              type="number"
              min={1}
              max={72}
              value={customFastHours}
              onChange={(e) => setCustomFastHours(e.target.value)}
              onBlur={handleSaveCustom}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-sm text-[var(--color-text)] tabular-nums"
            />
          </label>
          <label className="text-[11px] text-[var(--color-text-muted)] space-y-1">
            <span>{t.fasting.eatingHours}</span>
            <input
              type="number"
              min={1}
              max={23}
              value={customEatHours}
              onChange={(e) => setCustomEatHours(e.target.value)}
              onBlur={handleSaveCustom}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-sm text-[var(--color-text)] tabular-nums"
            />
          </label>
        </div>
      )}

      {/* Active Fast Timer OR Eating Window Status */}
      {activeFast && metrics ? (
        <div className="space-y-3 p-4 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-accent)] flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" />
              {metrics.isTargetReached ? t.fasting.targetReached : t.fasting.activeFast}
            </span>
            <span className="text-xs font-semibold text-[var(--color-text-muted)] tabular-nums">
              {metrics.progressPct}%
            </span>
          </div>

          <div className="text-center py-1">
            <div className="k-display text-3xl text-[var(--color-text)] tabular-nums tracking-tight">
              {formatFastDuration(metrics.elapsedMs)}
            </div>
            <div className="text-[11px] text-[var(--color-text-muted)] mt-1 tabular-nums">
              {metrics.overtimeMs > 0
                ? `${t.fasting.overtime}: +${formatFastDuration(metrics.overtimeMs)}`
                : `${t.fasting.remaining}: ${formatFastDuration(metrics.remainingMs)}`}
            </div>
          </div>

          <div className="w-full h-2 rounded-full bg-[var(--color-surface)] overflow-hidden border border-[var(--color-border)]">
            <div
              className={`h-full transition-all duration-500 ${
                metrics.isTargetReached ? 'bg-[var(--color-success)]' : 'bg-[var(--color-accent)]'
              }`}
              style={{ width: `${metrics.progressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)] tabular-nums">
            <span>{formatTimeShort(activeFast.startedAt)}</span>
            <span>→ {formatTimeShort(metrics.targetEndAt)}</span>
          </div>

          <FastingMetabolicChart elapsedMs={metrics.elapsedMs} />

          {editingStart && (
            <div className="flex items-center gap-2 pt-1">
              <input
                type="datetime-local"
                value={startInput}
                onChange={(e) => setStartInput(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-xs text-[var(--color-text)]"
              />
              <button
                type="button"
                onClick={handleSaveEditStart}
                className="px-2.5 py-1.5 rounded-lg bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-semibold"
              >
                {t.common.save}
              </button>
              <button
                type="button"
                onClick={() => setEditingStart(false)}
                aria-label={t.common.cancel}
                className="p-1.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => endFast()}
              className="flex-1 py-2 px-3 rounded-xl bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
            >
              <Square className="w-3.5 h-3.5" />
              {t.fasting.endFast}
            </button>
            <button
              type="button"
              onClick={handleOpenEditStart}
              className="py-2 px-3 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] text-xs font-medium flex items-center gap-1"
            >
              <Edit2 className="w-3.5 h-3.5" />
              {t.fasting.editStart}
            </button>
            <button
              type="button"
              onClick={cancelActiveFast}
              className="py-2 px-3 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-danger)] text-xs font-medium"
            >
              {t.fasting.cancelFast}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)]">
          <div>
            <div className="text-xs font-semibold text-[var(--color-text)]">
              {eatingWindow?.isEatingWindowOpen
                ? t.fasting.eatingWindowOpen
                : t.fasting.eatingWindowClosed}
            </div>
            <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 tabular-nums">
              {eatingWindow?.isEatingWindowOpen
                ? `${t.fasting.remaining}: ${formatFastDuration(eatingWindow.remainingMs)}`
                : `${fastingConfig.fastingHours}h / ${fastingConfig.eatingHours}h`}
            </div>
          </div>
          <button
            type="button"
            onClick={() => startFast()}
            className="py-2 px-4 rounded-xl bg-[var(--color-accent)] text-[var(--color-on-accent)] text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            {t.fasting.startFast}
          </button>
        </div>
      )}

      {/* Logged Fast History */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          className="w-full flex items-center justify-between text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
        >
          <span className="font-semibold">
            {t.fasting.history} ({fastingLogs.length})
          </span>
          {stats.totalFasts > 0 && (
            <span className="tabular-nums text-[11px]">
              {stats.completionRatePct}% · {formatMinutesCompact(stats.avgDurationMinutes)}
            </span>
          )}
        </button>

        {(showHistory || fastingLogs.length > 0) && (
          <div className="space-y-1.5">
            {fastingLogs.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)] py-1">{t.fasting.noHistory}</p>
            ) : (
              fastingLogs.slice(0, showHistory ? 20 : 3).map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        log.completedTarget
                          ? 'text-[var(--color-success)]'
                          : 'text-[var(--color-text-muted)]'
                      }`}
                    />
                    <div className="truncate">
                      <span className="font-semibold text-[var(--color-text)] tabular-nums">
                        {formatMinutesCompact(log.actualDurationMinutes)}
                      </span>
                      <span className="text-[var(--color-text-muted)] ml-1.5">
                        {log.protocol} · {formatDateShort(log.endedAt)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
                      {log.completedTarget ? t.fasting.completed : t.fasting.endedEarly}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteFastingLog(log.id)}
                      aria-label={t.common.delete}
                      className="text-[var(--color-text-muted)] hover:text-[var(--color-danger)] p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </section>
  );
}
