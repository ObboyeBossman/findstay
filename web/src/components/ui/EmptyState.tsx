import React from 'react';
import { Inbox, type LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: LucideIcon;
  actionLabel?: string;
  onAction?: () => void;
}

/**
 * Centered empty state card with icon, plain-language explanation, and
 * optional primary action button (S1-03-T5).
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon: Icon = Inbox,
  actionLabel,
  onAction,
}) => (
  <div className="mx-auto flex max-w-xs flex-col items-center justify-center py-8 text-center">
    <Icon className="mb-2 h-5 w-5 text-olive" aria-hidden="true" />
    <h2 className="font-display text-body-2 font-bold text-earth">{title}</h2>
    <p className="mt-1 text-caption text-earth/70">{description}</p>
    {actionLabel && onAction ? (
      <button
        type="button"
        onClick={onAction}
        className="mt-3 inline-flex items-center justify-center rounded-full bg-olive px-4 py-1.5 text-micro font-semibold text-on-brand transition-colors hover:bg-olive-hover"
      >
        {actionLabel}
      </button>
    ) : null}
  </div>
);
