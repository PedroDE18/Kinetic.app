import React, { useEffect, useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import { useBodyScrollLock } from '../../../utils/useBodyScrollLock';

export interface ChartLegendItem {
  label: string;
  color?: string;
  dashed?: boolean;
  swatch?: 'line' | 'bar' | 'dot';
}

interface ChartCardProps {
  title: string;
  subtitle?: string;
  rightBadge?: React.ReactNode;
  legend?: ChartLegendItem[];
  children: (expanded: boolean) => React.ReactNode;
  className?: string;
  expandable?: boolean;
  footer?: React.ReactNode;
}

/**
 * Publication-grade scientific figure container with hairline border,
 * clean header hierarchy, optional legend, and fullscreen expand modal.
 */
export function ChartCard({
  title,
  subtitle,
  rightBadge,
  legend,
  children,
  className = '',
  expandable = true,
  footer,
}: ChartCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      <section
        className={`p-4 sm:p-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl space-y-3 shadow-xs transition-colors ${className}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-[var(--color-text-subtle)] mt-0.5 leading-snug">
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {rightBadge}
            {expandable && (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                aria-label={`Expand ${title} chart`}
                title="Expand chart"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--color-text-subtle)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-sunken)] transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {legend && legend.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
            {legend.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5">
                {item.swatch === 'bar' ? (
                  <span
                    className="w-2.5 h-2.5 rounded-[2px] inline-block"
                    style={{ backgroundColor: item.color || 'var(--color-accent)' }}
                  />
                ) : item.swatch === 'dot' ? (
                  <span
                    className="w-2 h-2 rounded-full inline-block"
                    style={{ backgroundColor: item.color || 'var(--color-accent)' }}
                  />
                ) : (
                  <span
                    className="w-3.5 inline-block border-t-2"
                    style={{
                      borderColor: item.color || 'var(--color-accent)',
                      borderTopStyle: item.dashed ? 'dashed' : 'solid',
                    }}
                  />
                )}
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        )}

        <div>{children(false)}</div>

        {footer && (
          <div className="pt-2 border-t border-[var(--color-border)] text-[11px] text-[var(--color-text-subtle)]">
            {footer}
          </div>
        )}
      </section>

      {expanded && (
        <ExpandedChartModal
          title={title}
          subtitle={subtitle}
          rightBadge={rightBadge}
          legend={legend}
          footer={footer}
          onClose={() => setExpanded(false)}
        >
          {children(true)}
        </ExpandedChartModal>
      )}
    </>
  );
}

function ExpandedChartModal({
  title,
  subtitle,
  rightBadge,
  legend,
  footer,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  rightBadge?: React.ReactNode;
  legend?: ChartLegendItem[];
  footer?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useBodyScrollLock(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} fullscreen chart`}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--color-text)]">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {rightBadge}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close expanded chart"
              className="w-8 h-8 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {legend && legend.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-text-muted)]">
            {legend.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5">
                {item.swatch === 'bar' ? (
                  <span
                    className="w-3 h-3 rounded-[2px] inline-block"
                    style={{ backgroundColor: item.color || 'var(--color-accent)' }}
                  />
                ) : item.swatch === 'dot' ? (
                  <span
                    className="w-2.5 h-2.5 rounded-full inline-block"
                    style={{ backgroundColor: item.color || 'var(--color-accent)' }}
                  />
                ) : (
                  <span
                    className="w-4 inline-block border-t-2"
                    style={{
                      borderColor: item.color || 'var(--color-accent)',
                      borderTopStyle: item.dashed ? 'dashed' : 'solid',
                    }}
                  />
                )}
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        )}

        <div>{children}</div>

        {footer && (
          <div className="pt-3 border-t border-[var(--color-border)] text-xs text-[var(--color-text-muted)]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
