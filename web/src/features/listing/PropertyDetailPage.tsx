import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  BedDouble,
  Building2,
  Calendar,
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Heart,
  MapPin,
  Share2,
  Shield,
  ShieldCheck,
  Sparkles,
  Tv,
  Users,
  Utensils,
  Waves,
  Wifi,
  Wind,
  X,
  Zap,
} from '../../components/icons';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EmptyState, InlineError, SkeletonList, useToast } from '../../components/ui';
import { useAuth } from '../identity';
import { fetchCatalogReference, fetchPublicPropertyDetail } from './api';
import { formatGhsPesewas } from './pricing';
import type { AmenityOption, PublicPropertyDetailResponse, UnitResponse } from './types';

function amenityIcon(code: string): React.ReactNode {
  switch (code) {
    case 'WIFI':
      return <Wifi className="h-5 w-5 text-olive" aria-hidden="true" />;
    case 'AIR_CONDITIONING':
      return <Wind className="h-5 w-5 text-olive" aria-hidden="true" />;
    case 'BACKUP_POWER':
      return <Zap className="h-5 w-5 text-olive" aria-hidden="true" />;
    case 'WATER_SUPPLY':
      return <Droplets className="h-5 w-5 text-olive" aria-hidden="true" />;
    case 'PARKING':
      return <Car className="h-5 w-5 text-olive" aria-hidden="true" />;
    case 'SECURITY':
      return <Shield className="h-5 w-5 text-olive" aria-hidden="true" />;
    case 'KITCHEN':
      return <Utensils className="h-5 w-5 text-olive" aria-hidden="true" />;
    case 'TV':
      return <Tv className="h-5 w-5 text-olive" aria-hidden="true" />;
    case 'POOL':
    case 'BEACH_ACCESS':
      return <Waves className="h-5 w-5 text-olive" aria-hidden="true" />;
    default:
      return <Check className="h-5 w-5 text-olive" aria-hidden="true" />;
  }
}

function defaultCheckInOut(): { checkIn: string; checkOut: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 5);
  const toIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { checkIn: toIso(start), checkOut: toIso(end) };
}

function nightsBetween(start: string, end: string): number {
  if (!start || !end) return 0;
  const a = new Date(`${start}T00:00:00Z`).getTime();
  const b = new Date(`${end}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return 0;
  return Math.round((b - a) / 86_400_000);
}

/**
 * Public Airbnb-style Property Detail Page (`/properties/:propertyId`).
 * Reads published property details from `GET /api/v1/properties/{propertyId}`.
 */
export const PropertyDetailPage: React.FC = () => {
  const { propertyId } = useParams<{ propertyId: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { session } = useAuth();

  const [property, setProperty] = useState<PublicPropertyDetailResponse | null>(null);
  const [amenitiesMap, setAmenitiesMap] = useState<Record<string, AmenityOption>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);

  const defaults = useMemo(() => defaultCheckInOut(), []);
  const [checkIn, setCheckIn] = useState(defaults.checkIn);
  const [checkOut, setCheckOut] = useState(defaults.checkOut);
  const [guests, setGuests] = useState(2);

  useEffect(() => {
    if (!propertyId) return;
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([fetchPublicPropertyDetail(propertyId), fetchCatalogReference()])
      .then(([detail, ref]) => {
        if (!active) return;
        setProperty(detail);
        if (detail.units.length > 0) {
          setSelectedUnitId(detail.units[0].id);
        }
        const map: Record<string, AmenityOption> = {};
        for (const item of ref.amenities) {
          map[item.code] = item;
        }
        setAmenitiesMap(map);
      })
      .catch(() => {
        if (!active) return;
        setError('This listing could not be found or is no longer active.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [propertyId]);

  const galleryPhotos = useMemo(() => {
    if (!property) return [];
    const urls = property.photos
      .filter((p) => Boolean(p.publicUrl))
      .sort((a, b) => (a.isCover === b.isCover ? a.position - b.position : a.isCover ? -1 : 1))
      .map((p) => ({ id: p.documentId, url: p.publicUrl as string }));
    if (urls.length === 0 && property.coverPhotoUrl) {
      urls.push({ id: 'cover', url: property.coverPhotoUrl });
    }
    return urls;
  }, [property]);

  const selectedUnit: UnitResponse | null = useMemo(() => {
    if (!property || property.units.length === 0) return null;
    return property.units.find((u) => u.id === selectedUnitId) ?? property.units[0];
  }, [property, selectedUnitId]);

  const nights = nightsBetween(checkIn, checkOut);
  const nightlyPesewas = selectedUnit?.nightlyRatePesewas ?? property?.fromPricePesewas ?? 0;
  const totalPesewas = nights > 0 ? nightlyPesewas * nights : 0;

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast({
        variant: 'success',
        title: 'Link copied',
        message: 'Listing link copied to your clipboard.',
      });
    } catch {
      showToast({
        variant: 'info',
        title: 'Share this stay',
        message: window.location.href,
      });
    }
  };

  const handleReserveClick = () => {
    if (!session) {
      showToast({
        variant: 'info',
        title: 'Sign in to continue',
        message: 'Create or sign in to your FindStay account to request a stay.',
      });
      navigate('/auth/sign-in');
      return;
    }
    showToast({
      variant: 'success',
      title: 'Stay summary ready',
      message: `${selectedUnit?.name ?? property?.name} · ${nights || 1} night${nights === 1 ? '' : 's'} (${formatGhsPesewas(totalPesewas || nightlyPesewas)}). Instant Mobile Money checkout opens next.`,
    });
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 py-4">
        <SkeletonList count={4} />
      </div>
    );
  }

  if (error || !property) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-8">
        {error ? <InlineError id="property-detail-error" message={error} /> : null}
        <EmptyState
          icon={Building2}
          title="Stay unavailable"
          description="This property may have been paused by the owner or removed from public search."
          actionLabel="Explore all stays"
          onAction={() => navigate('/')}
        />
      </div>
    );
  }

  const maxGuestsForSelected = selectedUnit?.maxGuests ?? 4;

  return (
    <div className="w-full min-w-0 space-y-5 pb-12 sm:space-y-8">
      {/* Top breadcrumb & actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3 py-1.5 text-micro font-semibold text-earth transition-colors hover:bg-surface-hover sm:px-4 sm:py-2 sm:text-caption"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>All stays</span>
        </Link>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3 py-1.5 text-micro font-semibold text-earth transition-colors hover:bg-surface-hover sm:px-4 sm:py-2 sm:text-caption"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Share</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSaved((prev) => !prev);
              showToast({
                variant: 'info',
                title: saved ? 'Removed from saved' : 'Saved stay',
                message: property.name,
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3 py-1.5 text-micro font-semibold text-earth transition-colors hover:bg-surface-hover sm:px-4 sm:py-2 sm:text-caption"
          >
            <Heart
              className={`h-3.5 w-3.5 ${saved ? 'fill-terracotta text-terracotta' : ''}`}
              aria-hidden="true"
            />
            <span>{saved ? 'Saved' : 'Save'}</span>
          </button>
        </div>
      </div>

      {/* Title & location header */}
      <header className="space-y-1.5 sm:space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {property.ownerVerified ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-status-success-bg px-2.5 py-0.5 text-nano font-semibold text-status-success-fg sm:px-3 sm:py-1 sm:text-micro">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Verified Owner</span>
            </span>
          ) : null}
          {property.accommodationTypeName ? (
            <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-nano font-semibold text-earth sm:px-3 sm:py-1 sm:text-micro">
              {property.accommodationTypeName}
            </span>
          ) : null}
        </div>
        <h1 className="font-display text-heading-5 font-bold text-earth sm:text-heading-3">
          {property.name}
        </h1>
        <p className="inline-flex items-center gap-1.5 text-body-2 text-earth/75">
          <MapPin className="h-4 w-4 text-terracotta-dark" aria-hidden="true" />
          <span>
            {[property.areaName, property.town, 'Ghana'].filter(Boolean).join(', ')}
            {property.address ? ` · ${property.address}` : ''}
          </span>
        </p>
      </header>

      {/* Airbnb-style photo mosaic */}
      {galleryPhotos.length > 0 ? (
        <section aria-label="Property photos" className="relative">
          <div className="grid grid-cols-1 gap-2 overflow-hidden rounded-3xl sm:grid-cols-4 sm:grid-rows-2">
            <button
              type="button"
              onClick={() => setLightboxIndex(0)}
              className="group relative aspect-video w-full overflow-hidden bg-surface-muted sm:col-span-2 sm:row-span-2 sm:aspect-auto sm:h-96"
            >
              <img
                src={galleryPhotos[0].url}
                alt={`${property.name} main view`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-base group-hover:scale-105"
              />
            </button>

            {galleryPhotos.slice(1, 5).map((photo, idx) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setLightboxIndex(idx + 1)}
                className="group relative hidden overflow-hidden bg-surface-muted sm:block sm:h-48"
              >
                <img
                  src={photo.url}
                  alt={`${property.name} view ${idx + 2}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-base group-hover:scale-105"
                />
              </button>
            ))}

            {galleryPhotos.length === 1 ? (
              <div className="hidden items-center justify-center bg-ivory p-6 text-center sm:col-span-2 sm:row-span-2 sm:flex">
                <div className="space-y-2">
                  <Sparkles className="mx-auto h-8 w-8 text-olive" aria-hidden="true" />
                  <p className="text-body-2 font-semibold text-earth">Verified Takoradi Stay</p>
                  <p className="text-caption text-earth/70">
                    Click the photo to view full screen.
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          {galleryPhotos.length > 1 ? (
            <button
              type="button"
              onClick={() => setLightboxIndex(0)}
              className="absolute bottom-4 right-4 rounded-xl border border-border-subtle bg-surface-card/95 px-4 py-2 text-caption font-semibold text-earth shadow-md transition-colors hover:bg-surface-card"
            >
              Show all {galleryPhotos.length} photos
            </button>
          ) : null}
        </section>
      ) : null}

      {/* Main two-column Airbnb layout */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-3">
        {/* Left details column */}
        <div className="space-y-8 lg:col-span-2">
          {/* Host trust highlight */}
          <section className="flex items-start gap-4 rounded-2xl border border-border-subtle bg-ivory p-5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-olive text-on-brand">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-body-2 font-bold text-earth">
                {property.ownerVerified
                  ? 'Ghana Card & Property Ownership Verified'
                  : 'Listed on FindStay'}
              </h2>
              <p className="text-caption leading-relaxed text-earth/75">
                Every verified owner on FindStay completes identity verification and
                property documentation review before their listing goes live.
              </p>
            </div>
          </section>

          {/* Description */}
          {property.description ? (
            <section className="space-y-3 border-b border-border-subtle pb-8">
              <h2 className="font-display text-heading-5 font-bold text-earth">
                About this stay
              </h2>
              <p className="whitespace-pre-line text-body-2 leading-relaxed text-earth/85">
                {property.description}
              </p>
            </section>
          ) : null}

          {/* Available rooms & units */}
          <section className="space-y-4 border-b border-border-subtle pb-8">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-heading-5 font-bold text-earth">
                Choose your room or unit
              </h2>
              <span className="text-caption text-earth/70">
                {property.units.length} option{property.units.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {property.units.map((unit) => {
                const isSelected = selectedUnit?.id === unit.id;
                return (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => {
                      setSelectedUnitId(unit.id);
                      if (guests > unit.maxGuests) {
                        setGuests(unit.maxGuests);
                      }
                    }}
                    className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 text-left transition-all ${
                      isSelected
                        ? 'border-2 border-olive bg-status-success-bg/60 shadow-sm'
                        : 'border-border-subtle bg-surface-card hover:bg-surface-hover'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-body-2 font-bold text-earth">{unit.name}</span>
                        {isSelected ? (
                          <span className="rounded-full bg-olive px-2 py-0.5 text-nano font-bold uppercase text-on-brand">
                            Selected
                          </span>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-caption text-earth/75">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          Up to {unit.maxGuests} guest{unit.maxGuests === 1 ? '' : 's'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <BedDouble className="h-3.5 w-3.5" aria-hidden="true" />
                          {unit.quantity} available
                        </span>
                      </div>
                    </div>
                    <p className="text-body-2 font-bold text-olive">
                      {formatGhsPesewas(unit.nightlyRatePesewas)}{' '}
                      <span className="text-caption font-normal text-earth/70">/ night</span>
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Amenities */}
          {property.amenityCodes.length > 0 ? (
            <section className="space-y-4 border-b border-border-subtle pb-8">
              <h2 className="font-display text-heading-5 font-bold text-earth">
                What this place offers
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {property.amenityCodes.map((code) => (
                  <div
                    key={code}
                    className="flex items-center gap-3 rounded-xl bg-surface-muted/60 px-4 py-3 text-body-2 text-earth"
                  >
                    {amenityIcon(code)}
                    <span>{amenitiesMap[code]?.name ?? code.replace(/_/g, ' ')}</span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* House rules */}
          {property.houseRules ? (
            <section className="space-y-3">
              <h2 className="font-display text-heading-5 font-bold text-earth">
                House rules
              </h2>
              <div className="rounded-2xl border border-border-subtle bg-surface-card p-5">
                <p className="whitespace-pre-line text-body-2 leading-relaxed text-earth/80">
                  {property.houseRules}
                </p>
              </div>
            </section>
          ) : null}
        </div>

        {/* Right sticky Airbnb-style price summary card */}
        <aside className="lg:col-span-1">
          <div className="sticky top-24 space-y-5 rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-lg">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <span className="font-display text-heading-4 font-bold text-earth">
                  {formatGhsPesewas(nightlyPesewas)}
                </span>
                <span className="text-caption text-earth/70"> / night</span>
              </div>
              {property.ownerVerified ? (
                <span className="inline-flex items-center gap-1 text-micro font-semibold text-olive">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Verified
                </span>
              ) : null}
            </div>

            {selectedUnit ? (
              <div className="rounded-xl bg-ivory px-3.5 py-2.5 text-caption text-earth">
                <span className="font-semibold">Room:</span> {selectedUnit.name}
              </div>
            ) : null}

            <div className="overflow-hidden rounded-2xl border border-border-subtle">
              <div className="grid grid-cols-2 divide-x divide-border-subtle border-b border-border-subtle">
                <label className="block p-3">
                  <span className="block text-nano font-bold uppercase tracking-wider text-earth/70">
                    Check-in
                  </span>
                  <input
                    type="date"
                    value={checkIn}
                    onChange={(e) => setCheckIn(e.target.value)}
                    className="mt-1 w-full bg-surface-card text-caption font-semibold text-earth focus:outline-none"
                  />
                </label>
                <label className="block p-3">
                  <span className="block text-nano font-bold uppercase tracking-wider text-earth/70">
                    Check-out
                  </span>
                  <input
                    type="date"
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    className="mt-1 w-full bg-surface-card text-caption font-semibold text-earth focus:outline-none"
                  />
                </label>
              </div>
              <label className="block p-3">
                <span className="block text-nano font-bold uppercase tracking-wider text-earth/70">
                  Guests
                </span>
                <select
                  value={guests}
                  onChange={(e) => setGuests(Number(e.target.value))}
                  className="mt-1 w-full bg-surface-card text-caption font-semibold text-earth focus:outline-none"
                >
                  {Array.from({ length: Math.max(1, maxGuestsForSelected) }, (_, i) => i + 1).map(
                    (count) => (
                      <option key={count} value={count}>
                        {count} guest{count === 1 ? '' : 's'}
                      </option>
                    ),
                  )}
                </select>
              </label>
            </div>

            <button
              type="button"
              onClick={handleReserveClick}
              disabled={nights <= 0}
              className="flex min-h-touch w-full items-center justify-center gap-2 rounded-2xl bg-olive px-5 py-3.5 text-body-2 font-bold text-on-brand shadow-sm transition-colors hover:bg-olive-hover disabled:opacity-50"
            >
              <Calendar className="h-5 w-5" aria-hidden="true" />
              <span>Check availability &amp; reserve</span>
            </button>

            {nights > 0 ? (
              <div className="space-y-2 border-t border-border-subtle pt-4 text-caption">
                <div className="flex items-center justify-between text-earth/80">
                  <span>
                    {formatGhsPesewas(nightlyPesewas)} × {nights} night{nights === 1 ? '' : 's'}
                  </span>
                  <span>{formatGhsPesewas(totalPesewas)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-border-subtle pt-2 text-body-2 font-bold text-earth">
                  <span>Total (GHS)</span>
                  <span>{formatGhsPesewas(totalPesewas)}</span>
                </div>
              </div>
            ) : (
              <p className="text-center text-caption text-terracotta-dark">
                Choose a check-out date after check-in to calculate your stay total.
              </p>
            )}

            <p className="text-center text-micro text-earth/65">
              Prices are shown in Ghana Cedis (GH₵) with transparent nightly rates.
            </p>
          </div>
        </aside>
      </div>

      {/* Fullscreen Photo Lightbox */}
      {lightboxIndex !== null && galleryPhotos[lightboxIndex] ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Property photo viewer"
          className="fixed inset-0 z-top flex flex-col items-center justify-center bg-earth/95 p-4"
        >
          <div className="mb-4 flex w-full max-w-5xl items-center justify-between text-on-brand">
            <span className="text-caption font-semibold">
              Photo {lightboxIndex + 1} of {galleryPhotos.length}
            </span>
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label="Close photo viewer"
              className="inline-flex min-h-touch min-w-touch items-center justify-center rounded-full bg-surface-card/15 text-on-brand transition-colors hover:bg-surface-card/25"
            >
              <X className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>

          <div className="relative flex w-full max-w-5xl items-center justify-center">
            {galleryPhotos.length > 1 ? (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((prev) =>
                    prev === null ? 0 : (prev - 1 + galleryPhotos.length) % galleryPhotos.length,
                  )
                }
                aria-label="Previous photo"
                className="mr-3 inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-full bg-surface-card/20 text-on-brand transition-colors hover:bg-surface-card/30"
              >
                <ChevronLeft className="h-6 w-6" aria-hidden="true" />
              </button>
            ) : null}

            <img
              src={galleryPhotos[lightboxIndex].url}
              alt={`${property.name} full view ${lightboxIndex + 1}`}
              referrerPolicy="no-referrer"
              className="max-h-96 w-full rounded-2xl object-contain sm:max-h-screen"
            />

            {galleryPhotos.length > 1 ? (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((prev) => (prev === null ? 0 : (prev + 1) % galleryPhotos.length))
                }
                aria-label="Next photo"
                className="ml-3 inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-full bg-surface-card/20 text-on-brand transition-colors hover:bg-surface-card/30"
              >
                <ChevronRight className="h-6 w-6" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
};
