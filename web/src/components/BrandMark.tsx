import React from 'react';
import { Link } from 'react-router-dom';
import logoImg from '../assets/logo.png';

interface LogoMarkProps {
  className?: string;
  tone?: 'light' | 'dark';
}

/**
 * FindStay FS monogram logo mark.
 */
export const FindStayLogoMark: React.FC<LogoMarkProps> = ({
  className = 'h-7 w-7',
}) => (
  <span
    aria-hidden="true"
    className={`inline-flex shrink-0 items-center justify-center ${className}`}
  >
    <img
      src={logoImg}
      alt=""
      className="h-full w-auto object-contain"
    />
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
    <img
      src={logoImg}
      alt="FindStay"
      className="fs-brand-mark h-7 w-auto object-contain sm:h-8"
    />
  </Link>
);
