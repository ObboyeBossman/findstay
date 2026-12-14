import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  BedDouble,
  Building2,
  ChevronDown,
  Globe,
  Heart,
  Home,
  LayoutGrid,
  MapPin,
  Search,
  Wifi,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { InlineError, useToast } from '../components/ui';
import { useAuth } from '../features/identity';
import {
  fetchCatalogReference,
  fetchPublicProperties,
  formatGhsPesewas,
  type CatalogReferenceResponse,
  type PublicListingProjection,
} from '../features/listing';

const PRICE_OPTIONS: Array<{ label: string; maxPesewas: number | null }> = [
  { label: 'Any Price', maxPesewas: null },
  { label: 'Up to GH₵ 350', maxPesewas: 35_000 },
  { label: 'Up to GH₵ 600', maxPesewas: 60_000 },
  { label: 'Up to GH₵ 1,000', maxPesewas: 100_000 },
];

const INSPIRATION_DESTINATIONS: Array<{ city: string; subtitle: string }> = [
  { city: 'Takoradi', subtitle: 'Hostels & Beachfront Flats' },
  { city: 'Kumasi', subtitle: 'Campus Housing & Condos' },
  { city: 'Accra', subtitle: 'Serviced Apartments & Suites' },
  { city: 'Tema', subtitle: 'Residential Rentals' },
  { city: 'Cape Coast', subtitle: 'Student Hostels & Cottages' },
  { city: 'Aburi', subtitle: 'Mountain Cabins & Homes' },
  { city: 'Sunyani', subtitle: 'Private Chambers & Flats' },
  { city: 'Tamale', subtitle: 'Town Houses & Hostels' },
];

const FALLBACK_CATEGORIES = [
  { code: 'ALL', name: 'All' },
  { code: 'ONE_BEDROOM_APARTMENT', name: 'Apartments' },
  { code: 'DOUBLE_ROOM', name: 'Hostels' },
  { code: 'SUITE', name: 'Suites' },
  { code: 'ENTIRE_HOUSE', name: 'Houses' },
  { code: 'STUDIO', name: 'Studios' },
];

function categoryIcon(code: string): LucideIcon {
  switch (code) {
    case 'ALL':
      return Globe;
    case 'ONE_BEDROOM_APARTMENT':
    case 'TWO_BEDROOM_APARTMENT':
      return Home;
    case 'ENTIRE_HOUSE':
      return Home;
    case 'DOUBLE_ROOM':
      return Building2;
    case 'SUITE':
    case 'SINGLE_ROOM':
      return BedDouble;
    case 'STUDIO':
      return LayoutGrid;
    default:
      return Building2;
  }
}

function shortTypeLabel(code: string | null, fallback?: string): string {
  switch (code) {
    case 'ONE_BEDROOM_APARTMENT':
      return 'Apartments';
    case 'TWO_BEDROOM_APARTMENT':
      return '2-Bed';
    case 'ENTIRE_HOUSE':
      return 'Houses';
    case 'DOUBLE_ROOM':
      return 'Hostels';
    case 'SINGLE_ROOM':
      return 'Rooms';
    case 'STUDIO':
      return 'Studios';
    case 'SUITE':
      return 'Suites';
    default:
      return fallback ?? 'Stay';
  }
}

/**
 * Guest Marketplace Home (`/`) arranged with:
 * 1. Centered 3-part pill search bar (Where · Property Type · Price Range + circular search CTA)
 * 2. Centered category filter pill strip
 * 3. Popular accommodations section with 4-column card grid and trailing "See all" card
 */
export const GuestHomePage: React.FC = () => {
  const { showToast } = useToast();
  const { session, canAccessOwnerPortal } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [reference, setReference] = useState<CatalogReferenceResponse | null>(null);
  const [listings, setListings] = useState<PublicListingProjection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [whereInput, setWhereInput] = useState(() => searchParams.get('q') ?? '');
  const [selectedType, setSelectedType] = useState<string>(
    () => searchParams.get('type') ?? 'ALL',
  );
  const [maxBudgetPesewas, setMaxBudgetPesewas] = useState<number | null>(null);
  const [showAllListings, setShowAllListings] = useState(false);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  const searchQuery = (searchParams.get('q') ?? '').trim().toLowerCase();
  const savedOnly = searchParams.get('saved') === '1';

  useEffect(() => {
    setWhereInput(searchParams.get('q') ?? '');
    setSelectedType(searchParams.get('type') ?? 'ALL');
  }, [searchParams]);

  const updateSelectedType = (nextType: string) => {
    setSelectedType(nextType);
    const next = new URLSearchParams(searchParams);
    if (nextType === 'ALL') {
      next.delete('type');
    } else {
      next.set('type', nextType);
    }
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    let active = true;
    fetchCatalogReference()
      .then((ref) => {
        if (active) setReference(ref);
      })
      .catch(() => {
        // Non-blocking: fallback category pills remain available
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetchPublicProperties({
      maxPesewas: maxBudgetPesewas ?? undefined,
    })
      .then((items) => {
        if (active) setListings(items);
      })
      .catch(() => {
        if (active) setError('Unable to load verified stays right now. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [maxBudgetPesewas]);

  const filteredListings = useMemo(() => {
    return listings.filter((item) => {
      if (selectedType !== 'ALL' && item.accommodationTypeCode !== selectedType) {
        return false;
      }
      if (savedOnly && !savedIds[item.propertyId]) {
        return false;
      }
      if (searchQuery) {
        const haystack = [
          item.name,
          item.areaName,
          item.town,
          item.description,
          item.accommodationTypeCode,
          ...(item.amenities ?? []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(searchQuery)) return false;
      }
      return true;
    });
  }, [listings, selectedType, savedOnly, savedIds, searchQuery]);

  const hasActiveFilters =
    selectedType !== 'ALL' ||
    maxBudgetPesewas !== null ||
    savedOnly ||
    Boolean(searchQuery);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = whereInput.trim();
    const next = new URLSearchParams(searchParams);
    if (trimmed) {
      next.set('q', trimmed);
    } else {
      next.delete('q');
    }
    setSearchParams(next);
    setShowAllListings(true);
  };

  const clearAllFilters = () => {
    setWhereInput('');
    setSelectedType('ALL');
    setMaxBudgetPesewas(null);
    setShowAllListings(true);
    setSearchParams({});
  };

  const toggleSaved = (listing: PublicListingProjection, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setSavedIds((prev) => {
      const next = !prev[listing.propertyId];
      showToast({
        variant: 'info',
        title: next ? 'Saved to wishlists' : 'Removed from wishlists',
        message: listing.name,
      });
      return { ...prev, [listing.propertyId]: next };
    });
  };

  const categoryTabs = useMemo(() => {
    if (!reference || reference.accommodationTypes.length === 0) {
      return FALLBACK_CATEGORIES;
    }
    return [
      { code: 'ALL', name: 'All' },
      ...reference.accommodationTypes.map((t) => ({
        code: t.code,
        name: shortTypeLabel(t.code, t.name),
      })),
    ];
  }, [reference]);

  const visibleListings = showAllListings
    ? filteredListings
    : filteredListings.slice(0, 3);

  return (
    <div className="space-y-4 pb-6 sm:space-y-8 sm:pb-8">
      {/* Sticky Floating Hero Search Pill */}
      <div className="sticky top-11 z-raised py-1 sm:top-14 sm:py-3">
        <form
          onSubmit={handleSearchSubmit}
          role="search"
          aria-label="Search accommodations across Ghana"
          className="mx-auto flex w-full max-w-sm flex-row items-center rounded-full border border-border-subtle bg-surface-card p-1 pl-3.5 shadow-md sm:max-w-xl sm:divide-x sm:divide-border-subtle sm:p-1.5 sm:pl-5 lg:max-w-2xl"
        >
          {/* WHERE */}
          <div className="flex min-w-0 flex-1 flex-col pr-2 sm:pr-3">
            <label
              htmlFor="home-search-where"
              className="hidden truncate text-nano font-bold uppercase tracking-wider text-earth/75 sm:block"
            >
              Where
            </label>
            <input
              id="home-search-where"
              type="search"
              value={whereInput}
              onChange={(e) => setWhereInput(e.target.value)}
              placeholder="Search stays in Ghana..."
              className="w-full min-w-0 bg-surface-card text-caption font-medium text-earth placeholder:text-earth/55 focus:outline-none"
            />
          </div>

          {/* TYPE (desktop / tablet) */}
          <div className="hidden min-w-0 flex-1 flex-col px-3 sm:flex">
            <label
              htmlFor="home-search-type"
              className="truncate text-nano font-bold uppercase tracking-wider text-earth/75"
            >
              Type
            </label>
            <div className="relative flex items-center">
              <select
                id="home-search-type"
                value={selectedType}
                onChange={(e) => updateSelectedType(e.target.value)}
                className="w-full min-w-0 appearance-none truncate bg-surface-card pr-5 text-caption font-semibold text-earth focus:outline-none"
              >
                <option value="ALL">Any</option>
                {categoryTabs
                  .filter((c) => c.code !== 'ALL')
                  .map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-0 h-3.5 w-3.5 text-earth/60"
                aria-hidden="true"
              />
            </div>
          </div>

          {/* BUDGET (desktop / tablet) */}
          <div className="hidden min-w-0 flex-1 flex-col px-3 sm:flex">
            <label
              htmlFor="home-search-price"
              className="truncate text-nano font-bold uppercase tracking-wider text-earth/75"
            >
              Budget
            </label>
            <div className="relative flex items-center">
              <select
                id="home-search-price"
                value={maxBudgetPesewas ?? ''}
                onChange={(e) =>
                  setMaxBudgetPesewas(e.target.value ? Number(e.target.value) : null)
                }
                className="w-full min-w-0 appearance-none truncate bg-surface-card pr-5 text-caption font-semibold text-earth focus:outline-none"
              >
                {PRICE_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.maxPesewas ?? ''}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-0 h-3.5 w-3.5 text-earth/60"
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Circular Search CTA */}
          <div className="flex shrink-0 items-center pl-1.5 sm:pl-2">
            <button
              type="submit"
              aria-label="Search accommodations"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-terracotta-dark text-on-brand shadow-sm transition-colors hover:bg-earth sm:h-10 sm:w-10"
            >
              <Search className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>

      {/* Category Pill Chips with Clean Outline Icons */}
      <section aria-label="Property categories">
        <div
          role="tablist"
          aria-label="Property categories"
          className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
        >
          {categoryTabs.map((cat) => {
            const active = selectedType === cat.code;
            const Icon = categoryIcon(cat.code);
            return (
              <button
                key={cat.code}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => updateSelectedType(cat.code)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-nano font-semibold transition-colors sm:px-3.5 sm:py-1.5 sm:text-caption ${
                  active
                    ? 'border-terracotta-dark bg-ivory text-terracotta-dark'
                    : 'border-border-subtle bg-surface-card text-earth hover:border-terracotta-dark hover:text-terracotta-dark'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-terracotta-dark' : 'text-earth/60'}`}
                  aria-hidden="true"
                />
                <span className="whitespace-nowrap">{cat.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section Header Row */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-body-1 font-bold text-earth sm:text-heading-4">
            {savedOnly
              ? 'Saved stays'
              : searchQuery
                ? `Results for “${searchParams.get('q')}”`
                : 'Popular stays in Ghana'}
          </h1>
          <p className="mt-0.5 text-micro text-earth/70 sm:text-caption">
            {loading
              ? 'Loading stays…'
              : 'Verified stays ready to book'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAllListings((prev) => !prev)}
          aria-label={showAllListings ? 'Show fewer listings' : 'See all listings'}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-subtle bg-surface-card text-earth shadow-sm transition-colors hover:bg-surface-hover sm:h-10 sm:w-10"
        >
          <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
        </button>
      </div>

      {error ? <InlineError id="guest-home-error" message={error} /> : null}

      {/* 2-Card Mobile / 4-Column Desktop Photo Card Grid + Trailing "See all" Card */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, idx) => (
            <div key={idx} className="animate-pulse space-y-2.5">
              <div className="aspect-square w-full rounded-2xl bg-surface-muted" />
              <div className="h-4 w-3/4 rounded bg-surface-muted" />
              <div className="h-3 w-1/2 rounded bg-surface-muted" />
              <div className="h-4 w-1/3 rounded bg-surface-muted" />
            </div>
          ))}
        </div>
      ) : filteredListings.length === 0 ? (
        <div className="mx-auto flex max-w-xs flex-col items-center py-4 text-center sm:py-6">
          <Building2
            className="mb-1.5 h-4 w-4 text-terracotta-dark"
            aria-hidden="true"
          />
          <h2 className="font-display text-body-2 font-bold text-earth">
            {hasActiveFilters ? 'No matching stays' : 'No stays yet'}
          </h2>
          <p className="mt-0.5 text-micro text-earth/65">
            {hasActiveFilters
              ? 'Try another search or reset filters.'
              : 'Published stays appear here.'}
          </p>
          {hasActiveFilters || canAccessOwnerPortal || !session ? (
            <button
              type="button"
              onClick={() => {
                if (hasActiveFilters) {
                  clearAllFilters();
                } else if (canAccessOwnerPortal) {
                  navigate('/owner/listings');
                } else {
                  navigate('/auth/sign-up?role=owner');
                }
              }}
              className="mt-2.5 inline-flex items-center gap-1 rounded-full border border-border-subtle px-3 py-1 text-micro font-semibold text-earth transition-colors hover:border-terracotta-dark hover:text-terracotta-dark"
            >
              <span>
                {hasActiveFilters
                  ? 'Reset'
                  : canAccessOwnerPortal
                    ? 'Add stay'
                    : 'List stay'}
              </span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : (
        <section
          aria-label="Popular accommodations"
          className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4"
        >
          {visibleListings.map((stay) => {
            const isSaved = Boolean(savedIds[stay.propertyId]);
            const hasWifi = stay.amenities?.includes('WIFI');
            const hasAc = stay.amenities?.includes('AIR_CONDITIONING');
            const hasPower = stay.amenities?.includes('BACKUP_POWER');

            return (
              <Link
                key={stay.propertyId}
                to={`/properties/${stay.propertyId}`}
                className="group block focus-visible:outline-none"
              >
                <article className="space-y-2.5">
                  <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-border-subtle bg-surface-muted">
                    {stay.coverPhotoUrl ? (
                      <img
                        src={stay.coverPhotoUrl}
                        alt={stay.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-base group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-ivory text-earth/55">
                        <Building2 className="h-10 w-10" aria-hidden="true" />
                        <span className="mt-2 text-caption font-medium">{stay.town}</span>
                      </div>
                    )}

                    {/* Top-left Accredited / Verified Badge */}
                    {stay.ownerVerified ? (
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-olive px-2.5 py-1 text-nano font-bold uppercase tracking-wider text-on-brand shadow-sm">
                        <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Verified</span>
                      </span>
                    ) : null}

                    {/* Top-right Save Heart */}
                    <button
                      type="button"
                      onClick={(e) => toggleSaved(stay, e)}
                      aria-label={isSaved ? `Remove ${stay.name} from wishlists` : `Save ${stay.name}`}
                      className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-surface-card/95 text-earth shadow-sm transition-colors hover:bg-surface-card"
                    >
                      <Heart
                        className={`h-4 w-4 ${isSaved ? 'fill-terracotta text-terracotta' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <h2 className="truncate text-caption font-bold uppercase tracking-wide text-earth group-hover:text-olive sm:text-body-2">
                      {stay.name}
                    </h2>

                    <p className="flex items-center gap-1 truncate text-caption text-earth/70">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-terracotta-dark" aria-hidden="true" />
                      <span className="truncate">
                        {[stay.areaName, stay.town].filter(Boolean).join(', ')}
                      </span>
                    </p>

                    {hasWifi || hasAc || hasPower ? (
                      <div className="flex flex-wrap items-center gap-2 text-micro text-earth/65">
                        {hasWifi ? (
                          <span className="inline-flex items-center gap-1">
                            <Wifi className="h-3 w-3 text-olive" aria-hidden="true" />
                            Wi-Fi
                          </span>
                        ) : null}
                        {hasAc ? (
                          <span className="inline-flex items-center gap-1">
                            <Wind className="h-3 w-3 text-olive" aria-hidden="true" />
                            AC
                          </span>
                        ) : null}
                        {hasPower ? (
                          <span className="inline-flex items-center gap-1">
                            <Zap className="h-3 w-3 text-olive" aria-hidden="true" />
                            Power
                          </span>
                        ) : null}
                      </div>
                    ) : null}

                    <p className="pt-0.5 text-body-2 text-earth">
                      <span className="font-bold">
                        {formatGhsPesewas(stay.fromPricePesewas)}
                      </span>{' '}
                      <span className="text-caption text-earth/70">/ night</span>
                    </p>
                  </div>
                </article>
              </Link>
            );
          })}

          {/* Trailing "See all" Card matching reference layout */}
          {!showAllListings ? (
            <button
              type="button"
              onClick={clearAllFilters}
              className="group flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-2xl border border-border-subtle bg-surface-card p-6 text-center shadow-sm transition-colors hover:border-terracotta-dark hover:bg-ivory/40"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ivory text-terracotta-dark transition-transform duration-base group-hover:scale-105">
                <Search className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="font-display text-body-2 font-bold text-earth">
                See all
              </span>
            </button>
          ) : null}
        </section>
      )}

      {/* Inspiration for future stays + 3-Column Footer */}
      <section
        aria-label="Inspiration for future stays"
        className="space-y-6 border-t border-border-subtle pt-6 sm:space-y-10 sm:pt-10"
      >
        <div className="space-y-4 sm:space-y-5">
          <h2 className="font-display text-body-1 font-bold text-earth sm:text-heading-5">
            Inspiration for future stays
          </h2>
          <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
            {INSPIRATION_DESTINATIONS.map((dest) => (
              <button
                key={dest.city}
                type="button"
                onClick={() => {
                  setWhereInput(dest.city);
                  setSearchParams({ q: dest.city });
                  setShowAllListings(true);
                  window.scrollTo(0, 0);
                }}
                className="group text-left transition-colors"
              >
                <p className="text-caption font-bold text-earth group-hover:text-terracotta-dark">
                  {dest.city}
                </p>
                <p className="mt-0.5 text-micro text-earth/65">
                  {dest.subtitle}
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* 3-Column Links: SUPPORT, HOSTING, FINDSTAY */}
        <div className="grid grid-cols-1 gap-8 border-t border-border-subtle pt-8 sm:grid-cols-3">
          <div className="space-y-3">
            <h3 className="text-micro font-bold uppercase tracking-wider text-earth">
              Support
            </h3>
            <ul className="space-y-2.5 text-caption text-earth/75">
              <li>
                <Link to="/privacy" className="hover:text-earth hover:underline">
                  Help Center
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-earth hover:underline">
                  Escrow Protection
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-earth hover:underline">
                  Cancellation Options
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-earth hover:underline">
                  Security Policy
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-micro font-bold uppercase tracking-wider text-earth">
              Hosting
            </h3>
            <ul className="space-y-2.5 text-caption text-earth/75">
              <li>
                <Link
                  to={
                    canAccessOwnerPortal
                      ? '/owner'
                      : session
                        ? '/profile?tab=organisation'
                        : '/auth/sign-up?role=owner'
                  }
                  className="hover:text-earth hover:underline"
                >
                  List Your Property
                </Link>
              </li>
              <li>
                <Link
                  to={canAccessOwnerPortal ? '/owner/verification' : '/auth/sign-up?role=owner'}
                  className="hover:text-earth hover:underline"
                >
                  Verified Manager Badges
                </Link>
              </li>
              <li>
                <Link
                  to={canAccessOwnerPortal ? '/owner' : '/auth/sign-up?role=owner'}
                  className="hover:text-earth hover:underline"
                >
                  Hosting Resources
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-earth hover:underline">
                  Community Forum
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-micro font-bold uppercase tracking-wider text-earth">
              FindStay
            </h3>
            <ul className="space-y-2.5 text-caption text-earth/75">
              <li>
                <Link to="/privacy" className="hover:text-earth hover:underline">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-earth hover:underline">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link to="/" className="hover:text-earth hover:underline">
                  About FindStay
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-earth hover:underline">
                  Digital Lease Agreements
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright & Locale Bar */}
        <div className="flex flex-col gap-3 border-t border-border-subtle pt-6 text-caption text-earth/70 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 FINDSTAY. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link to="/privacy" className="hover:text-earth hover:underline">
              Privacy
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/privacy" className="hover:text-earth hover:underline">
              Terms
            </Link>
            <span aria-hidden="true">·</span>
            <span>English (GH)</span>
            <span aria-hidden="true">·</span>
            <span className="font-bold text-earth">GHS (GH₵)</span>
          </div>
        </div>
      </section>
    </div>
  );
};
