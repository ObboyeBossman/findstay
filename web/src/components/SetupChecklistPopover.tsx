import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, type LucideIcon } from './icons';
import { ResponsivePopover } from './ResponsivePopover';

export interface ChecklistPopoverStep {
  label: string;
  description: string;
  icon: LucideIcon;
  done: boolean;
  to: string;
  cta: string;
}

export interface SetupChecklistPopoverProps {
  triggerLabel?: string;
  title?: string;
  subtitle?: string;
  completedCount: number;
  totalCount: number;
  steps: ReadonlyArray<ChecklistPopoverStep>;
  primaryHref: string;
  primaryCtaLabel?: string;
  className?: string;
  secondaryAction?: {
    label: string;
    onClick: () => void;
    disabled?: boolean;
  };
}

/**
 * Global FindStay setup & listing-completion popover built atop `ResponsivePopover`.
 * Reusable across Overview, My Listings, and Editor prompts.
 */
export const SetupChecklistPopover: React.FC<SetupChecklistPopoverProps> = ({
  triggerLabel = 'Complete your listing',
  title = 'Your space is reserved on FindStay',
  subtitle = 'Finish your setup checklist so guests across Ghana can book your stay.',
  completedCount,
  totalCount,
  steps,
  primaryHref,
  primaryCtaLabel = 'Continue setup',
  className = '',
  secondaryAction,
}) => (
  <ResponsivePopover
    ariaLabel={title}
    className={className}
    renderTrigger={({ open, toggle, buttonRef }) => (
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`inline-flex min-h-touch items-center gap-2.5 rounded-full border px-5 py-2.5 text-body-2 font-semibold shadow-sm transition-all duration-base active:scale-95 ${
          open
            ? 'border-earth bg-earth text-on-brand'
            : 'border-earth/20 bg-surface-card text-earth hover:border-earth/45 hover:bg-surface-hover'
        }`}
      >
        <span>{triggerLabel}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-nano font-bold ${
            open ? 'bg-on-brand/20 text-on-brand' : 'bg-status-info-border text-earth'
          }`}
        >
          {completedCount}/{totalCount}
        </span>
      </button>
    )}
  >
    {({ close }) => (
      <>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-body-1 font-bold text-earth">{title}</h2>
            <p className="mt-0.5 text-caption text-earth/65">{subtitle}</p>
          </div>
          <span className="shrink-0 rounded-full bg-status-info-bg px-2.5 py-0.5 text-nano font-bold text-status-info-fg">
            {completedCount}/{totalCount}
          </span>
        </div>

        <div className="mt-4 space-y-1.5 border-t border-border-subtle/75 pt-3.5">
          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <Link
                key={step.label}
                to={step.to}
                onClick={close}
                className="flex items-center gap-3 rounded-2xl px-2.5 py-2 transition-colors hover:bg-surface-hover"
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                    step.done
                      ? 'bg-status-success-bg text-status-success-fg'
                      : 'bg-ivory text-earth/75'
                  }`}
                >
                  {step.done ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Icon className="h-3.5 w-3.5" weight="duotone" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-caption font-semibold text-earth">
                    {index + 1}. {step.label}
                  </p>
                  <p className="truncate text-nano text-earth/60">{step.description}</p>
                </div>
                <span
                  className={`shrink-0 text-nano font-bold ${
                    step.done ? 'text-status-success-fg' : 'text-status-info-fg'
                  }`}
                >
                  {step.done ? 'Done' : step.cta}
                </span>
              </Link>
            );
          })}
        </div>

        <div className="mt-4 space-y-2 border-t border-border-subtle/75 pt-3.5">
          <Link
            to={primaryHref}
            onClick={close}
            className="inline-flex min-h-touch w-full items-center justify-center gap-2 rounded-full bg-status-info-border px-4 py-2 text-body-2 font-semibold text-earth shadow-sm transition-colors hover:bg-status-info-fg hover:text-on-brand"
          >
            <span>{primaryCtaLabel}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>

          {secondaryAction ? (
            <button
              type="button"
              disabled={secondaryAction.disabled}
              onClick={() => {
                close();
                secondaryAction.onClick();
              }}
              className="inline-flex min-h-touch w-full items-center justify-center rounded-full border border-status-error-border/35 px-4 py-2 text-caption font-semibold text-status-error-fg transition-colors hover:bg-status-error-bg/50 disabled:opacity-50"
            >
              {secondaryAction.label}
            </button>
          ) : null}
        </div>
      </>
    )}
  </ResponsivePopover>
);
