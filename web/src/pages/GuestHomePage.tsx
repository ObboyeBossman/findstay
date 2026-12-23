import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  X,
} from '../components/icons';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { HomePlaceRowsSkeleton } from '../components/PortalShimmers';
import { useRouteLoadingGate } from '../components/routeLoaderStore';
import { StayCard } from '../components/StayCard';
import { InlineError } from '../components/ui';
import { useAuth, useBecomeHost } from '../features/identity';
import { useWishlist } from '../features/listing/useWishlist';
import { readCache, writeCache } from '../lib/resourceCache';
import { scrollPageToTop } from '../lib/scroll';
import {
  fetchPublicProperties,
  filterPublicListings,
  formatGhsPesewas,
  searchPublicProperties,
  shortAccommodationTypeLabel,
  type PublicListingProjection,
} from '../features/listing';

const INSPIRATION_DESTINATIONS: Array<{ city: string; subtitle: string }> = [
  { city: 'Takoradi', subtitle: 'Hostels & Beachfront Flats' },
  { city: 'Kumasi', subtitle: 'Campus Housing & Condos' },
  { city: 'Accra', subtitle: 'Serviced Apartments & Suites' },
  { city: 'Tema', subtitle: 'Residential Rentals' },
  { city: 'Cape Coast', subtitle: 'Student Hostels & Cottages' },
  { city: 'Aburi', subtitle: 'Mountain Cabins & Homes' },
];

const PLACE_ORDER = ['Takoradi', 'Accra', 'Kumasi', 'Cape Coast', 'Tema', 'Aburi'] as const;
const ROW_PAGE_SIZE = 5;
const ROW_STEP = 3;

export const GuestHomePage: React.FC = () => {
  const { session, canAccessOwnerPortal } = useAuth();
  const { becomingHost, startHosting } = useBecomeHost();
  const { savedIds, toggleSaved } = useWishlist();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawInitMax = searchParams.get('max');
  const initialQuery = (searchParams.get('q') ?? '').trim();
  const initialCity = (searchParams.get('city') ?? '').trim();
  const initialType = searchParams.get('type') ?? 'ALL';
  const initialSort = searchParams.get('sort') ?? 'price_asc';
  const initialPageValue = Number(searchParams.get('page') ?? '0');
  const initialSearchPage = Number.isInteger(initialPageValue) && initialPageValue >= 0
    ? initialPageValue
    : 0;
  const initCacheKey = initialQuery
    ? `public:search:${initialQuery}:${initialCity}:${initialType}:${initialSort}:${initialSearchPage}:${rawInitMax ? Number(rawInitMax) : 'all'}`
    : `public:listings:${rawInitMax ? Number(rawInitMax) : 'all'}`;
  const initialPublicCached = readCache<PublicListingProjection[]>(initCacheKey);

  const [listings, setListings] = useState<PublicListingProjection[]>(
    () => initialPublicCached ?? [],
  );
  const [loading, setLoading] = useState(!initialPublicCached);
  const [error, setError] = useState<string | null>(null);
  const [searchTotalElements, setSearchTotalElements] = useState(0);
  const [searchTotalPages, setSearchTotalPages] = useState(0);

  const [rowOffsets, setRowOffsets] = useState<Record<string, number>>({});

  useEffect(() => {
    if (hash === '#destinations') {
      document.getElementById('destinations')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [hash]);

  const searchQuery = (searchParams.get('q') ?? '').trim();
  const selectedCity = (searchParams.get('city') ?? '').trim();
  const selectedType = searchParams.get('type') ?? 'ALL';
  const rawPage = Number(searchParams.get('page') ?? '0');
  const searchPage = Number.isInteger(rawPage) && rawPage >= 0 ? rawPage : 0;
  const requestedSort = searchParams.get('sort') ?? 'price_asc';
  const selectedSort = ['price_asc', 'price_desc', 'distance', 'rating', 'newest'].includes(requestedSort)
    ? (requestedSort as 'price_asc' | 'price_desc' | 'distance' | 'rating' | 'newest')
    : 'price_asc';
  const rawMax = searchParams.get('max');
  const maxBudgetPesewas = rawMax ? Number(rawMax) : null;
  const savedOnly = searchParams.get('saved') === '1';

  const publicCacheKey = searchQuery
    ? `public:search:${searchQuery}:${selectedCity}:${selectedType}:${selectedSort}:${searchPage}:${maxBudgetPesewas ?? 'all'}`
    : `public:listings:${maxBudgetPesewas ?? 'all'}`;
  useRouteLoadingGate(loading);

  useEffect(() => {
    const cached = searchQuery ? null : readCache<PublicListingProjection[]>(publicCacheKey);
    if (cached) {
      setListings(cached);
      setError(null);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    const request = searchQuery
      ? searchPublicProperties({
          q: searchQuery,
          town: selectedCity || undefined,
          type: selectedType,
          maxPesewas: maxBudgetPesewas ?? undefined,
          sort: selectedSort,
          size: 20,
          page: searchPage,
        }).then((result) => {
          if (!active) return;
          setListings(result.items);
          setSearchTotalElements(result.totalElements);
          setSearchTotalPages(result.totalPages);
        })
      : fetchPublicProperties({
          maxPesewas: maxBudgetPesewas ?? undefined,
        }).then((items) => {
          if (!active) return;
          writeCache(publicCacheKey, items);
          setListings(items);
          setSearchTotalElements(0);
          setSearchTotalPages(0);
        });

    request
      .catch(() => {
        if (active) setError('Unable to load verified stays right now. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    maxBudgetPesewas,
    publicCacheKey,
    searchQuery,
    searchPage,
    selectedCity,
    selectedSort,
    selectedType,
  ]);

  const filteredListings = useMemo(
    () =>
      filterPublicListings(listings, {
        type: selectedType,
        city: selectedCity,
        maxPesewas: maxBudgetPesewas,
        savedOnly,
        savedIds,
        query: searchQuery,
      }),
    [listings, selectedType, selectedCity, maxBudgetPesewas, savedOnly, savedIds, searchQuery],
  );

  const hasActiveFilters =
    selectedType !== 'ALL' ||
    Boolean(selectedCity) ||
    maxBudgetPesewas !== null ||
    savedOnly ||
    Boolean(searchQuery);

  const clearAllFilters = () => {
    setSearchParams({});
  };

  const setSearchPage = (page: number) => {
    const next = new URLSearchParams(searchParams);
    if (page <= 0) next.delete('page');
    else next.set('page', String(page));
    setSearchParams(next);
  };

  const placeRows = useMemo(() => {
    const groups = new Map<string, PublicListingProjection[]>();
    for (const stay of filteredListings) {
      const key = stay.town?.trim() || 'Other Places';
      const bucket = groups.get(key) ?? [];
      bucket.push(stay);
      groups.set(key, bucket);
    }

    const orderMap = new Map<string, number>(
      PLACE_ORDER.map((place, index) => [place.toLowerCase(), index]),
    );

    return Array.from(groups.entries())
      .sort(([a], [b]) => {
        const rankA = orderMap.get(a.toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
        const rankB = orderMap.get(b.toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
        if (rankA !== rankB) return rankA - rankB;
        return a.localeCompare(b);
      })
      .map(([place, items]) => ({ place, items }));
  }, [filteredListings]);

  useEffect(() => {
    setRowOffsets({});
  }, [selectedType, selectedCity, maxBudgetPesewas, savedOnly, searchQuery]);

  const stepPlaceRow = (place: string, direction: -1 | 1, totalItems: number) => {
    setRowOffsets((prev) => {
      const current = prev[place] ?? 0;
      const maxOffset = Math.max(0, totalItems - ROW_PAGE_SIZE);
      const next =
        direction === 1
          ? Math.min(current + ROW_STEP, maxOffset)
          : Math.max(0, current - ROW_STEP);
      if (next === current) return prev;
      return { ...prev, [place]: next };
    });
  };

  return (
    <section
      id="browse-stays"
      aria-label="Featured accommodations"
      className="fs-warm-section min-h-full overflow-x-hidden text-earth"
    >
      <div className="w-full space-y-8 pb-24 pt-5 sm:pb-16">
            {/* Active filter indicator (only shown when filters are selected) */}
            {hasActiveFilters ? (
              <div className="flex flex-wrap items-center gap-2.5">
                {savedOnly ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-olive bg-olive px-3.5 py-1.5 text-caption font-semibold text-on-brand shadow-sm">
                    <span>Saved</span>
                  </span>
                ) : null}
                {selectedType !== 'ALL' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-olive bg-olive px-3.5 py-1.5 text-caption font-semibold text-on-brand shadow-sm">
                    <span>{shortAccommodationTypeLabel(selectedType)}</span>
                  </span>
                ) : null}
                {selectedCity ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-olive bg-olive px-3.5 py-1.5 text-caption font-semibold text-on-brand shadow-sm">
                    <span>{selectedCity}</span>
                  </span>
                ) : null}
                {searchQuery ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-olive bg-olive px-3.5 py-1.5 text-caption font-semibold text-on-brand shadow-sm">
                    <span>{searchQuery}</span>
                  </span>
                ) : null}
                {maxBudgetPesewas !== null ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-olive bg-olive px-3.5 py-1.5 text-caption font-semibold text-on-brand shadow-sm">
                    <span>Up to {formatGhsPesewas(maxBudgetPesewas)}</span>
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3.5 py-1.5 text-caption font-semibold text-earth shadow-sm transition-colors hover:border-border-subtle hover:bg-olive hover:text-on-brand"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear filters</span>
                </button>
              </div>
            ) : null}

            {error ? <InlineError id="guest-home-error" message={error} /> : null}

            {/* Airbnb-Style Place Rows with Compact "Business Day" Style Cards (5 per row on desktop) */}
            {loading ? (
              <HomePlaceRowsSkeleton rows={2} cardsPerRow={5} />
            ) : filteredListings.length === 0 ? (
              <div className="mx-auto flex max-w-sm flex-col items-center px-4 py-8 text-center">
                <Building2 className="mb-2 h-6 w-6 text-earth/70" aria-hidden="true" />
                <h3 className="font-display text-body-1 font-bold text-earth">
                  {hasActiveFilters ? 'No matching stays' : 'No stays published yet'}
                </h3>
                <p className="mt-1 text-caption text-earth/65">
                  {hasActiveFilters
                    ? 'Try another city, budget, or reset your filters.'
                    : 'Published verified stays will appear here.'}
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
                    className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-olive px-3.5 py-1.5 text-caption font-semibold text-on-brand transition-colors hover:bg-olive-hover"
                  >
                    <span>
                      {hasActiveFilters
                        ? 'Reset'
                        : canAccessOwnerPortal
                          ? 'Add stay'
                          : 'List stay'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="space-y-6 sm:space-y-8">
                {placeRows.map((group) => {
                  const maxOffset = Math.max(0, group.items.length - ROW_PAGE_SIZE);
                  const offset = Math.min(rowOffsets[group.place] ?? 0, maxOffset);
                  const canGoPrev = offset > 0;
                  const canGoNext = offset < maxOffset;

                  return (
                    <section
                      key={group.place}
                      aria-label={`Stays in ${group.place}`}
                      className="space-y-2.5 sm:space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 sm:gap-4">
                        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                          <button
                            type="button"
                            disabled={!canGoPrev}
                            onClick={() => stepPlaceRow(group.place, -1, group.items.length)}
                            aria-label={`Previous stays in ${group.place}`}
                            className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all sm:inline-flex ${
                              canGoPrev
                                ? 'border-border-subtle bg-surface-card text-earth shadow-sm hover:border-border-subtle hover:bg-olive hover:text-on-brand'
                                : 'cursor-not-allowed border-border-subtle bg-surface-card/75 text-earth/35'
                            }`}
                          >
                            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                          </button>

                          <h2 className="truncate font-display text-body-1 font-semibold tracking-tight text-earth sm:text-subtitle">
                            {savedOnly ? `Saved stays in ${group.place}` : `Stays in ${group.place}`}
                          </h2>

                          <button
                            type="button"
                            disabled={!canGoNext}
                            onClick={() => stepPlaceRow(group.place, 1, group.items.length)}
                            aria-label={`Next stays in ${group.place}`}
                            className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all sm:inline-flex ${
                              canGoNext
                                ? 'border-border-subtle bg-surface-card text-earth shadow-sm hover:border-border-subtle hover:bg-olive hover:text-on-brand'
                                : 'cursor-not-allowed border-border-subtle bg-surface-card/75 text-earth/35'
                            }`}
                          >
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        <Link
                          to={`/stays/${encodeURIComponent(group.place.toLowerCase())}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border-subtle bg-surface-card px-3 py-1 text-micro font-semibold text-earth shadow-sm transition-colors hover:border-border-subtle hover:bg-olive hover:text-on-brand sm:gap-1.5 sm:px-4 sm:py-1.5 sm:text-caption"
                        >
                          <span>See All</span>
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>

                      <div className="fs-no-scrollbar flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:gap-3 sm:overflow-visible sm:pb-0 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                        {group.items.map((stay, idx) => {
                          const inDesktopPage = idx >= offset && idx < offset + ROW_PAGE_SIZE;
                          return (
                            <div
                              key={stay.propertyId}
                              className={`w-40 shrink-0 snap-start sm:w-auto ${
                                inDesktopPage ? '' : 'sm:hidden'
                              }`}
                            >
                              <StayCard
                                stay={stay}
                                isSaved={Boolean(savedIds[stay.propertyId])}
                                onToggleSaved={toggleSaved}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}

            {searchQuery && searchTotalPages > 1 ? (
              <nav
                aria-label="Search results pages"
                className="flex flex-wrap items-center justify-center gap-3"
              >
                <button
                  type="button"
                  disabled={searchPage === 0 || loading}
                  onClick={() => setSearchPage(searchPage - 1)}
                  className="inline-flex min-h-touch items-center gap-1 rounded-full border border-border-subtle bg-surface-card px-4 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Previous
                </button>
                <span className="text-caption text-earth/70">
                  Page {searchPage + 1} of {searchTotalPages} · {searchTotalElements} stays
                </span>
                <button
                  type="button"
                  disabled={searchPage + 1 >= searchTotalPages || loading}
                  onClick={() => setSearchPage(searchPage + 1)}
                  className="inline-flex min-h-touch items-center gap-1 rounded-full border border-border-subtle bg-surface-card px-4 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </nav>
            ) : null}

            {/* Curated Destinations (same warm stone-cream mobile UI section) */}
            <div
              id="destinations"
              aria-label="Popular destinations in Ghana"
              className="scroll-mt-topbar space-y-8 border-t border-border-subtle pt-14 md:scroll-mt-navbar"
            >
              <div className="space-y-2 text-center">
                <h2 className="font-display text-heading-3 font-normal tracking-tight text-earth sm:text-heading-2">
                  Curated Destinations
                </h2>
                <p className="text-body-2 text-earth/65">
                  Jump straight to verified stays across Ghana&apos;s top neighbourhoods
                </p>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {INSPIRATION_DESTINATIONS.map((dest) => (
                  <button
                    key={dest.city}
                    type="button"
                    onClick={() => {
                      setSearchParams({ city: dest.city });
                      scrollPageToTop();
                    }}
                    className="group flex items-center justify-between gap-4 rounded-3xl border border-border-subtle bg-surface-card p-6 text-left shadow-sm transition-all hover:border-border-subtle hover:shadow-md"
                  >
                    <div className="min-w-0">
                      <p className="font-display text-body-1 font-semibold text-earth">
                        {dest.city}
                      </p>
                      <p className="mt-0.5 truncate text-caption text-earth/65">
                        {dest.subtitle}
                      </p>
                    </div>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border-subtle bg-ivory text-earth transition-colors group-hover:border-olive group-hover:bg-olive group-hover:text-on-brand">
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Clean 3-Column Footer with explicit Back to Hero action */}
            <footer className="space-y-8 border-t border-border-subtle pt-10">
              <div className="grid grid-cols-1 gap-8 sm:grid-cols-3">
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
                    Property Owners
                  </h3>
                  <ul className="space-y-2.5 text-caption text-earth/75">
                    <li>
                      <button
                        type="button"
                        disabled={becomingHost}
                        onClick={() => void startHosting()}
                        className="hover:text-earth hover:underline disabled:opacity-60"
                      >
                        List Your Property
                      </button>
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
                        Owner Portal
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
                      <Link to="/welcome" className="hover:text-earth hover:underline">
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

              <div className="flex flex-col gap-4 border-t border-border-subtle pt-6 text-caption text-earth/70 sm:flex-row sm:items-center sm:justify-between">
                <p>© 2026 FINDSTAY. All rights reserved.</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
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
            </footer>
          </div>
        </section>
  );
};
