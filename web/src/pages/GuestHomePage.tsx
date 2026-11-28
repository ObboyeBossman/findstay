import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  BedDouble,
  Building2,
  Compass,
  DoorOpen,
  Heart,
  Home,
  Hotel,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wifi,
  Wind,
  Zap,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { EmptyState, InlineError, useToast } from '../components/ui';
import { useAuth } from '../features/identity';
import {
  fetchCatalogReference,
  fetchPublicProperties,
  formatGhsPesewas,
  type CatalogReferenceResponse,
  type PublicListingProjection,
} from '../features/listing';

const BUDGET_OPTIONS: Array<{ label: string; maxPesewas: number | null }> = [
  { label: 'Any budget', maxPesewas: null },
  { label: 'Up to GH₵ 350 / night', maxPesewas: 35_000 },
  { label: 'Up to GH₵ 600 / night', maxPesewas: 60_000 },
  { label: 'Up to GH₵ 1,000 / night', maxPesewas: 100_000 },
];

function categoryIcon(code: string): React.ReactNode {
  switch (code) {
    case 'ALL':
      return <Compass className="h-5 w-5" aria-hidden="true" />;
    case 'ENTIRE_HOUSE':
      return <Home className="h-5 w-5" aria-hidden="true" />;
    case 'ONE_BEDROOM_APARTMENT':
    case 'TWO_BEDROOM_APARTMENT':
      return <Building2 className="h-5 w-5" aria-hidden="true" />;
    case 'SUITE':
      return <Hotel className="h-5 w-5" aria-hidden="true" />;
    case 'STUDIO':
      return <Sparkles className="h-5 w-5" aria-hidden="true" />;
    case 'DOUBLE_ROOM':
      return <BedDouble className="h-5 w-5" aria-hidden="true" />;
    case 'SINGLE_ROOM':
      return <DoorOpen className="h-5 w-5" aria-hidden="true" />;
    default:
      return <Building2 className="h-5 w-5" aria-hidden="true" />;
  }
}

function shortTypeLabel(code: string | null, fallback?: string): string {
  switch (code) {
    case 'ONE_BEDROOM_APARTMENT':
      return '1-Bed Apt';
    case 'TWO_BEDROOM_APARTMENT':
      return '2-Bed Apt';
    case 'ENTIRE_HOUSE':
      return 'Entire House';
    case 'DOUBLE_ROOM':
      return 'Double Room';
    case 'SINGLE_ROOM':
      return 'Single Room';
    case 'STUDIO':
      return 'Studio';
    case 'SUITE':
      return 'Suite';
    default:
      return fallback ?? 'Stay';
  }
}

/**
 * Live Airbnb-style Guest Marketplace Home (`/`).
 * Fetches real published stays from `GET /api/v1/properties` and Takoradi reference data
 * from `GET /api/v1/catalog/reference`.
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

  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedArea, setSelectedArea] = useState<string>('');
  const [maxBudgetPesewas, setMaxBudgetPesewas] = useState<number | null>(null);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  const searchQuery = (searchParams.get('q') ?? '').trim().toLowerCase();

  useEffect(() => {
    let active = true;
    fetchCatalogReference()
      .then((ref) => {
        if (active) setReference(ref);
      })
      .catch(() => {
        // Non-blocking: reference filters stay minimal if offline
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
      area: selectedArea || undefined,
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
  }, [selectedArea, maxBudgetPesewas]);

  const filteredListings = useMemo(() => {
    return listings.filter((item) => {
      if (selectedType !== 'ALL' && item.accommodationTypeCode !== selectedType) {
        return false;
      }
      if (verifiedOnly && !item.ownerVerified) {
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
  }, [listings, selectedType, verifiedOnly, searchQuery]);

  const hasActiveFilters =
    selectedType !== 'ALL' ||
    selectedArea !== '' ||
    maxBudgetPesewas !== null ||
    verifiedOnly ||
    Boolean(searchQuery);

  const clearAllFilters = () => {
    setSelectedType('ALL');
    setSelectedArea('');
    setMaxBudgetPesewas(null);
    setVerifiedOnly(false);
    if (searchQuery) {
      setSearchParams({});
    }
  };

  const toggleSaved = (listing: PublicListingProjection, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setSavedIds((prev) => {
      const next = !prev[listing.propertyId];
      showToast({
        variant: 'info',
        title: next ? 'Saved to favourites' : 'Removed from favourites',
        message: listing.name,
      });
      return { ...prev, [listing.propertyId]: next };
    });
  };

  const categoryTabs = useMemo(() => {
    const base = [{ code: 'ALL', name: 'All stays' }];
    if (!reference) return base;
    return [
      ...base,
      ...reference.accommodationTypes.map((t) => ({
        code: t.code,
        name: shortTypeLabel(t.code, t.name),
      })),
    ];
  }, [reference]);

  const featuredAreas = useMemo(() => {
    if (!reference) return [];
    return reference.areas.slice(0, 8);
  }, [reference]);

  return (
    <div className="space-y-8 pb-8">
      {/* Airbnb-style Horizontal Category Icon Strip */}
      <div className="border-b border-border-subtle pb-3">
        <div
          role="tablist"
          aria-label="Accommodation categories"
          className="flex items-center gap-2 overflow-x-auto pb-1"
        >
          {categoryTabs.map((cat) => {
            const active = selectedType === cat.code;
            return (
              <button
                key={cat.code}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedType(cat.code)}
                className={`flex shrink-0 flex-col items-center gap-1.5 border-b-2 px-4 py-2 text-caption font-semibold transition-colors ${
                  active
                    ? 'border-earth text-earth'
                    : 'border-surface-card text-earth/60 hover:border-border-subtle hover:text-earth'
                }`}
              >
                {categoryIcon(cat.code)}
                <span className="whitespace-nowrap">{cat.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Takoradi Neighbourhoods & Budget Filters */}
      <section aria-label="Filter stays" className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedArea('')}
            className={`min-h-touch rounded-full px-4 py-1.5 text-caption font-semibold transition-colors ${
              selectedArea === ''
                ? 'bg-earth text-on-brand'
                : 'border border-border-subtle bg-surface-card text-earth hover:bg-surface-hover'
            }`}
          >
            All Takoradi
          </button>
          {featuredAreas.map((area) => {
            const active = selectedArea === area.name;
            return (
              <button
                key={area.id}
                type="button"
                onClick={() => setSelectedArea(active ? '' : area.name)}
                className={`min-h-touch rounded-full px-4 py-1.5 text-caption font-semibold transition-colors ${
                  active
                    ? 'bg-olive text-on-brand'
                    : 'border border-border-subtle bg-surface-card text-earth hover:bg-surface-hover'
                }`}
              >
                {area.name}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex min-h-touch items-center gap-2 rounded-full border border-border-subtle bg-surface-card px-3.5 py-1.5 text-caption font-medium text-earth">
            <SlidersHorizontal className="h-4 w-4 text-earth/65" aria-hidden="true" />
            <span className="sr-only">Maximum nightly budget</span>
            <select
              value={maxBudgetPesewas ?? ''}
              onChange={(e) =>
                setMaxBudgetPesewas(e.target.value ? Number(e.target.value) : null)
              }
              className="bg-surface-card text-caption font-semibold text-earth focus:outline-none"
            >
              {BUDGET_OPTIONS.map((opt) => (
                <option key={opt.label} value={opt.maxPesewas ?? ''}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            aria-pressed={verifiedOnly}
            onClick={() => setVerifiedOnly((v) => !v)}
            className={`inline-flex min-h-touch items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-caption font-semibold transition-colors ${
              verifiedOnly
                ? 'border-olive bg-status-success-bg text-status-success-fg'
                : 'border-border-subtle bg-surface-card text-earth hover:bg-surface-hover'
            }`}
          >
            <BadgeCheck className="h-4 w-4" aria-hidden="true" />
            <span>Verified hosts</span>
          </button>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearAllFilters}
              className="min-h-touch px-3 text-caption font-semibold text-terracotta-dark underline underline-offset-4 hover:text-earth"
            >
              Clear all
            </button>
          ) : null}
        </div>
      </section>

      {/* Active result summary */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="font-display text-heading-4 font-bold text-earth">
            {selectedArea
              ? `Verified stays in ${selectedArea}, Takoradi`
              : searchQuery
                ? `Results for “${searchParams.get('q')}”`
                : 'Verified stays in Sekondi-Takoradi'}
          </h1>
          <p className="mt-1 text-caption text-earth/70">
            {loading
              ? 'Loading available properties…'
              : `${filteredListings.length} verified propert${filteredListings.length === 1 ? 'y' : 'ies'} ready to explore · Prices in Ghana Cedis (GH₵)`}
          </p>
        </div>
      </div>

      {error ? <InlineError id="guest-home-error" message={error} /> : null}

      {/* Photo-First Airbnb-Style Listing Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, idx) => (
            <div key={idx} className="animate-pulse space-y-3">
              <div className="aspect-square w-full rounded-2xl bg-surface-muted" />
              <div className="h-4 w-3/4 rounded bg-surface-muted" />
              <div className="h-3 w-1/2 rounded bg-surface-muted" />
              <div className="h-4 w-1/3 rounded bg-surface-muted" />
            </div>
          ))}
        </div>
      ) : filteredListings.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={
            hasActiveFilters
              ? 'No stays match your current filters'
              : 'No published stays in Takoradi yet'
          }
          description={
            hasActiveFilters
              ? 'Try another Takoradi neighbourhood, broaden your nightly budget, or clear your search.'
              : 'Verified property owners can publish listings from the Owner Portal to appear here immediately.'
          }
          actionLabel={hasActiveFilters ? 'Reset filters' : canAccessOwnerPortal ? 'Go to Owner Portal' : 'Sign up to host'}
          onAction={() => {
            if (hasActiveFilters) {
              clearAllFilters();
            } else if (canAccessOwnerPortal) {
              navigate('/owner/listings');
            } else {
              navigate('/auth/sign-up');
            }
          }}
        />
      ) : (
        <section
          aria-label="Published stays"
          className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {filteredListings.map((stay) => {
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
                <article className="space-y-3">
                  {/* Photo Container */}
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

                    {/* Top-left Verified Host Pill */}
                    {stay.ownerVerified ? (
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-surface-card/95 px-2.5 py-1 text-micro font-semibold text-earth shadow-sm">
                        <BadgeCheck className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
                        <span>Verified Host</span>
                      </span>
                    ) : null}

                    {/* Top-right Save Heart */}
                    <button
                      type="button"
                      onClick={(e) => toggleSaved(stay, e)}
                      aria-label={isSaved ? `Remove ${stay.name} from saved` : `Save ${stay.name}`}
                      className="absolute right-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-surface-card/90 text-earth shadow-sm transition-colors hover:bg-surface-card"
                    >
                      <Heart
                        className={`h-5 w-5 ${isSaved ? 'fill-terracotta text-terracotta' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  {/* Card Typography (Airbnb crisp hierarchy) */}
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="truncate text-body-2 font-bold text-earth group-hover:text-olive">
                        {stay.name}
                      </h2>
                    </div>

                    <p className="flex items-center gap-1 truncate text-caption text-earth/70">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-terracotta-dark" aria-hidden="true" />
                      <span className="truncate">
                        {[stay.areaName, stay.town].filter(Boolean).join(', ')} ·{' '}
                        {shortTypeLabel(stay.accommodationTypeCode)}
                      </span>
                    </p>

                    {hasWifi || hasAc || hasPower ? (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-micro text-earth/65">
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
                            Backup power
                          </span>
                        ) : null}
                      </div>
                    ) : null}

                    <p className="pt-1 text-body-2 text-earth">
                      <span className="font-bold">
                        {formatGhsPesewas(stay.fromPricePesewas)}
                      </span>{' '}
                      <span className="text-caption text-earth/70">night</span>
                    </p>
                  </div>
                </article>
              </Link>
            );
          })}
        </section>
      )}

      {/* Clean Host CTA Banner */}
      <section className="rounded-3xl border border-border-subtle bg-ivory p-6 sm:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-caption font-semibold text-olive">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>FindStay for Hosts</span>
            </div>
            <h2 className="font-display text-heading-4 font-bold text-earth">
              Have an apartment, villa, or guesthouse in Ghana?
            </h2>
            <p className="max-w-2xl text-body-2 text-earth/75">
              Verify once with your Ghana Card &amp; property documents, manage rooms and
              nightly GH₵ rates, and control availability from one dashboard.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-3">
            {canAccessOwnerPortal ? (
              <Link
                to="/owner"
                className="inline-flex min-h-touch items-center justify-center rounded-full bg-olive px-6 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-olive-hover"
              >
                Open Owner Portal
              </Link>
            ) : (
              <Link
                to={session ? '/profile' : '/auth/sign-up'}
                className="inline-flex min-h-touch items-center justify-center rounded-full bg-terracotta-dark px-6 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-earth"
              >
                Become a Host
              </Link>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
