import React from 'react';
import { Link } from 'react-router-dom';
import logoImg from '../assets/logo.png';

interface LogoMarkProps {
  className?: string;
  tone?: 'light' | 'dark';
}

/**
 * FindStay logo mark.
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
  hideLabelOnMobile?: boolean;
  tone?: 'light' | 'dark';
}

/** The FindStay brand mark using the FindStay script wordmark. */
export const BrandMark: React.FC<BrandMarkProps> = ({
  className = '',
  hideLabelOnMobile = false,
  tone = 'light',
}) => (
  <Link
    to="/"
    aria-label="FindStay home"
    className={`group inline-flex shrink-0 items-center overflow-hidden rounded-lg transition-all duration-base focus-visible:outline-none sm:max-w-32 sm:p-0.5 sm:opacity-100 ${
      hideLabelOnMobile ? 'max-w-0 p-0 opacity-0' : 'max-w-32 p-0.5 opacity-100'
    } ${
      tone === 'dark'
        ? 'text-on-brand hover:bg-on-brand/10'
        : 'text-earth hover:bg-surface-hover/50'
    } ${className}`}
  >
    <img
      src={logoImg}
      alt="FindStay"
      className="fs-brand-mark h-5 w-auto object-contain sm:h-8"
    />
  </Link>
);
