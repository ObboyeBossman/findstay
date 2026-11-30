import React from 'react';
import { Link } from 'react-router-dom';
import logoUrl from '../assets/logo.jpeg';

interface BrandMarkProps {
  className?: string;
  compact?: boolean;
}

/** The FindStay brand mark using the official app logo. */
export const BrandMark: React.FC<BrandMarkProps> = ({ className = '', compact = false }) => (
  <Link
    to="/"
    aria-label="FindStay home"
    className={`group inline-flex shrink-0 items-center gap-1.5 rounded-xl p-1 text-earth transition-colors hover:bg-surface-hover/50 focus-visible:outline-none ${className}`}
  >
    <img
      src={logoUrl}
      alt=""
      aria-hidden="true"
      className="h-8 w-8 rounded-lg object-cover transition-transform duration-base group-hover:scale-105"
    />
    {!compact ? (
      <span className="font-display text-subtitle font-bold leading-none tracking-tight">
        FindStay
      </span>
    ) : null}
  </Link>
);
