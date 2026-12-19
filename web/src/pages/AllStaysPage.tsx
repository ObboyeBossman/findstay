import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Building2, X } from '../components/icons';
import { StayGridSkeleton } from '../components/PortalShimmers';
import { useRouteLoadingGate } from '../components/routeLoaderStore';
import { StayCard } from '../components/StayCard';
import { InlineError, useToast } from '../components/ui';
import { readCache, writeCache } from '../lib/resourceCache';
import {
  fetchPublicProperties,
  filterPublicListings,
  readSavedStayIds,
  SAVED_STAYS_EVENT,
  shortAccommodationTypeLabel,
  writeSavedStayIds,
  type PublicListingProjection,
} from '../features/listing';

const PLACES_FILTER_ORDER = ['Takoradi', 'Accra', 'Kumasi', 'Cape Coast', 'Tema', 'Aburi'] as const;

function normalizePlaceParam(raw: string | undefined): string {
  if (!raw) return '';
  const decoded = decodeURIComponent(raw).trim().toLowerCase();
  const known = PLACES_FILTER_ORDER.find((p) => p.toLowerCase() === decoded);
  return known ?? decodeURIComponent(raw).trim();
}

/**
 * Dedicated All-Listings view (`/stays` and `/stays/:place`) reached from each row's `See All` button.
 */
export const AllStaysPage: React.FC = () => {
  const { place } = useParams<{ place?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  const publicAllKey = 'public:listings:all';
  const initialCached = readCache<PublicListingProjection[]>(publicAllKey);

  const [listings, setListings] = useState<PublicListingProjection[]>(() => initialCached ?? []);
  const [loading, setLoading] = useState(!initialCached);
  const [error, setError] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>(() => readSavedStayIds());

  useRouteLoadingGate(loading);

  useEffect(() => {
    const syncSaved = () => setSavedIds(readSavedStayIds());
    window.addEventListener(SAVED_STAYS_EVENT, syncSaved);
    return () => window.removeEventListener(SAVED_STAYS_EVENT, syncSaved);
  }, []);

  useEffect(() => {
    const cached = readCache<PublicListingProjection[]>(publicAllKey);
    if (cached) {
      setListings(cached);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    fetchPublicProperties()
      .then((items) => {
        if (active) {
          writeCache(publicAllKey, items);
          setListings(items);
        }
      })
      .catch(() => {
        if (active) setError('Unable to load accommodations right now. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const routePlace = normalizePlaceParam(place);
  const queryCity = (searchParams.get('city') ?? '').trim();
  const selectedPlace = routePlace || queryCity;
  const selectedType = searchParams.get('type') ?? 'ALL';
  const rawMax = searchParams.get('max');
  const maxPesewas = rawMax ? Number(rawMax) : null;
  const savedOnly = searchParams.get('saved') === '1';
  const searchQuery = (searchParams.get('q') ?? '').trim();

  const filtered = useMemo(
    () =>
      filterPublicListings(listings, {
        city: selectedPlace,
        type: selectedType,
        maxPesewas,
        savedOnly,
        savedIds,
        query: searchQuery,
      }),
    [listings, selectedPlace, selectedType, maxPesewas, savedOnly, savedIds, searchQuery],
  );

  const toggleSaved = (listing: PublicListingProjection, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setSavedIds((prev) => {
      const next = !prev[listing.propertyId];
      const updated = { ...prev, [listing.propertyId]: next };
      writeSavedStayIds(updated);
      showToast({
        variant: 'info',
        title: next ? 'Saved to wishlists' : 'Removed from wishlists',
        message: listing.name,
      });
      return updated;
    });
  };

  return (
    <div className="fs-warm-section min-h-screen w-full text-earth">
      <div className="w-full space-y-6 pb-24 pt-6 sm:pb-16">
        {/* Top Breadcrumb & Quick Place Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to="/#browse-stays"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border-subtle bg-surface-card text-earth shadow-sm transition-colors hover:border-border-subtle hover:bg-olive hover:text-on-brand"
              aria-label="Back to Explore"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
            <div>
              <h1 className="font-display text-subtitle font-medium text-earth sm:text-heading-5">
                {selectedPlace ? `All stays in ${selectedPlace}` : 'All accommodations across Ghana'}
              </h1>
              <p className="text-caption text-earth/60">
                {loading
                  ? 'Loading accommodations...'
                  : `${filtered.length} ${filtered.length === 1 ? 'stay' : 'stays'} available`}
              </p>
            </div>
          </div>

          <div className="fs-no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:gap-2">
            <Link
              to="/stays"
              className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-micro font-medium shadow-sm transition-colors sm:px-3.5 sm:py-1.5 sm:text-caption ${
                !selectedPlace
                  ? 'border-olive bg-olive text-on-brand'
                  : 'border-border-subtle bg-surface-card text-earth hover:border-border-subtle'
              }`}
            >
              All Places
            </Link>
            {PLACES_FILTER_ORDER.map((town) => {
              const active = selectedPlace.toLowerCase() === town.toLowerCase();
              return (
                <Link
                  key={town}
                  to={`/stays/${encodeURIComponent(town.toLowerCase())}`}
                  className={`rounded-full border px-3.5 py-1.5 text-caption font-medium shadow-sm transition-colors ${
                    active
                      ? 'border-olive bg-olive text-on-brand'
                      : 'border-border-subtle bg-surface-card text-earth hover:border-border-subtle'
                  }`}
                >
                  {town}
                </Link>
              );
            })}
          </div>
        </div>

        {(selectedType !== 'ALL' || savedOnly || searchQuery || maxPesewas !== null) ? (
          <div className="flex flex-wrap items-center gap-2">
            {selectedType !== 'ALL' ? (
              <span className="rounded-full bg-olive px-3 py-1 text-micro font-semibold text-on-brand">
                {shortAccommodationTypeLabel(selectedType)}
              </span>
            ) : null}
            {savedOnly ? (
              <span className="rounded-full bg-olive px-3 py-1 text-micro font-semibold text-on-brand">
                Saved
              </span>
            ) : null}
            {searchQuery ? (
              <span className="rounded-full border border-border-subtle bg-surface-card px-3 py-1 text-micro font-semibold text-earth">
                {searchQuery}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-card px-3 py-1 text-micro font-semibold text-earth hover:border-border-subtle"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              <span>Clear URL filters</span>
            </button>
          </div>
        ) : null}

        {error ? <InlineError id="all-stays-error" message={error} /> : null}

        {loading ? (
          <StayGridSkeleton cards={8} />
        ) : filtered.length === 0 ? (
          <div className="mx-auto flex max-w-sm flex-col items-center rounded-3xl border border-border-subtle bg-surface-card p-8 text-center shadow-sm">
            <Building2 className="mb-2 h-6 w-6 text-earth/70" aria-hidden="true" />
            <h2 className="font-display text-body-1 font-bold text-earth">
              No matching accommodations
            </h2>
            <p className="mt-1 text-caption text-earth/65">
              Try another city or reset active filters.
            </p>
            <Link
              to="/stays"
              className="mt-4 rounded-full bg-olive px-5 py-2 text-caption font-semibold text-on-brand hover:bg-olive-hover"
            >
              View all stays
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {filtered.map((stay) => (
              <StayCard
                key={stay.propertyId}
                stay={stay}
                isSaved={Boolean(savedIds[stay.propertyId])}
                onToggleSaved={toggleSaved}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
