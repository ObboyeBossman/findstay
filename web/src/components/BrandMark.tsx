import React from 'react';
import { Link } from 'react-router-dom';

interface LogoMarkProps {
  className?: string;
  tone?: 'light' | 'dark';
}

/**
 * Minimalist black-and-white FindStay architectural house + doorway monogram.
 * Uses design-token colours (`bg-olive`/`text-on-brand`, or inverted on dark headers) so it stays crisp at every size.
 */
export const FindStayLogoMark: React.FC<LogoMarkProps> = ({
  className = 'h-7 w-7',
  tone = 'light',
}) => (
  <span
    aria-hidden="true"
    className={`inline-flex shrink-0 items-center justify-center rounded-lg ${
      tone === 'dark' ? 'bg-on-brand text-earth' : 'bg-olive text-on-brand'
    } ${className}`}
  >
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-3/4 w-3/4"
    >
      {/* Clean geometric pitched roof & architectural walls */}
      <path
        d="M6.5 15.25L16 7.5L25.5 15.25"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 13.75V23.5C9.5 24.0523 9.94772 24.5 10.5 24.5H21.5C22.0523 24.5 22.5 24.0523 22.5 23.5V13.75"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Minimal arched doorway / stay threshold */}
      <path
        d="M13.75 24.5V19.25C13.75 18.0074 14.7574 17 16 17C17.2426 17 18.25 18.0074 18.25 19.25V24.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  </span>
);

interface BrandMarkProps {
  className?: string;
  compact?: boolean;
  tone?: 'light' | 'dark';
}

/** The FindStay brand mark using the minimalist monochrome emblem and wordmark. */
export const BrandMark: React.FC<BrandMarkProps> = ({
  className = '',
  compact = false,
  tone = 'light',
}) => (
  <Link
    to="/"
    aria-label="FindStay home"
    className={`group inline-flex shrink-0 items-center gap-2 rounded-lg p-0.5 transition-colors focus-visible:outline-none ${
      tone === 'dark'
        ? 'text-on-brand hover:bg-on-brand/10'
        : 'text-earth hover:bg-surface-hover/50'
    } ${className}`}
  >
    <FindStayLogoMark tone={tone} className="fs-brand-mark h-7 w-7 sm:h-9 sm:w-9" />
    {!compact ? (
      <span className="font-display text-caption font-bold leading-none tracking-tight sm:text-body-1">
        FindStay
      </span>
    ) : null}
  </Link>
);
