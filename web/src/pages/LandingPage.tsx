import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import heroFeaturedVillaUrl from '../assets/hero-featured-villa.jpg';
import heroGhanaTownhouseUrl from '../assets/hero-ghana-townhouse.jpg';
import heroFamilyStayUrl from '../assets/hero-family-stay.jpg';
import { BrandMark } from '../components/BrandMark';
import { useAuth, useBecomeHost } from '../features/identity';

const COLLAGE_SLOTS: ReadonlyArray<readonly [number, number, number, number]> = [
  [39, 27, 169, 184],
  [218, 72, 169, 170],
  [10, 220, 226, 143],
];
const COLLAGE_SWAP_INTERVAL = 3500;
const COLLAGE_WIDTH = 390;
const COLLAGE_HEIGHT = 363;

const HERO_MOSAIC_SLIDES = [
  {
    id: 'featured-palm-villa',
    title: 'East Legon, Accra',
    subtitle: 'Palm-lined villas',
    town: 'East Legon',
    imageUrl: heroFeaturedVillaUrl,
    focus: '50% 45%',
  },
  {
    id: 'family-home-stay',
    title: 'Airport Hills, Accra',
    subtitle: 'Family residences',
    town: 'Airport Hills',
    imageUrl: heroFamilyStayUrl,
    focus: '50% 28%',
  },
  {
    id: 'ghana-townhouse-cantonments',
    title: 'Cantonments, Accra',
    subtitle: 'Gated townhouses',
    town: 'Cantonments',
    imageUrl: heroGhanaTownhouseUrl,
    focus: '35% 45%',
  },
] as const;

function collageBox(x: number, y: number, w: number, h: number): React.CSSProperties {
  return {
    left: `${(x / COLLAGE_WIDTH) * 100}%`,
    top: `${(y / COLLAGE_HEIGHT) * 100}%`,
    width: `${(w / COLLAGE_WIDTH) * 100}%`,
    height: `${(h / COLLAGE_HEIGHT) * 100}%`,
  };
}

const CollageStar: React.FC<{ style: React.CSSProperties }> = ({ style }) => (
  <svg
    viewBox="0 0 20 20"
    style={style}
    fill="currentColor"
    aria-hidden="true"
    className="pointer-events-none absolute text-status-success-border"
  >
    <path d="M10 0Q12 8 20 10Q12 12 10 20Q8 12 0 10Q8 8 10 0Z" />
  </svg>
);

const CollageRings: React.FC<{ count: number; className?: string }> = ({
  count,
  className = '',
}) => (
  <svg
    viewBox={`0 0 ${20 + (count - 1) * 12} 20`}
    fill="none"
    stroke="currentColor"
    strokeWidth={count > 2 ? 1.2 : 2}
    aria-hidden="true"
    className={className}
  >
    {Array.from({ length: count }, (_, i) => (
      <ellipse key={i} cx={10 + i * 12} cy="10" rx="9" ry="8.5" />
    ))}
  </svg>
);

export const LandingPage: React.FC = () => {
  const { session, canAccessOwnerPortal } = useAuth();
  const { becomingHost, startHosting } = useBecomeHost('/owner/listings');
  const [collageStep, setCollageStep] = useState(0);
  const [collagePaused, setCollagePaused] = useState(false);

  useEffect(() => {
    if (collagePaused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setCollageStep((s) => s + 1);
    }, COLLAGE_SWAP_INTERVAL);
    return () => window.clearInterval(timer);
  }, [collagePaused]);

  return (
    <section
      aria-label="FindStay marketing overview"
      className="flex min-h-screen w-full flex-col bg-canvas text-earth"
    >
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-3.5 py-3.5 sm:px-8 sm:py-5 lg:px-10">
        {/* Minimal Hero Bar */}
        <header aria-label="Hero navigation" className="flex items-center justify-between gap-2 sm:gap-4">
          <BrandMark />

          <nav aria-label="Quick links" className="flex items-center gap-3.5 sm:gap-9">
            <Link
              to="/"
              className="whitespace-nowrap text-micro font-medium text-earth/80 transition-colors hover:text-earth sm:text-body-2"
            >
              Stays
            </Link>
            <Link
              to="/#destinations"
              className="whitespace-nowrap text-micro font-medium text-earth/80 transition-colors hover:text-earth sm:text-body-2"
            >
              Places
            </Link>
            <Link
              to={session ? '/profile' : '/auth/sign-in'}
              className="whitespace-nowrap text-micro font-medium text-earth/80 transition-colors hover:text-earth sm:text-body-2"
            >
              {session ? 'Account' : 'Login'}
            </Link>
          </nav>
        </header>

        <div className="my-auto py-4 sm:py-6">
          {/* Top Centered Statement Headline + Dotted Waypoint Line */}
          <div className="mx-auto flex max-w-4xl flex-col items-center text-center">
            <h1 className="font-display text-heading-3 font-normal tracking-tight text-earth sm:text-heading-2">
              <span className="block sm:-translate-x-10">Find Your Stay,</span>
              <span className="block sm:translate-x-12">Feel at Home</span>
            </h1>

            <div
              aria-hidden="true"
              className="mt-2.5 flex items-center gap-2 text-status-info-fg"
            >
              <span className="h-2 w-2 rotate-45 rounded-sm bg-status-info-border" />
              <span className="w-28 border-t-2 border-dashed border-status-info-border sm:w-44" />
              <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-status-info-fg">
                <span className="h-2 w-2 rounded-full bg-status-info-fg" />
              </span>
            </div>
          </div>

          {/* Balanced 2-Column Split: Editorial Copy + Stats (left) & 3-Image Collage (right) */}
          <div className="mt-4 grid grid-cols-1 items-center gap-8 lg:mt-5 lg:grid-cols-12 lg:gap-10">
            {/* Left Copy Column */}
            <div className="space-y-5 lg:col-span-6 lg:pr-4">
              <h2 className="font-display text-heading-3 font-normal leading-tight tracking-tight text-earth sm:text-heading-2">
                Not Your Ordinary
                <span className="block">Rental Listing</span>
              </h2>

              <p className="max-w-lg text-body-2 leading-relaxed text-earth/70 sm:text-body-1">
                We curate Ghana Card-verified homes, apartments, and hostels with transparent GHS
                pricing and escrow protection.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1 sm:gap-3.5">
                <Link
                  to="/"
                  className="inline-flex items-center gap-2 rounded-full bg-olive px-5 py-2 text-caption font-semibold text-on-brand shadow-sm transition-colors hover:bg-olive-hover sm:px-7 sm:py-3 sm:text-body-2"
                >
                  <span>Book a Stay</span>
                </Link>
                <button
                  type="button"
                  disabled={becomingHost}
                  onClick={() => void startHosting()}
                  className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface-card px-5 py-2 text-caption font-semibold text-earth transition-colors hover:border-border-subtle hover:bg-surface-hover disabled:opacity-60 sm:px-7 sm:py-3 sm:text-body-2"
                >
                  <span>{canAccessOwnerPortal ? 'Manage Stays' : 'List Property'}</span>
                </button>
              </div>

              {/* Compact Trust Stats Row */}
              <div className="flex flex-wrap items-center gap-4 pt-4 sm:gap-9 sm:pt-6">
                <div>
                  <p className="font-display text-heading-4 font-bold text-earth">100%</p>
                  <p className="text-caption text-earth/60">ID-verified owners</p>
                </div>
                <div className="h-9 w-px bg-border-subtle" aria-hidden="true" />
                <div>
                  <p className="font-display text-heading-4 font-bold text-earth">GHS</p>
                  <p className="text-caption text-earth/60">MoMo &amp; escrow safe</p>
                </div>
                <div className="h-9 w-px bg-border-subtle" aria-hidden="true" />
                <div className="flex flex-col items-start gap-0.5">
                  <div className="flex h-8 items-center text-earth">
                    <CollageRings count={2} className="h-5 w-9" />
                  </div>
                  <p className="text-caption text-earth/60">Escrow protected</p>
                </div>
              </div>
            </div>

            {/* Right 3-Image Collage (rotating through 390x363 slots, pauses on hover) */}
            <div
              onMouseEnter={() => setCollagePaused(true)}
              onMouseLeave={() => setCollagePaused(false)}
              className="fs-collage-stage relative mx-auto w-full max-w-lg lg:col-span-6 lg:mx-0"
            >
              {HERO_MOSAIC_SLIDES.map((slide, i) => {
                const [x, y, w, h] = COLLAGE_SLOTS[(i + collageStep) % COLLAGE_SLOTS.length];
                return (
                  <Link
                    key={slide.id}
                    to={`/?q=${encodeURIComponent(slide.town)}`}
                    aria-label={slide.title}
                    style={collageBox(x, y, w, h)}
                    className="fs-collage-photo group absolute block overflow-hidden bg-surface-muted focus-visible:outline-none"
                  >
                    <img
                      src={slide.imageUrl}
                      alt={slide.title}
                      style={{ objectPosition: slide.focus }}
                      className="block h-full w-full object-cover transition-transform duration-base group-hover:scale-105"
                    />
                  </Link>
                );
              })}

              {/* Top-Right Circular Arrow Bubble Cutout */}
              <Link
                to="/"
                aria-label="Explore stays"
                style={collageBox(176, -5, 64, 64)}
                className="fs-collage-bubble absolute z-raised flex items-center justify-center rounded-full bg-status-info-border text-on-brand transition-transform duration-base hover:scale-105"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  aria-hidden="true"
                  className="h-2/5 w-2/5"
                >
                  <path d="M4 5Q14 8 19 19M9 19h10V9" />
                </svg>
              </Link>

              {/* Bottom-Left Overlapping-Rings Pill Cutout */}
              <div
                aria-hidden="true"
                style={collageBox(138, 211, 110, 62)}
                className="fs-collage-bubble pointer-events-none absolute z-raised flex items-center justify-center rounded-full bg-olive text-on-brand"
              >
                <CollageRings count={4} className="h-auto w-3/5" />
              </div>

              {/* Decorative 4-Point Stars & Dots */}
              <CollageStar style={collageBox(0, 147, 20, 20)} />
              <CollageStar style={collageBox(269, 271, 20, 20)} />
              <span
                aria-hidden="true"
                style={collageBox(339, 33, 14, 14)}
                className="pointer-events-none absolute rounded-full bg-olive/35"
              />
              <span
                aria-hidden="true"
                style={collageBox(317, 305, 22, 22)}
                className="pointer-events-none absolute rounded-full bg-status-info-border"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
