import React, { useEffect, useMemo, useState } from 'react';
import { REQUIRE_OWNER_VERIFICATION } from '../../lib/featureFlags';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  BedDouble,
  Building2,
  Calendar,
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Droplets,
  ExternalLink,
  Heart,
  Home,
  Images,
  MapPin,
  Maximize2,
  PauseCircle,
  PencilLine,
  PlayCircle,
  Send,
  Share2,
  Shield,
  ShieldCheck,
  Trash2,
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
import { PropertyDetailSkeleton } from '../../components/PortalShimmers';
import { EmptyState, InlineError, useToast } from '../../components/ui';
import { invalidateCache } from '../../lib/resourceCache';
import { getSafeErrorMessage } from '../../lib/errorMessages';
import { createBookingRequest } from '../booking';
import { initializePaymentCheckout } from '../payment';
import { useWishlist } from './useWishlist';
import { useAuth } from '../identity';
import { resolveMediaUrl } from '../media';
import { fetchOwnerOrganization } from '../organization';
import {
  deleteOwnerPropertyDraft,
  fetchCatalogReference,
  fetchOwnerPropertyDetail,
  fetchPublicPropertyDetail,
  pauseOwnerProperty,
  resumeOwnerProperty,
  submitOwnerProperty,
} from './api';
import { shortAccommodationTypeLabel } from './filters';
import { StayLocationMap } from './StayLocationMap';
import { useUnitAvailability } from './useUnitAvailability';
import { formatGhsPesewas, getPropertyStatusMeta } from './pricing';
import { clearLocalPropertyDraft } from './propertySetupDraft';
import type {
  AmenityOption,
  PropertyDetailResponse,
  PublicPropertyDetailResponse,
  UnitResponse,
} from './types';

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
 * Unified Property Detail Page:
 * - Guest mode (`/properties/:propertyId`): public Airbnb-style stay view + reserve flow.
 * - Owner mode (`/owner/listings/:propertyId`): owner preview + full management actions
 *   (Edit / Complete setup, Calendar, Submit for review, Pause/Resume, Delete draft).
 */
export const PropertyDetailPage: React.FC<{ ownerMode?: boolean }> = ({
  ownerMode = false,
}) => {
  const { propertyId } = useParams<{ propertyId: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { session, hasPermission } = useAuth();

  const [property, setProperty] = useState<PublicPropertyDetailResponse | null>(null);
  const [ownerDetail, setOwnerDetail] = useState<PropertyDetailResponse | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<string>('NOT_SUBMITTED');
  const [amenitiesMap, setAmenitiesMap] = useState<Record<string, AmenityOption>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lightboxFill, setLightboxFill] = useState(false);
  const { savedIds, toggleSaved } = useWishlist();
  const saved = Boolean(propertyId && savedIds[propertyId]);
  const [brokenPhotoIds, setBrokenPhotoIds] = useState<Record<string, boolean>>({});
  const [busyAction, setBusyAction] = useState<'submit' | 'status' | 'delete' | 'reserve' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const defaults = useMemo(() => defaultCheckInOut(), []);
  const [checkIn, setCheckIn] = useState(defaults.checkIn);
  const [checkOut, setCheckOut] = useState(defaults.checkOut);
  const [guests, setGuests] = useState(2);

  const availability = useUnitAvailability(
    ownerMode ? null : (property?.propertyId ?? null),
    checkIn,
    checkOut,
  );

  const canWrite = hasPermission('listing.write');
  const canSubmit = hasPermission('listing.submit');
  const canViewCalendar = hasPermission('availability.read');
  const isOwnerVerified = verificationStatus === 'APPROVED';
  const canSubmitWithVerification = !REQUIRE_OWNER_VERIFICATION || isOwnerVerified;

  useEffect(() => {
    if (!propertyId) return;
    let active = true;
    setLoading(true);
    setError(null);

    if (ownerMode) {
      const token = session?.access_token;
      if (!token) {
        setError('Please sign in again to view this property.');
        setLoading(false);
        return;
      }

      Promise.all([
        fetchOwnerPropertyDetail(token, propertyId),
        fetchCatalogReference(),
        fetchOwnerOrganization(token).catch(() => null),
      ])
        .then(([detail, ref, org]) => {
          if (!active) return;
          setOwnerDetail(detail);
          setVerificationStatus(org?.verificationStatus ?? 'NOT_SUBMITTED');
          const mapped: PublicPropertyDetailResponse = {
            propertyId: detail.id,
            name: detail.name,
            description: detail.description,
            accommodationTypeCode: detail.accommodationTypeCode,
            accommodationTypeName: detail.accommodationTypeName,
            town: detail.town,
            areaName: detail.areaName,
            address: detail.address,
            latitude: detail.latitude,
            longitude: detail.longitude,
            houseRules: detail.houseRules,
            coverPhotoUrl: detail.photos.find((p) => p.isCover)?.publicUrl ?? detail.photos[0]?.publicUrl ?? null,
            fromPricePesewas: detail.fromPricePesewas,
            currency: detail.currency,
            ownerVerified: (org?.verificationStatus ?? '') === 'APPROVED',
            status: detail.status,
            amenityCodes: detail.amenityCodes,
            units: detail.units,
            photos: detail.photos,
            publishedAt: null,
          };
          setProperty(mapped);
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
          setError('Unable to load this property.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });

      return () => {
        active = false;
      };
    }

    Promise.all([fetchPublicPropertyDetail(propertyId), fetchCatalogReference()])
      .then(([detail, ref]) => {
        if (!active) return;
        setOwnerDetail(null);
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
  }, [ownerMode, propertyId, session?.access_token]);

  const galleryPhotos = useMemo(() => {
    if (!property) return [];
    const resolveUsableUrl = (url: string | null | undefined, id: string): string | null => {
      if (brokenPhotoIds[id]) return null;
      return resolveMediaUrl(url);
    };
    const urls = property.photos
      .map((p) => ({ id: p.documentId, url: resolveUsableUrl(p.publicUrl, p.documentId), p }))
      .filter((entry): entry is { id: string; url: string; p: (typeof property.photos)[number] } =>
        Boolean(entry.url),
      )
      .sort((a, b) =>
        a.p.isCover === b.p.isCover ? a.p.position - b.p.position : a.p.isCover ? -1 : 1,
      )
      .map(({ id, url }) => ({ id, url }));
    const coverUrl = resolveUsableUrl(property.coverPhotoUrl, 'cover');
    if (urls.length === 0 && coverUrl) {
      urls.push({ id: 'cover', url: coverUrl });
    }
    return urls;
  }, [brokenPhotoIds, property]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxIndex(null);
      } else if (event.key === 'ArrowLeft' && galleryPhotos.length > 1) {
        setLightboxIndex((prev) =>
          prev === null ? 0 : (prev - 1 + galleryPhotos.length) % galleryPhotos.length,
        );
      } else if (event.key === 'ArrowRight' && galleryPhotos.length > 1) {
        setLightboxIndex((prev) => (prev === null ? 0 : (prev + 1) % galleryPhotos.length));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [galleryPhotos.length, lightboxIndex]);

  const invalidateOwnerCaches = () => {
    invalidateCache('owner:listings:');
    invalidateCache('owner:workspace:');
    invalidateCache('owner:calendar:');
    invalidateCache('public:listings:');
  };

  const handleOwnerPauseToggle = async () => {
    const token = session?.access_token;
    if (!token || !ownerDetail) return;
    setBusyAction('status');
    try {
      const updated =
        ownerDetail.status === 'ACTIVE'
          ? await pauseOwnerProperty(token, ownerDetail.id)
          : await resumeOwnerProperty(token, ownerDetail.id);
      setOwnerDetail(updated);
      invalidateOwnerCaches();
      showToast({
        variant: 'success',
        title: updated.status === 'PAUSED' ? 'Listing paused' : 'Listing resumed',
        message:
          updated.status === 'PAUSED'
            ? `${ownerDetail.name} is temporarily hidden from guest search.`
            : `${ownerDetail.name} is live in guest search again.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Status update failed',
        message: err instanceof Error ? err.message : 'Unable to update status.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleOwnerSubmitForReview = async () => {
    const token = session?.access_token;
    if (!token || !ownerDetail) return;
    setBusyAction('submit');
    try {
      const updated = await submitOwnerProperty(token, ownerDetail.id);
      setOwnerDetail(updated);
      invalidateOwnerCaches();
      showToast({
        variant: 'success',
        title: 'Submitted for review',
        message: `${updated.name} is now queued for admin approval.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not submit property',
        message: err instanceof Error ? err.message : 'Complete required steps before submitting.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleOwnerDeleteDraft = async () => {
    const token = session?.access_token;
    if (!token || !ownerDetail || ownerDetail.status !== 'DRAFT') return;
    setBusyAction('delete');
    try {
      await deleteOwnerPropertyDraft(token, ownerDetail.id);
      clearLocalPropertyDraft(session?.user.id);
      invalidateOwnerCaches();
      showToast({
        variant: 'success',
        title: 'Property setup discarded',
        message: `${ownerDetail.name} was removed.`,
      });
      navigate('/owner/listings');
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not delete draft',
        message: err instanceof Error ? err.message : 'Unable to delete draft.',
      });
      setBusyAction(null);
    }
  };

  const selectedUnit: UnitResponse | null = useMemo(() => {
    if (!property || property.units.length === 0) return null;
    return property.units.find((u) => u.id === selectedUnitId) ?? property.units[0];
  }, [property, selectedUnitId]);

  const nights = nightsBetween(checkIn, checkOut);
  const nightlyPesewas = selectedUnit?.nightlyRatePesewas ?? property?.fromPricePesewas ?? 0;
  const totalPesewas = nights > 0 ? nightlyPesewas * nights : 0;

  const selectedFree =
    availability.status === 'ready' && selectedUnit
      ? availability.available[selectedUnit.id] === true
      : false;

  // Guests can share any stay; owners only once the listing is publicly visible.
  const canShareStay = !ownerMode || ownerDetail?.status === 'ACTIVE';

  const handleShare = async () => {
    // Always share the public guest URL, never the owner-portal route the owner may be on.
    const shareData: ShareData = {
      title: property?.name ? `${property.name} | FindStay` : 'Discover stays on FindStay',
      text: property?.name
        ? `Check out ${property.name} on FindStay.`
        : 'Check out this stay on FindStay.',
      url: propertyId
        ? `${window.location.origin}/properties/${encodeURIComponent(propertyId)}`
        : window.location.href,
    };
    const url = shareData.url ?? window.location.href;

    // Prefer the browser's native sharing interface.
    const nativeShareSupported =
      typeof navigator.share === 'function' &&
      (typeof navigator.canShare !== 'function' || navigator.canShare(shareData));
    if (nativeShareSupported) {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        // The user closing the share sheet is not an error.
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Other failures fall through to clipboard sharing.
      }
    }

    // Fallback for browsers without native sharing.
    try {
      await navigator.clipboard.writeText(url);
      showToast({
        variant: 'success',
        title: 'Link copied',
        message: 'Stay link copied to your clipboard.',
      });
    } catch {
      showToast({
        variant: 'info',
        title: 'Share this stay',
        message: url,
      });
    }
  };

  const handleReserveClick = async () => {
    if (!session?.access_token) {
      showToast({
        variant: 'info',
        title: 'Sign in to continue',
        message: 'Create or sign in to your FindStay account to request a stay.',
      });
      const returnTo = `${window.location.pathname}${window.location.search}`;
      navigate(`/auth/sign-in?redirect=${encodeURIComponent(returnTo)}`);
      return;
    }
    if (!property || !selectedUnit || nights <= 0 || !selectedFree || busyAction !== null) {
      return;
    }
    setBusyAction('reserve');
    try {
      const created = await createBookingRequest(session.access_token, {
        propertyId: property.propertyId,
        unitId: selectedUnit.id,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        guestsCount: guests,
        instantPay: true,
      });
      invalidateCache('owner:bookings:');
      invalidateCache('owner:calendar:');
      invalidateCache('public:listings:');
      const callbackUrl = `${window.location.origin}/payments/callback`;
      const checkout = await initializePaymentCheckout(
        session.access_token,
        created.bookingId,
        callbackUrl,
      );
      window.location.assign(checkout.authorizationUrl);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not request stay',
        message: getSafeErrorMessage(err, 'Unable to submit your booking request right now.'),
      });
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return <PropertyDetailSkeleton />;
  }

  if (error || !property) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-8">
        {error ? <InlineError id="property-detail-error" message={error} /> : null}
        <EmptyState
          icon={Building2}
          title={ownerMode ? 'Property unavailable' : 'Stay unavailable'}
          description={
            ownerMode
              ? 'This property could not be loaded or may have been deleted.'
              : 'This property may have been paused by the owner or removed from public search.'
          }
          actionLabel={ownerMode ? 'Back to My Properties' : 'Explore all stays'}
          onAction={() => navigate(ownerMode ? '/owner/listings' : '/')}
        />
      </div>
    );
  }

  const maxGuestsForSelected = selectedUnit?.maxGuests ?? 4;
  const ownerStatusMeta = ownerDetail ? getPropertyStatusMeta(ownerDetail.status) : null;
  const ownerReadyToSubmit = Boolean(ownerDetail && ownerDetail.missingForSubmission.length === 0);
  const totalUnitCapacity = property.units.reduce((max, u) => Math.max(max, u.maxGuests), 0);
  const totalRoomUnits = property.units.reduce((sum, u) => sum + u.quantity, 0);
  const safeSlide = galleryPhotos.length > 0 ? activeSlide % galleryPhotos.length : 0;
  const prevSlideIdx =
    galleryPhotos.length > 1 ? (safeSlide - 1 + galleryPhotos.length) % galleryPhotos.length : -1;
  const nextSlideIdx =
    galleryPhotos.length > 1 ? (safeSlide + 1) % galleryPhotos.length : -1;
  const editTargetUrl = ownerDetail
    ? ownerDetail.status === 'DRAFT'
      ? '/owner/listings/setup'
      : `/owner/listings/${ownerDetail.id}/edit`
    : '/owner/listings/setup';

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-5 pb-12 sm:space-y-7">
      {/* Subtle top breadcrumb */}
      <div className="flex items-center justify-between gap-3">
        <Link
          to={ownerMode ? '/owner/listings' : '/'}
          className="inline-flex items-center gap-1.5 text-body-2 font-medium text-earth/70 transition-colors hover:text-earth"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{ownerMode ? 'My Properties' : 'All stays'}</span>
        </Link>

        {ownerMode && ownerStatusMeta ? (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-micro font-semibold ${ownerStatusMeta.badgeClass}`}
          >
            <span>{ownerStatusMeta.label}</span>
          </span>
        ) : property.ownerVerified ? (
          <span
            aria-label="Verified Stay"
            title="Verified Stay"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-status-success-bg text-status-success-fg"
          >
            <BadgeCheck className="h-4 w-4" aria-hidden="true" />
          </span>
        ) : null}
      </div>

      {/* Loft-inspired centered peeking photo carousel */}
      {galleryPhotos.length > 0 ? (
        <section aria-label="Property photos" className="relative">
          <div className="flex items-stretch gap-3 overflow-hidden">
            {galleryPhotos.length > 1 && prevSlideIdx >= 0 ? (
              <button
                type="button"
                onClick={() => setActiveSlide(prevSlideIdx)}
                aria-label="Show previous photo"
                className="group relative hidden w-16 shrink-0 overflow-hidden rounded-r-3xl bg-surface-muted md:block lg:w-28"
              >
                <img
                  src={galleryPhotos[prevSlideIdx].url}
                  alt={`${property.name} previous view`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenPhotoIds((prev) => ({
                      ...prev,
                      [galleryPhotos[prevSlideIdx].id]: true,
                    }))
                  }
                  className="h-full w-full object-cover opacity-75 transition-opacity group-hover:opacity-100"
                />
              </button>
            ) : null}

            <div className="relative h-72 min-w-0 flex-1 overflow-hidden rounded-3xl bg-surface-muted sm:h-96">
              <button
                type="button"
                onClick={() => setLightboxIndex(safeSlide)}
                aria-label={`View photo ${safeSlide + 1} of ${galleryPhotos.length} full screen`}
                className="group relative block h-full w-full overflow-hidden text-left"
              >
                <img
                  src={galleryPhotos[safeSlide].url}
                  alt={`${property.name} photo ${safeSlide + 1}`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenPhotoIds((prev) => ({
                      ...prev,
                      [galleryPhotos[safeSlide].id]: true,
                    }))
                  }
                  className="h-full w-full object-cover transition-transform duration-base group-hover:scale-105"
                />
              </button>

              <button
                type="button"
                onClick={() => setLightboxIndex(safeSlide)}
                className="absolute bottom-4 left-4 inline-flex items-center gap-1.5 rounded-xl bg-earth/75 px-3 py-1.5 text-caption font-semibold text-on-brand shadow-sm backdrop-blur transition-colors hover:bg-earth"
              >
                <Images className="h-4 w-4" aria-hidden="true" />
                <span>{galleryPhotos.length}</span>
              </button>

              {galleryPhotos.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveSlide(prevSlideIdx)}
                    aria-label="Previous photo"
                    className="absolute left-3 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-border-subtle bg-surface-card/90 text-earth shadow-sm backdrop-blur transition-colors hover:bg-surface-card"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSlide(nextSlideIdx)}
                    aria-label="Next photo"
                    className="absolute right-3 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-border-subtle bg-surface-card/90 text-earth shadow-sm backdrop-blur transition-colors hover:bg-surface-card"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              ) : null}
            </div>

            {galleryPhotos.length > 1 && nextSlideIdx >= 0 ? (
              <button
                type="button"
                onClick={() => setActiveSlide(nextSlideIdx)}
                aria-label="Show next photo"
                className="group relative hidden w-16 shrink-0 overflow-hidden rounded-l-3xl bg-surface-muted md:block lg:w-28"
              >
                <img
                  src={galleryPhotos[nextSlideIdx].url}
                  alt={`${property.name} next view`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenPhotoIds((prev) => ({
                      ...prev,
                      [galleryPhotos[nextSlideIdx].id]: true,
                    }))
                  }
                  className="h-full w-full object-cover opacity-75 transition-opacity group-hover:opacity-100"
                />
              </button>
            ) : null}
          </div>
        </section>
      ) : ownerMode ? (
        <section
          aria-label="Property photos placeholder"
          className="flex h-56 flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-border-subtle bg-surface-muted/50 px-6 text-center"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-card text-earth shadow-sm">
            <Images className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <p className="font-sans text-body-2 font-semibold text-earth">
              {property.photos.length > 0
                ? `${property.photos.length} ${property.photos.length === 1 ? 'photo' : 'photos'} need re-upload`
                : 'No photos uploaded yet'}
            </p>
            <p className="mt-0.5 text-caption text-earth/65">
              Upload property photos so guests see your space right here.
            </p>
          </div>
          {canWrite ? (
            <Link
              to={editTargetUrl}
              className="inline-flex min-h-touch items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-4 py-2 text-caption font-semibold text-earth shadow-sm hover:bg-surface-hover"
            >
              <PencilLine className="h-4 w-4" aria-hidden="true" />
              <span>Manage photos</span>
            </Link>
          ) : null}
        </section>
      ) : null}

      {/* Main two-column layout */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3 lg:items-start">
        {/* Left column: clean borderless sections */}
        <div className="space-y-6 lg:col-span-2">
          {/* Section 1: Name, location, action buttons & general data */}
          <section className="space-y-4 border-b border-border-subtle pb-6">
            <header className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <h1 className="font-display text-heading-5 font-bold tracking-tight text-earth sm:text-heading-3">
                  {property.name}
                </h1>
                <p className="text-caption text-earth/70 sm:text-body-2">
                  {[
                    [property.areaName, property.town].filter(Boolean).join(', '),
                    shortAccommodationTypeLabel(property.accommodationTypeCode),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {ownerMode && canWrite ? (
                  <Link
                    to={editTargetUrl}
                    title={ownerDetail?.status === 'DRAFT' ? 'Complete setup' : 'Edit property'}
                    aria-label={ownerDetail?.status === 'DRAFT' ? 'Complete setup' : 'Edit property'}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-subtle bg-surface-card text-earth shadow-sm transition-colors hover:border-border-subtle hover:bg-surface-hover"
                  >
                    <PencilLine className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      void toggleSaved({
                        propertyId: property.propertyId,
                        name: property.name,
                      })
                    }
                    aria-label={saved ? 'Remove from saved' : 'Save stay'}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-subtle bg-surface-card text-earth shadow-sm transition-colors hover:border-border-subtle hover:bg-surface-hover"
                  >
                    <Heart
                      className={`h-4 w-4 ${saved ? 'fill-terracotta text-terracotta' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                )}

                {canShareStay ? (
                  <button
                    type="button"
                    onClick={handleShare}
                    title="Share stay"
                    aria-label="Share stay"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-subtle bg-surface-card text-earth shadow-sm transition-colors hover:border-border-subtle hover:bg-surface-hover"
                  >
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : null}

                {ownerMode && ownerDetail?.status === 'ACTIVE' ? (
                  <Link
                    to={`/properties/${ownerDetail.id}`}
                    title="Open public view"
                    aria-label="Open public view"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-subtle bg-surface-card text-earth shadow-sm transition-colors hover:border-border-subtle hover:bg-surface-hover"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : null}
              </div>
            </header>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-border-subtle pt-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-muted text-earth">
                  <Home className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-micro text-earth/65">Type</p>
                  <p className="text-caption font-semibold text-earth sm:text-body-2">
                    {shortAccommodationTypeLabel(property.accommodationTypeCode) || 'Stay'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-muted text-earth">
                  <BedDouble className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-micro text-earth/65">Rooms</p>
                  <p className="text-caption font-semibold text-earth sm:text-body-2">
                    {String(totalRoomUnits || property.units.length).padStart(2, '0')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-muted text-earth">
                  <Users className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-micro text-earth/65">Guests</p>
                  <p className="text-caption font-semibold text-earth sm:text-body-2">
                    {totalUnitCapacity > 0 ? `${totalUnitCapacity} max` : '—'}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Section 2: Overview */}
          <section className="space-y-4 border-b border-border-subtle pb-6">
            <h2 className="font-sans text-ui-title font-semibold text-earth">Overview</h2>

            {ownerMode && ownerDetail && ownerDetail.status === 'CORRECTIONS_REQUESTED' ? (
              <div className="rounded-2xl border border-status-warning-border bg-status-warning-bg p-4 text-status-warning-fg">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <div className="space-y-1">
                    <h3 className="text-body-2 font-semibold">Changes requested by reviewer</h3>
                    <p className="text-caption">
                      {ownerDetail.statusHistory.find(
                        (h) => h.toStatus === 'CORRECTIONS_REQUESTED',
                      )?.reason || 'Update your listing details and resubmit for review.'}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            {ownerMode && ownerDetail && ownerDetail.missingForSubmission.length > 0 ? (
              <div className="rounded-2xl border border-border-subtle bg-surface-muted/50 p-4">
                <div className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-5 w-5 shrink-0 text-earth/70" aria-hidden="true" />
                  <div className="space-y-1">
                    <h3 className="text-body-2 font-semibold text-earth">
                      Still needed before publishing live
                    </h3>
                    <p className="text-caption text-earth/75">
                      {ownerDetail.missingForSubmission.join(' · ')}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            {property.description ? (
              <div className="space-y-1.5">
                <h3 className="text-body-2 font-semibold text-earth">About this stay</h3>
                <p className="whitespace-pre-line text-body-2 leading-relaxed text-earth/80">
                  {property.description}
                </p>
              </div>
            ) : (
              <p className="text-body-2 text-earth/65">No property description added yet.</p>
            )}

            <div className="flex items-center gap-3.5 border-t border-border-subtle pt-4">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-status-success-bg text-status-success-fg">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-body-2 font-semibold text-earth">
                  {property.ownerVerified
                    ? 'Ghana Card & Property Ownership Verified'
                    : 'Protected by FindStay'}
                </h3>
                <p className="text-caption text-earth/70">
                  Owners complete identity and property checks before listings go live.
                </p>
              </div>
            </div>
          </section>

          {/* Section 3: Rooms */}
          <section className="space-y-4 border-b border-border-subtle pb-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-sans text-ui-title font-semibold text-earth">Rooms</h2>
              <span className="text-caption text-earth/65">
                {property.units.length} {property.units.length === 1 ? 'option' : 'options'}
              </span>
            </div>

            {property.units.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border-subtle bg-surface-muted/45 p-5 text-center text-body-2 text-earth/70">
                No rooms added yet.
              </div>
            ) : (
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
                          ? 'border-2 border-status-info-fg bg-status-info-bg/35 shadow-sm'
                          : 'border-border-subtle bg-surface-card hover:bg-surface-hover'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-body-2 font-semibold text-earth">{unit.name}</span>
                          {isSelected ? (
                            <span className="rounded-full bg-status-info-fg px-2 py-0.5 text-nano font-bold uppercase text-on-brand">
                              Selected
                            </span>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-caption text-earth/70">
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" aria-hidden="true" />
                            Up to {unit.maxGuests} guest{unit.maxGuests === 1 ? '' : 's'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <BedDouble className="h-3.5 w-3.5" aria-hidden="true" />
                            {unit.quantity} {unit.quantity === 1 ? 'unit' : 'units'}
                          </span>
                          {availability.status === 'ready' ? (
                            <span className="font-semibold text-earth">
                              {availability.available[unit.id]
                                ? 'Available for your dates'
                                : 'Not available for your dates'}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <p className="text-body-2 font-bold text-earth">
                        {formatGhsPesewas(unit.nightlyRatePesewas)}{' '}
                        <span className="text-caption font-normal text-earth/65">/ night</span>
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 4: Amenities */}
          <section className="space-y-4 border-b border-border-subtle pb-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-sans text-ui-title font-semibold text-earth">Amenities</h2>
              <span className="text-caption text-earth/65">{property.amenityCodes.length}</span>
            </div>

            {property.amenityCodes.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border-subtle bg-surface-muted/45 p-5 text-center text-body-2 text-earth/70">
                No amenities listed yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {property.amenityCodes.map((code) => (
                  <div
                    key={code}
                    className="flex items-center gap-3 py-1 text-body-2 text-earth"
                  >
                    {amenityIcon(code)}
                    <span>{amenitiesMap[code]?.name ?? code.replace(/_/g, ' ')}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Section 5: Location & Rules */}
          <section className="space-y-4 pb-2">
            <h2 className="font-sans text-ui-title font-semibold text-earth">Location &amp; Rules</h2>

            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-muted text-earth">
                <MapPin className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h3 className="text-body-2 font-semibold text-earth">Address &amp; area</h3>
                <p className="text-body-2 text-earth/75">
                  {[property.address, property.areaName, property.town, 'Ghana']
                    .filter(Boolean)
                    .join(', ')}
                </p>
              </div>
            </div>

            <StayLocationMap
              key={property.propertyId}
              name={property.name}
              town={property.town}
              address={[property.address, property.areaName, property.town, 'Ghana']
                .filter(Boolean)
                .join(', ')}
              latitude={property.latitude}
              longitude={property.longitude}
            />

            {property.houseRules ? (
              <div className="space-y-1.5 border-t border-border-subtle pt-4">
                <h3 className="text-body-2 font-semibold text-earth">House rules</h3>
                <p className="whitespace-pre-line text-body-2 leading-relaxed text-earth/80">
                  {property.houseRules}
                </p>
              </div>
            ) : null}
          </section>
        </div>

        {/* Right sticky summary card (Loft Valor venda layout) */}
        <aside className="lg:col-span-1">
          {ownerMode && ownerDetail ? (
            <div className="sticky top-24 space-y-5 rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-md">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-body-2 text-earth/70">Nightly rate</span>
                <div className="text-right">
                  <span className="font-display text-heading-4 font-bold text-status-success-fg">
                    {nightlyPesewas > 0 ? formatGhsPesewas(nightlyPesewas) : 'Unpriced'}
                  </span>
                  {nightlyPesewas > 0 ? (
                    <span className="block text-caption text-earth/65">per night</span>
                  ) : null}
                </div>
              </div>

              <div className="space-y-2.5 border-t border-border-subtle pt-4 text-body-2">
                <div className="flex items-center justify-between">
                  <span className="text-earth/65">Status</span>
                  <span className="font-semibold text-earth">
                    {ownerStatusMeta?.label ?? ownerDetail.status}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-earth/65">Rooms</span>
                  <span className="font-semibold text-earth">{property.units.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-earth/65">Photos</span>
                  <span className="font-semibold text-earth">{property.photos.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-earth/65">Verification</span>
                  <span className="font-semibold text-earth">
                    {isOwnerVerified
                      ? 'Verified'
                      : REQUIRE_OWNER_VERIFICATION
                        ? 'Pending'
                        : 'Optional'}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 border-t border-border-subtle pt-4">
                {canWrite ? (
                  <Link
                    to={editTargetUrl}
                    className="flex min-h-touch w-full items-center justify-center gap-2 rounded-2xl bg-status-info-fg px-5 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-opacity hover:opacity-90"
                  >
                    <PencilLine className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {ownerDetail.status === 'DRAFT' ? 'Complete setup' : 'Edit property'}
                    </span>
                  </Link>
                ) : null}

                {canViewCalendar ? (
                  <Link
                    to={`/owner/listings/${ownerDetail.id}/calendar`}
                    className="flex min-h-touch w-full items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-surface-card px-5 py-2.5 text-body-2 font-medium text-earth transition-colors hover:bg-surface-hover"
                  >
                    <Calendar className="h-4 w-4" aria-hidden="true" />
                    <span>Availability calendar</span>
                  </Link>
                ) : null}

                {canSubmit &&
                (ownerDetail.status === 'DRAFT' ||
                  ownerDetail.status === 'CORRECTIONS_REQUESTED') ? (
                  <button
                    type="button"
                    disabled={busyAction !== null || !canSubmitWithVerification || !ownerReadyToSubmit}
                    onClick={() => void handleOwnerSubmitForReview()}
                    className="flex min-h-touch w-full items-center justify-center gap-2 rounded-2xl bg-olive px-5 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-olive-hover disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {busyAction === 'submit' ? 'Submitting…' : 'Submit for review'}
                    </span>
                  </button>
                ) : null}

                {canWrite &&
                (ownerDetail.status === 'ACTIVE' || ownerDetail.status === 'PAUSED') ? (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleOwnerPauseToggle()}
                    className="flex min-h-touch w-full items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-canvas px-5 py-3 text-body-2 font-semibold text-earth transition-colors hover:bg-surface-hover disabled:opacity-50"
                  >
                    {ownerDetail.status === 'ACTIVE' ? (
                      <>
                        <PauseCircle className="h-4 w-4 text-terracotta-dark" aria-hidden="true" />
                        <span>{busyAction === 'status' ? 'Updating…' : 'Pause listing'}</span>
                      </>
                    ) : (
                      <>
                        <PlayCircle className="h-4 w-4 text-olive" aria-hidden="true" />
                        <span>{busyAction === 'status' ? 'Updating…' : 'Resume listing'}</span>
                      </>
                    )}
                  </button>
                ) : null}

                {canWrite && ownerDetail.status === 'DRAFT' ? (
                  confirmDelete ? (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleOwnerDeleteDraft()}
                        className="flex min-h-touch flex-1 items-center justify-center gap-1.5 rounded-2xl border border-status-error-border bg-status-error-bg px-4 py-2.5 text-caption font-semibold text-status-error-fg hover:bg-surface-hover disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        <span>{busyAction === 'delete' ? 'Deleting…' : 'Confirm delete'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => setConfirmDelete(false)}
                        className="flex min-h-touch items-center justify-center rounded-2xl border border-border-subtle bg-canvas px-4 py-2.5 text-caption font-medium text-earth hover:bg-surface-hover"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="flex min-h-touch w-full items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-canvas px-5 py-2.5 text-body-2 font-medium text-status-error-fg transition-colors hover:border-status-error-border hover:bg-status-error-bg"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>Delete draft</span>
                    </button>
                  )
                ) : null}
              </div>

              {REQUIRE_OWNER_VERIFICATION &&
              !isOwnerVerified &&
              (ownerDetail.status === 'DRAFT' ||
                ownerDetail.status === 'CORRECTIONS_REQUESTED') ? (
                <p className="text-center text-caption text-earth/65">
                  Verify your owner account in My Business before submitting live.
                </p>
              ) : null}
            </div>
          ) : (
            <div className="sticky top-24 space-y-5 rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-md">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-body-2 text-earth/70">Nightly rate</span>
                <div className="text-right">
                  <span className="font-display text-heading-4 font-bold text-status-success-fg">
                    {formatGhsPesewas(nightlyPesewas)}
                  </span>
                  <span className="block text-caption text-earth/65">per night</span>
                </div>
              </div>

              {selectedUnit ? (
                <div className="rounded-xl bg-surface-muted/60 px-3.5 py-2.5 text-caption text-earth">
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

              {nights > 0 ? (
                <div className="space-y-2 border-t border-border-subtle pt-4 text-body-2">
                  <div className="flex items-center justify-between text-earth/75">
                    <span>
                      {formatGhsPesewas(nightlyPesewas)} × {nights} night{nights === 1 ? '' : 's'}
                    </span>
                    <span className="font-semibold text-earth">
                      {formatGhsPesewas(totalPesewas)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-bold text-earth">
                    <span>Total (GHS)</span>
                    <span>{formatGhsPesewas(totalPesewas)}</span>
                  </div>
                </div>
              ) : (
                <p className="text-center text-caption text-terracotta-dark">
                  Choose a check-out date after check-in to calculate your stay total.
                </p>
              )}

              {nights > 0 ? (
                <p role="status" className="text-center text-caption font-semibold text-earth">
                  {availability.status === 'ready'
                    ? selectedFree
                      ? 'This room is available for your dates.'
                      : 'This room is not available for these dates. Try other dates or another room.'
                    : availability.status === 'error'
                      ? availability.message
                      : 'Checking availability…'}
                </p>
              ) : null}

              <button
                type="button"
                onClick={() => void handleReserveClick()}
                disabled={nights <= 0 || !selectedFree || busyAction !== null}
                className="flex min-h-touch w-full items-center justify-center gap-2 rounded-xl bg-status-info-fg px-4 py-2.5 text-caption font-semibold text-on-brand shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">
                  {busyAction === 'reserve' ? 'Sending request…' : 'Request booking'}
                </span>
              </button>
            </div>
          )}
        </aside>
      </div>

      {/* Fullscreen Photo Lightbox */}
      {lightboxIndex !== null && galleryPhotos[lightboxIndex] && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Property photo viewer"
              onClick={(e) => {
                if (e.target === e.currentTarget) setLightboxIndex(null);
              }}
              className="fixed inset-0 z-top flex h-screen flex-col items-center overflow-hidden bg-earth/95 p-4 sm:p-6"
            >
              <div className="mb-3 flex w-full max-w-5xl shrink-0 items-center justify-between gap-3 text-on-brand">
                <span className="text-caption font-semibold">
                  Photo {lightboxIndex + 1} of {galleryPhotos.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={lightboxFill}
                    onClick={() => setLightboxFill((prev) => !prev)}
                    className="inline-flex min-h-touch items-center gap-1.5 rounded-full bg-surface-card/15 px-3.5 text-caption font-semibold text-on-brand transition-colors hover:bg-surface-card/25"
                  >
                    <Maximize2 className="h-4 w-4" aria-hidden="true" />
                    <span>{lightboxFill ? 'Fit' : 'Fill'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(null)}
                    aria-label="Close photo viewer"
                    className="inline-flex min-h-touch min-w-touch items-center justify-center rounded-full bg-surface-card/15 text-on-brand transition-colors hover:bg-surface-card/25"
                  >
                    <X className="h-6 w-6" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div
                onClick={(e) => {
                  if (e.target === e.currentTarget) setLightboxIndex(null);
                }}
                className="relative flex min-h-0 w-full max-w-5xl flex-1 items-center justify-center gap-3 overflow-hidden"
              >
                {galleryPhotos.length > 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex((prev) =>
                        prev === null
                          ? 0
                          : (prev - 1 + galleryPhotos.length) % galleryPhotos.length,
                      )
                    }
                    aria-label="Previous photo"
                    className="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-full bg-surface-card/20 text-on-brand transition-colors hover:bg-surface-card/30"
                  >
                    <ChevronLeft className="h-6 w-6" aria-hidden="true" />
                  </button>
                ) : null}

                <div
                  onClick={(e) => {
                    if (e.target === e.currentTarget) setLightboxIndex(null);
                  }}
                  className="flex h-full min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden"
                >
                  <img
                    src={galleryPhotos[lightboxIndex].url}
                    alt={`${property.name} full view ${lightboxIndex + 1}`}
                    referrerPolicy="no-referrer"
                    className={
                      lightboxFill
                        ? 'h-full w-full rounded-2xl object-cover'
                        : 'max-h-full max-w-full rounded-2xl object-contain'
                    }
                  />
                </div>

                {galleryPhotos.length > 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex((prev) =>
                        prev === null ? 0 : (prev + 1) % galleryPhotos.length,
                      )
                    }
                    aria-label="Next photo"
                    className="inline-flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-full bg-surface-card/20 text-on-brand transition-colors hover:bg-surface-card/30"
                  >
                    <ChevronRight className="h-6 w-6" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
};
