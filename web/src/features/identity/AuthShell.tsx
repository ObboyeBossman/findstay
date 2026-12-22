import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../../components/BrandMark';
import { Loader } from '../../components/icons';

export type AuthPanelDirection = 'none' | 'forward' | 'backward';

const PANEL_EXIT_DELAY_MS = 180;

/**
 * Coordinates smooth two-phase horizontal panel transitions inside AuthShell
 * so moving between Welcome back, Log in, and Sign up steps slides cleanly rather than snapping.
 */
export function useAuthPanelTransition() {
  const [panelDirection, setPanelDirection] = useState<AuthPanelDirection>('none');
  const [panelExiting, setPanelExiting] = useState<'forward' | 'backward' | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    },
    [],
  );

  const transitionTo = (direction: 'forward' | 'backward', applyChange: () => void) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    setPanelExiting(direction);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setPanelDirection(direction);
      setPanelExiting(null);
      applyChange();
    }, PANEL_EXIT_DELAY_MS);
  };

  return {
    panelDirection,
    panelExiting,
    isTransitioning: panelExiting !== null,
    transitionTo,
  };
}

interface AuthShellProps {
  /** Optional icon element displayed above the heading when provided. */
  icon?: React.ReactNode;
  title: string;
  subtitle?: React.ReactNode;
  /** Optional subtle context pill above the heading. */
  contextBadge?: React.ReactNode;
  /** Unique key identifying the current auth panel for smooth step transitions. */
  panelKey?: string;
  panelDirection?: AuthPanelDirection;
  panelExiting?: 'forward' | 'backward' | null;
  /** Optional muted legal/footer content rendered cleanly below the form. */
  belowCard?: React.ReactNode;
  children: React.ReactNode;
}

const BACKDROP_BUBBLES = [
  {
    pos: 'fs-auth-bubble-left-1 h-14 w-14 ring-2 ring-status-info-border/60',
    alt: 'Smiling Black host sitting in a sunlit apartment lounge',
    src: 'https://i.pinimg.com/736x/bd/75/62/bd7562026c4529d5fc04e9c418fee0e1.jpg',
    portrait: true,
    mobileFeatured: true,
    mobileRing: 'ring-2 ring-status-info-border/60',
  },
  {
    pos: 'fs-auth-bubble-left-2 h-14 w-14 ring-2 ring-status-warning-border/60',
    alt: 'Double-height modern villa living room',
    src: 'https://i.pinimg.com/736x/36/1d/31/361d3148fb12a17b01cb36104ca4535e.jpg',
    portrait: false,
    mobileFeatured: false,
    mobileRing: 'ring-2 ring-status-warning-border/60',
  },
  {
    pos: 'fs-auth-bubble-left-3 h-20 w-20 ring-2 ring-status-success-border/55',
    alt: 'Smiling guest traveler in warm golden sunlight',
    src: 'https://i.pinimg.com/736x/fa/d0/cf/fad0cf6d2742f038df091c507c86d497.jpg',
    portrait: true,
    mobileFeatured: true,
    mobileRing: 'ring-2 ring-status-warning-border/60',
  },
  {
    pos: 'fs-auth-bubble-left-4 h-16 w-16 ring-2 ring-status-info-border/55',
    alt: 'Smiling Black family together in a sunlit modern kitchen',
    src: 'https://i.pinimg.com/736x/45/7f/3f/457f3f7d74f45918dc845328d1c415dc.jpg',
    portrait: true,
    mobileFeatured: true,
    mobileRing: 'ring-2 ring-status-success-border/60',
  },
  {
    pos: 'fs-auth-bubble-left-5 h-11 w-11 ring-2 ring-status-warning-border/55',
    alt: 'Coastal getaway terrace with pool and sea views',
    src: 'https://i.pinimg.com/736x/d6/05/24/d60524f4d545fadba259a83040c0a4fb.jpg',
    portrait: false,
    mobileFeatured: false,
    mobileRing: 'ring-2 ring-status-info-border/60',
  },
  {
    pos: 'fs-auth-bubble-right-1 h-14 w-14 ring-2 ring-status-warning-border/60',
    alt: 'Warm smiling young traveler outdoors',
    src: 'https://i.pinimg.com/736x/6b/2b/de/6b2bde17ddc68021c58873c41449365f.jpg',
    portrait: true,
    mobileFeatured: false,
    mobileRing: 'ring-2 ring-status-warning-border/60',
  },
  {
    pos: 'fs-auth-bubble-right-2 h-14 w-14 ring-2 ring-status-success-border/55',
    alt: 'Friends taking a sunny beach vacation photo',
    src: 'https://i.pinimg.com/736x/40/b8/d6/40b8d63580b88923e7507bdd4a2fc4cd.jpg',
    portrait: true,
    mobileFeatured: false,
    mobileRing: 'ring-2 ring-status-success-border/55',
  },
  {
    pos: 'fs-auth-bubble-right-3 h-20 w-20 ring-2 ring-status-info-border/60',
    alt: 'Smiling Black woman outdoors in warm natural sunlight',
    src: 'https://i.pinimg.com/736x/06/f7/ac/06f7acaddc892246c642bd196768764f.jpg',
    portrait: true,
    mobileFeatured: true,
    mobileRing: 'ring-2 ring-status-info-border/60',
  },
  {
    pos: 'fs-auth-bubble-right-4 h-16 w-16 ring-2 ring-status-warning-border/55',
    alt: 'Smiling family together on a sunny beach getaway',
    src: 'https://i.pinimg.com/736x/25/6d/05/256d05eb8f3eb8172e89903f99e0b420.jpg',
    portrait: true,
    mobileFeatured: false,
    mobileRing: 'ring-2 ring-status-warning-border/55',
  },
  {
    pos: 'fs-auth-bubble-right-5 h-11 w-11 ring-2 ring-status-success-border/55',
    alt: 'Sunlit coastal villa with infinity pool',
    src: 'https://i.pinimg.com/736x/be/22/ba/be22ba5ff133e56dc6606703f9cc1776.jpg',
    portrait: false,
    mobileFeatured: true,
    mobileRing: 'ring-2 ring-status-success-border/60',
  },
] as const;

const MOBILE_FEATURED_BUBBLES = BACKDROP_BUBBLES.filter((b) => b.mobileFeatured);

/**
 * Shared plain-white authentication layout inspired by Toss + Ebolt.
 * Frames centered auth controls with floating Pinterest circular photos of guests, families, homes, and places.
 */
export const AuthShell: React.FC<AuthShellProps> = ({
  icon,
  title,
  subtitle,
  contextBadge,
  panelKey = 'default',
  panelDirection = 'none',
  panelExiting = null,
  belowCard,
  children,
}) => (
  <div className="fs-auth-backdrop relative flex min-h-screen flex-col items-center justify-between overflow-x-clip bg-canvas px-3.5 py-4 text-earth sm:px-10 sm:py-7">
    {/* Desktop circular photo constellations flanking the centered form */}
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 hidden md:block">
      {BACKDROP_BUBBLES.map((bubble) => (
        <div key={bubble.pos} className={`fs-auth-bubble shadow-md ${bubble.pos}`}>
          <img
            src={bubble.src}
            alt={bubble.alt}
            loading="lazy"
            className={`h-full w-full object-cover ${bubble.portrait ? 'object-top' : 'object-center'}`}
          />
        </div>
      ))}
    </div>

    {/* Minimal white top header matching Toss */}
    <header className="relative z-raised flex w-full items-center justify-between">
      <BrandMark />
      <nav aria-label="Authentication navigation" className="hidden items-center gap-7 sm:flex">
        <Link
          to="/"
          className="text-body-2 font-medium text-earth/70 transition-colors hover:text-status-info-fg"
        >
          Home
        </Link>
        <Link
          to="/stays"
          className="text-body-2 font-medium text-earth/70 transition-colors hover:text-status-info-fg"
        >
          Explore stays
        </Link>
        <Link
          to="/privacy"
          className="text-body-2 font-medium text-earth/70 transition-colors hover:text-status-info-fg"
        >
          Privacy
        </Link>
      </nav>
    </header>

    {/* Centered auth form sitting crisply on pure white */}
    <main className="fs-auth-card relative z-raised my-auto w-full max-w-md overflow-hidden rounded-2xl bg-surface-card px-1 py-4 text-center sm:rounded-3xl sm:px-8 sm:py-7">
      {/* Compact circular preview row on narrow mobile screens */}
      <div aria-hidden="true" className="mb-3.5 flex items-center justify-center -space-x-2 md:hidden">
        {MOBILE_FEATURED_BUBBLES.map((bubble) => (
          <img
            key={bubble.pos}
            src={bubble.src}
            alt=""
            className={`h-8 w-8 rounded-full border-2 border-on-brand object-cover shadow-sm sm:h-10 sm:w-10 ${bubble.mobileRing} ${
              bubble.portrait ? 'object-top' : 'object-center'
            }`}
          />
        ))}
      </div>

      <div
        key={panelKey}
        className={`fs-auth-panel-stage ${
          panelExiting === 'forward'
            ? 'is-exiting-forward'
            : panelExiting === 'backward'
              ? 'is-exiting-backward'
              : panelDirection === 'forward'
                ? 'fs-auth-panel-forward'
                : panelDirection === 'backward'
                  ? 'fs-auth-panel-backward'
                  : ''
        }`}
      >
        {icon ? (
          <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-border-subtle/80 bg-surface-card text-earth shadow-md">
            {icon}
          </div>
        ) : null}

        {contextBadge ? <div className="mb-2.5 flex justify-center">{contextBadge}</div> : null}

        <h1 className="font-sans text-heading-5 font-medium tracking-normal text-earth sm:text-heading-4">
          {title}
        </h1>

        {subtitle ? (
          <p className="mx-auto mt-2 max-w-sm text-body-2 leading-relaxed text-earth/65">
            {subtitle}
          </p>
        ) : null}

        {children}
      </div>
    </main>

    {belowCard ? (
      <footer className="relative z-raised w-full max-w-md px-2 pb-1 pt-4 text-center">
        {belowCard}
      </footer>
    ) : (
      <div aria-hidden="true" className="h-4" />
    )}
  </div>
);

/** Returns shared rounded-full bordered input classes with optional left/right icon padding. */
export function authInputClass(options?: {
  hasError?: boolean;
  hasIcon?: boolean;
  hasTrailing?: boolean;
}): string {
  const { hasError = false, hasIcon = true, hasTrailing = false } = options ?? {};
  const padLeft = hasIcon ? 'pl-11' : 'pl-5';
  const padRight = hasTrailing ? 'pr-12' : 'pr-5';
  const tone = hasError
    ? 'border-status-error-border bg-status-error-bg/40 focus:ring-status-error-border/20'
    : 'border-border-subtle bg-surface-card focus:border-status-info-border focus:ring-status-info-border/25';

  return `min-h-touch w-full rounded-full border ${padLeft} ${padRight} py-3 text-body-1 text-earth placeholder:text-earth/45 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${tone}`;
}

interface AuthInputRowProps {
  icon?: React.ReactNode;
  trailing?: React.ReactNode;
  children: React.ReactNode;
}

/** Icon-prefixed rounded-full field container. */
export const AuthInputRow: React.FC<AuthInputRowProps> = ({ icon, trailing, children }) => (
  <div className="relative">
    {icon ? (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-earth/45"
      >
        {icon}
      </span>
    ) : null}
    {children}
    {trailing}
  </div>
);

/** Subtle horizontal divider matching Toss + Ebolt rhythm. */
export const AuthDottedDivider: React.FC<{ label?: string; dimmed?: boolean }> = ({
  label = 'Or continue with',
  dimmed = false,
}) => (
  <div
    className={`my-5 flex items-center gap-3 transition-opacity ${dimmed ? 'opacity-50' : ''}`}
  >
    <div className="h-px flex-1 border-t border-dotted border-border-subtle" />
    <span className="text-caption font-medium text-earth/60">{label}</span>
    <div className="h-px flex-1 border-t border-dotted border-border-subtle" />
  </div>
);

interface GoogleProviderTileProps {
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
}

const OfficialGoogleMark: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    className="h-5 w-5 shrink-0"
    aria-hidden="true"
  >
    <path
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      // theme-lint-ignore: official Google brand mark must remain unaltered per Google branding guidelines
      fill="#4285F4"
    />
    <path
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      // theme-lint-ignore: official Google brand mark must remain unaltered per Google branding guidelines
      fill="#34A853"
    />
    <path
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      // theme-lint-ignore: official Google brand mark must remain unaltered per Google branding guidelines
      fill="#FBBC05"
    />
    <path
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      // theme-lint-ignore: official Google brand mark must remain unaltered per Google branding guidelines
      fill="#EA4335"
    />
  </svg>
);

/** Elevated white rounded-full provider button using the official Google mark. */
export const GoogleProviderTile: React.FC<GoogleProviderTileProps> = ({
  onClick,
  disabled = false,
  loading = false,
  fullWidth = false,
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-busy={loading}
    aria-label="Continue with Google"
    title="Continue with Google"
    className={`inline-flex min-h-touch items-center justify-center gap-2 rounded-full border border-border-subtle bg-surface-card px-5 py-3 text-body-2 font-medium text-earth shadow-sm transition-all hover:border-earth/35 hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50 ${
      fullWidth ? 'w-full' : ''
    }`}
  >
    {loading ? (
      <Loader className="h-4 w-4 animate-spin text-earth/60" aria-label="Connecting to Google" />
    ) : (
      <>
        <OfficialGoogleMark />
        <span>Google</span>
      </>
    )}
  </button>
);
