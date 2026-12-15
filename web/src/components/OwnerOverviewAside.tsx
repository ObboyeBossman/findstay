import React from 'react';
import { Link } from 'react-router-dom';
import { Check, X } from './icons';
import { usePortalRightPanel } from './portalPanelStore';
import { StatusBadge, type StatusBadgeVariant } from './StatusBadge';

export interface OverviewStatItem {
  label: string;
  value: number | string;
}

export interface OverviewAsideStep {
  label: string;
  done: boolean;
  to?: string;
  onClick?: () => void;
}

export interface OwnerOverviewAsideProps {
  ariaLabel: string;
  title: string;
  subtitle?: string | null;
  stats: ReadonlyArray<OverviewStatItem>;
  statusCaption?: string;
  statusBadge?: { variant: StatusBadgeVariant; label: string } | null;
  steps: ReadonlyArray<OverviewAsideStep>;
}

function computeStepWeights(total: number): number[] {
  if (total <= 0) return [];
  const base = Math.floor(100 / total);
  const remainder = 100 - base * total;
  return Array.from({ length: total }, (_, idx) => (idx === total - 1 ? base + remainder : base));
}

/**
 * Reusable compact Overview & Stats side card shared across Owner Portal pages:
 * displays a circular SVG donut completion ring, a 3-column stats summary strip,
 * account/status badge, and interactive milestone rows.
 */
export const OwnerOverviewAside: React.FC<OwnerOverviewAsideProps> = ({
  ariaLabel,
  title,
  subtitle,
  stats,
  statusCaption,
  statusBadge,
  steps,
}) => {
  const { rightPanelOpen } = usePortalRightPanel();

  const weights = computeStepWeights(steps.length);
  const completedCount = steps.filter((s) => s.done).length;
  const percent = steps.reduce(
    (sum, step, idx) => (step.done ? sum + (weights[idx] ?? 0) : sum),
    0,
  );

  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (percent / 100) * circumference;

  return (
    <div
      aria-hidden={!rightPanelOpen}
      className={`fs-right-panel-shell shrink-0 overflow-hidden ${
        rightPanelOpen
          ? 'w-full opacity-100 lg:ml-8 lg:w-64 lg:translate-x-0'
          : 'pointer-events-none hidden lg:ml-0 lg:block lg:w-0 lg:translate-x-4 lg:opacity-0'
      }`}
    >
      <aside
        aria-label={ariaLabel}
        className="w-full rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm sm:rounded-3xl sm:p-5 lg:w-64"
      >
        <div className="text-center">
          <h2 className="font-ui text-body-2 font-semibold text-earth">{title}</h2>
          {subtitle ? (
            <p className="mt-0.5 truncate text-nano font-medium text-earth/55">{subtitle}</p>
          ) : null}
        </div>

        {/* Circular Donut Progress Ring */}
        <div className="relative mx-auto mt-3 flex h-24 w-24 items-center justify-center sm:mt-4 sm:h-28 sm:w-28">
          <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="12"
              className="text-surface-muted"
            />
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="text-status-success-fg transition-all duration-slow"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="font-display text-heading-4 font-bold text-earth">{percent}%</span>
            <span className="text-nano font-medium text-earth/55">
              {completedCount}/{steps.length} done
            </span>
          </div>
        </div>

        {/* Compact Compiled Stats Block */}
        <div className="mt-4 rounded-2xl bg-ivory/80 px-2.5 py-2.5">
          <div className="grid grid-cols-3 divide-x divide-border-subtle/75 text-center">
            {stats.slice(0, 3).map((item) => (
              <div key={item.label} className="px-1">
                <p className="font-display text-body-1 font-bold text-earth">{item.value}</p>
                <p className="text-nano font-medium text-earth/60">{item.label}</p>
              </div>
            ))}
          </div>

          {statusBadge ? (
            <div className="mt-2.5 flex items-center justify-between border-t border-border-subtle/75 pt-2.5 text-nano">
              <span className="font-medium text-earth/65">{statusCaption ?? 'Account status'}</span>
              <StatusBadge variant={statusBadge.variant} label={statusBadge.label} />
            </div>
          ) : null}
        </div>

        {/* Milestone Rows */}
        <ul className="mt-4 space-y-1.5 border-t border-border-subtle/75 pt-4">
          {steps.map((step, idx) => {
            const weight = weights[idx] ?? 0;
            const rowInner = (
              <>
                <span className="flex min-w-0 items-center gap-2.5">
                  {step.done ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-earth" aria-hidden="true" />
                  ) : (
                    <X className="h-3.5 w-3.5 shrink-0 text-earth/40" aria-hidden="true" />
                  )}
                  <span
                    className={`truncate text-caption ${
                      step.done
                        ? 'font-medium text-earth'
                        : 'font-medium text-earth/80 group-hover:text-earth'
                    }`}
                  >
                    {step.label}
                  </span>
                </span>
                <span
                  className={`shrink-0 text-micro font-semibold ${
                    step.done ? 'text-earth/45' : 'text-status-success-fg'
                  }`}
                >
                  {step.done ? `${weight}%` : `+${weight}%`}
                </span>
              </>
            );
            const rowClass =
              'group flex w-full items-center justify-between gap-2.5 rounded-xl px-2 py-1.5 text-left transition-all duration-base hover:translate-x-0.5 hover:bg-surface-hover';

            return (
              <li key={step.label}>
                {step.onClick ? (
                  <button type="button" onClick={step.onClick} className={rowClass}>
                    {rowInner}
                  </button>
                ) : (
                  <Link to={step.to ?? '#'} className={rowClass}>
                    {rowInner}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
};
