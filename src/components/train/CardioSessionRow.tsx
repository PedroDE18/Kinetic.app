import { Heart, Trash2 } from 'lucide-react';
import { CardioSession, UnitSystem } from '../../types';
import { formatDistance, formatPace } from '../../utils/engine';
import { getActivityIcon } from './CardioLoggerModal';

interface CardioSessionRowProps {
  session: CardioSession;
  unitSystem: UnitSystem;
  variant?: 'list' | 'card';
  onDelete: (id: string) => void;
}

export function CardioSessionRow({
  session,
  unitSystem,
  variant = 'list',
  onDelete,
}: CardioSessionRowProps) {
  const containerClass =
    variant === 'card'
      ? 'p-3.5 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex items-center justify-between gap-3'
      : 'py-3.5 flex items-center justify-between gap-3';

  const iconBgClass =
    variant === 'card'
      ? 'bg-[var(--color-surface-raised)]'
      : 'bg-[var(--color-surface-sunken)]';

  const paceDisplay =
    session.avgPaceMinPerKm ||
    (session.avgPaceSecPerKm ? formatPace(session.avgPaceSecPerKm, unitSystem) : '--:--');

  return (
    <div className={containerClass}>
      <div className="flex items-center gap-3">
        <div
          className={`w-10 h-10 rounded-2xl ${iconBgClass} border border-[var(--color-border)] flex items-center justify-center text-xl shrink-0`}
        >
          {getActivityIcon(session.activity || session.type)}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--color-text)] capitalize">
              {(session.activity || session.type).replace('_', ' ')}
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-semibold border border-[var(--color-accent)]/30">
              {paceDisplay}
            </span>
          </div>

          <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 flex flex-wrap items-center gap-1.5">
            <span>{session.date}</span>
            <span>•</span>
            <span>
              {formatDistance(session.distanceKm || 0, unitSystem)} in {session.durationMinutes} mins
            </span>
            {session.avgHeartRateBpm && (
              <>
                <span>•</span>
                <span className="flex items-center gap-0.5 text-[var(--color-danger)]">
                  <Heart className="w-3 h-3 inline" />
                  {session.avgHeartRateBpm} bpm
                </span>
              </>
            )}
          </div>

          {session.notes && (
            <div className="text-[10px] text-[var(--color-text-subtle)] italic mt-0.5">
              &quot;{session.notes}&quot;
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="text-right">
          <div className="text-xs font-bold text-[var(--color-text)]">
            {session.caloriesBurned} kcal
          </div>
          <span className="text-[10px] text-[var(--color-text-subtle)]">burned</span>
        </div>
        <button
          type="button"
          onClick={() => onDelete(session.id)}
          aria-label="Delete cardio session"
          className="min-h-[44px] min-w-[36px] flex items-center justify-center text-[var(--color-text-subtle)] hover:text-[var(--color-danger)] transition-colors"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
