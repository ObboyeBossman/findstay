import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  Home,
  MapPin,
  PencilLine,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import hostStandoutSeatUrl from '../assets/host-standout-seat.jpg';
import { StatusBadge } from '../components/StatusBadge';
import { InlineError, SkeletonList } from '../components/ui';
import { useAuth } from '../features/identity';
import {
  fetchOwnerProperties,
  formatGhsPesewas,
  type PropertyListItemResponse,
} from '../features/listing';
import { fetchOwnerOrganization, type OrganizationProfile } from '../features/organization';
import {
  fetchOwnerVerificationStatus,
  type OwnerVerificationStatusResponse,
} from '../features/verification';

type HostViewTab = 'overview' | 'listings' | 'setup';

function verificationBadgeVariant(
  status?: string,
): { variant: 'success' | 'warning' | 'error' | 'info'; label: string } {
  switch (status) {
    case 'APPROVED':
      return { variant: 'success', label: 'Verified' };
    case 'PENDING':
      return { variant: 'warning', label: 'In Review' };
    case 'PARTIALLY_REJECTED':
    case 'REJECTED':
      return { variant: 'error', label: 'Action Needed' };
    default:
      return { variant: 'info', label: 'Unverified' };
  }
}

function listingBadgeVariant(
  status: string,
): { variant: 'success' | 'warning' | 'error' | 'info'; label: string } {
  switch (status) {
    case 'ACTIVE':
      return { variant: 'success', label: 'Live' };
    case 'PENDING_REVIEW':
      return { variant: 'warning', label: 'In Review' };
    case 'CORRECTIONS_REQUESTED':
    case 'REJECTED':
    case 'SUSPENDED':
      return { variant: 'error', label: status.replace(/_/g, ' ') };
    case 'PAUSED':
      return { variant: 'info', label: 'Paused' };
    default:
      return { variant: 'info', label: 'Draft' };
  }
}

/**
 * Calm, FindStay-native Owner Hosting Overview (`/owner`):
 * - Centered segmented pill switcher (`Overview`, `Listings`, `Setup`).
 * - Serene focused empty/onboarding canvas when starting out, paired with a
 *   quiet live summary ribbon — distinctly FindStay in warm earth/ivory/terracotta.
 * - Clean property overview cards when listings exist.
 */
export const OwnerAreaPage: React.FC = () => {
  const { session, sessionContext, hasPermission } = useAuth();
  const accessToken = session?.access_token ?? '';

  const canManageOrg = hasPermission('org.staff.manage');
  const canVerify = hasPermission('verification.read');
  const canWriteListings = hasPermission('listing.write');

  const [activeTab, setActiveTab] = useState<HostViewTab>('overview');
  const [org, setOrg] = useState<OrganizationProfile | null>(null);
  const [verification, setVerification] = useState<OwnerVerificationStatusResponse | null>(null);
  const [properties, setProperties] = useState<PropertyListItemResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);

    Promise.allSettled([
      fetchOwnerOrganization(accessToken),
      canVerify ? fetchOwnerVerificationStatus(accessToken) : Promise.resolve(null),
      fetchOwnerProperties(accessToken),
    ])
      .then(([orgRes, verRes, propRes]) => {
        if (!active) return;
        if (orgRes.status === 'fulfilled') setOrg(orgRes.value);
        if (verRes.status === 'fulfilled' && verRes.value) setVerification(verRes.value);
        if (propRes.status === 'fulfilled') {
          setProperties(propRes.value);
        } else {
          setError('Unable to load your hosting summary right now.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [accessToken, canVerify]);

  const stats = useMemo(() => {
    const activeCount = properties.filter((p) => p.status === 'ACTIVE').length;
    const reviewCount = properties.filter(
      (p) => p.status === 'PENDING_REVIEW' || p.status === 'CORRECTIONS_REQUESTED',
    ).length;
    const totalUnits = properties.reduce((sum, p) => sum + p.unitCount, 0);
    return { activeCount, reviewCount, totalUnits };
  }, [properties]);

  const verificationStatus =
    verification?.organizationVerificationStatus ?? org?.verificationStatus ?? 'NOT_SUBMITTED';
  const verBadge = verificationBadgeVariant(verificationStatus);
  const isVerified = verificationStatus === 'APPROVED';

  const checklist = [
    {
      label: 'Company Profile',
      description: 'Add your business name and host profile.',
      icon: Building2,
      done: Boolean(org?.displayName),
      to: '/owner/org',
      visible: canManageOrg,
      cta: 'Company settings',
    },
    {
      label: 'Owner Verification',
      description: 'Submit Ghana Card, ownership proof & GTA check.',
      icon: ShieldCheck,
      done: isVerified,
      to: '/owner/verification',
      visible: canVerify,
      cta:
        verificationStatus === 'PENDING'
          ? 'View status'
          : isVerified
            ? 'Verified'
            : 'Verify now',
    },
    {
      label: 'First Listing',
      description: 'Add rooms, nightly GH₵ rates & photos.',
      icon: Home,
      done: properties.length > 0,
      to: '/owner/listings',
      visible: true,
      cta: properties.length > 0 ? 'Manage listings' : 'Add stay',
    },
    {
      label: 'Availability',
      description: 'Keep open dates and blocks up to date.',
      icon: CalendarDays,
      done: stats.activeCount > 0,
      to: '/owner/calendar',
      visible: true,
      cta: 'Open calendar',
    },
  ].filter((item) => item.visible);

  const completedSteps = checklist.filter((step) => step.done).length;
  const activeStepIdx = checklist.findIndex((step) => !step.done);
  const highlightedStepIdx = activeStepIdx === -1 ? checklist.length - 1 : activeStepIdx;
  const firstName = sessionContext?.profile.fullName?.split(' ')[0] ?? 'Host';

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <SkeletonList count={3} />
      </div>
    );
  }

  const renderPropertyCards = () => (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
      {properties.slice(0, 6).map((prop) => {
        const badge = listingBadgeVariant(prop.status);
        return (
          <article
            key={prop.id}
            className="flex flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-sm transition-all hover:shadow-md"
          >
            <div className="relative h-32 w-full bg-ivory sm:aspect-video sm:h-auto">
              {prop.coverPhotoUrl ? (
                <img
                  src={prop.coverPhotoUrl}
                  alt={prop.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-terracotta-dark/55">
                  <Building2 className="h-7 w-7" aria-hidden="true" />
                </div>
              )}
              <div className="absolute left-2.5 top-2.5 sm:left-3 sm:top-3">
                <StatusBadge variant={badge.variant} label={badge.label} />
              </div>
            </div>

            <div className="flex flex-1 flex-col p-3 sm:p-4">
              <h3 className="truncate font-display text-caption font-bold text-earth sm:text-body-2">
                {prop.name}
              </h3>
              <p className="mt-0.5 flex items-center gap-1 text-nano text-earth/65 sm:text-micro">
                <MapPin className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                <span className="truncate">
                  {[prop.areaName, prop.town].filter(Boolean).join(', ')}
                </span>
              </p>

              <div className="my-2.5 flex items-center justify-between border-y border-border-subtle py-1.5 text-nano sm:my-3 sm:py-2 sm:text-micro">
                <span className="font-medium text-earth/70">
                  {prop.unitCount} unit{prop.unitCount === 1 ? '' : 's'}
                </span>
                <span className="font-bold text-olive">
                  {prop.fromPricePesewas
                    ? `${formatGhsPesewas(prop.fromPricePesewas)} / night`
                    : 'Rate not set'}
                </span>
              </div>

              <div className="mt-auto flex items-center gap-2 pt-1">
                <Link
                  to={`/owner/listings/${prop.id}/edit`}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-border-subtle bg-surface-card px-2.5 py-1.5 text-nano font-bold text-earth transition-colors hover:bg-surface-hover sm:gap-1.5 sm:px-3 sm:text-micro"
                >
                  <PencilLine className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </Link>
                <Link
                  to={`/owner/listings/${prop.id}/calendar`}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-earth px-2.5 py-1.5 text-nano font-bold text-on-brand transition-colors hover:bg-terracotta-dark sm:gap-1.5 sm:px-3 sm:text-micro"
                >
                  <CalendarDays className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                  <span>Calendar</span>
                </Link>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );

  return (
    <div className="w-full min-w-0 space-y-4 sm:space-y-6">
      {/* Centered FindStay Pill Switcher */}
      <div className="flex justify-center">
        <div
          role="tablist"
          aria-label="Hosting workspace views"
          className="inline-flex max-w-full items-center gap-0.5 rounded-full border border-border-subtle bg-surface-card p-0.5 shadow-sm sm:gap-1 sm:p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'overview'}
            onClick={() => setActiveTab('overview')}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-nano font-semibold transition-colors sm:px-4 sm:py-1.5 sm:text-caption ${
              activeTab === 'overview'
                ? 'bg-earth text-on-brand'
                : 'text-earth/70 hover:text-earth'
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'listings'}
            onClick={() => setActiveTab('listings')}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-nano font-semibold transition-colors sm:px-4 sm:py-1.5 sm:text-caption ${
              activeTab === 'listings'
                ? 'bg-earth text-on-brand'
                : 'text-earth/70 hover:text-earth'
            }`}
          >
            Listings<span className="hidden sm:inline"> ({properties.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'setup'}
            onClick={() => setActiveTab('setup')}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-nano font-semibold transition-colors sm:px-4 sm:py-1.5 sm:text-caption ${
              activeTab === 'setup'
                ? 'bg-earth text-on-brand'
                : 'text-earth/70 hover:text-earth'
            }`}
          >
            Setup ({completedSteps}/{checklist.length})
          </button>
        </div>
      </div>

      {error ? <InlineError id="owner-dashboard-error" message={error} /> : null}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' ? (
        <div className="space-y-4 sm:space-y-6">
          {/* Minimal Dark Editorial Overview Hero */}
          <header className="relative flex flex-col justify-between overflow-hidden rounded-2xl bg-earth px-4 py-3.5 text-on-brand shadow-sm sm:min-h-48 sm:rounded-3xl sm:px-8 sm:py-7 sm:shadow-md">
            <svg
              viewBox="0 0 800 280"
              preserveAspectRatio="xMaxYMid slice"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-40 sm:opacity-100"
            >
              <path
                d="M 740 52 C 775 115, 700 185, 595 190 C 485 196, 445 135, 500 108 C 555 82, 625 140, 585 208 C 540 272, 420 225, 365 162 C 305 95, 210 118, 175 178"
                fill="none"
                strokeWidth="2.2"
                strokeLinecap="round"
                className="stroke-terracotta"
              />
            </svg>

            {/* Top Row: Uppercase Org / Brand Mark */}
            <div className="relative z-raised flex min-w-0 items-center justify-end">
              <span className="truncate font-display text-nano font-semibold uppercase tracking-wider text-on-brand/75 sm:text-caption">
                {org?.displayName ?? 'FindStay'}
              </span>
            </div>

            {/* Bottom Row: Stacked Editorial Typography + Action */}
            <div className="relative z-raised mt-2.5 flex flex-col gap-2.5 sm:mt-8 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <h1 className="font-display text-body-1 font-bold leading-snug tracking-tight text-on-brand sm:text-heading-2 sm:font-black sm:leading-none">
                  <span className="block">Welcome, {firstName}.</span>
                  <span className="block text-terracotta sm:mt-1">
                    {!isVerified
                      ? 'Verify to host'
                      : properties.length === 0
                        ? 'Ready to list'
                        : `${stats.activeCount} live ${stats.activeCount === 1 ? 'stay' : 'stays'}`}
                  </span>
                </h1>
                <p className="mt-1 text-nano font-medium uppercase tracking-wide text-on-brand/70 sm:mt-2">
                  {!isVerified
                    ? 'Verify to unlock listings'
                    : properties.length === 0
                      ? 'Add your first property, rates & photos'
                      : `${properties.length} properties · ${stats.totalUnits} total units`}
                </p>
              </div>

              <div className="flex shrink-0 items-center">
                {!isVerified && canVerify ? (
                  <Link
                    to="/owner/verification"
                    className="inline-flex w-fit items-center gap-1.5 rounded-full bg-terracotta-dark px-3.5 py-1.5 text-nano font-semibold text-on-brand transition-colors hover:bg-terracotta sm:px-5 sm:py-2 sm:text-caption"
                  >
                    <span>Complete verification</span>
                    <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                ) : canWriteListings ? (
                  <Link
                    to="/owner/listings"
                    className="inline-flex w-fit items-center gap-1.5 rounded-full bg-terracotta-dark px-3.5 py-1.5 text-nano font-semibold text-on-brand transition-colors hover:bg-terracotta sm:px-5 sm:py-2 sm:text-caption"
                  >
                    <Plus className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{properties.length === 0 ? 'Create listing' : 'Add listing'}</span>
                  </Link>
                ) : null}
              </div>
            </div>
          </header>

          {/* Quiet Minimal Summary Row */}
          <section
            aria-label="Hosting summary"
            className="grid grid-cols-4 divide-x divide-border-subtle border-b border-border-subtle py-2.5 text-center sm:py-4"
          >
            <div className="min-w-0 px-1 sm:px-2">
              <p className="font-display text-body-2 font-bold text-earth sm:text-heading-5">
                {properties.length}
              </p>
              <p className="truncate text-nano font-semibold uppercase tracking-wide text-earth/60">
                Listings
              </p>
            </div>
            <div className="min-w-0 px-1 sm:px-2">
              <p className="font-display text-body-2 font-bold text-earth sm:text-heading-5">
                {stats.totalUnits}
              </p>
              <p className="truncate text-nano font-semibold uppercase tracking-wide text-earth/60">
                Units
              </p>
            </div>
            <div className="min-w-0 px-1 sm:px-2">
              <p className="font-display text-body-2 font-bold text-olive sm:text-heading-5">
                {stats.activeCount}
              </p>
              <p className="truncate text-nano font-semibold uppercase tracking-wide text-earth/60">
                Live
              </p>
            </div>
            <div className="flex min-w-0 flex-col items-center justify-center px-1 sm:px-2">
              <p
                className={`truncate font-display text-micro font-bold sm:text-body-1 ${
                  verBadge.variant === 'success'
                    ? 'text-olive'
                    : verBadge.variant === 'error' || verBadge.variant === 'warning'
                      ? 'text-terracotta-dark'
                      : 'text-earth'
                }`}
              >
                {verBadge.label}
              </p>
              <p className="truncate text-nano font-semibold uppercase tracking-wide text-earth/60">
                Account
              </p>
            </div>
          </section>

          {properties.length === 0 ? (
            /* Standout-Seat Editorial Row */
            <div className="flex items-center gap-3.5 py-1.5 sm:gap-6 sm:py-3">
              <div className="h-16 w-24 shrink-0 overflow-hidden rounded-lg sm:h-28 sm:w-48">
                <img
                  src={hostStandoutSeatUrl}
                  alt="Your standout hosting space on FindStay"
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="min-w-0 flex-1 text-left">
                <h2 className="font-display text-caption font-bold leading-snug text-earth sm:text-body-1">
                  {isVerified
                    ? 'Make your stay stand out'
                    : 'Your space is reserved on FindStay'}
                </h2>
                <p className="mt-0.5 text-nano leading-snug text-earth/65 sm:mt-1 sm:text-caption">
                  {isVerified
                    ? 'Publish your first stay with verified details, GH₵ rates & photos.'
                    : 'Finish your setup checklist so guests across Ghana can book your stay.'}
                </p>
                <div className="mt-1.5 sm:mt-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('setup')}
                    className="inline-flex items-center gap-1 text-nano font-semibold text-terracotta-dark transition-colors hover:underline sm:gap-1.5 sm:text-caption"
                  >
                    <span>Setup checklist ({completedSteps}/{checklist.length})</span>
                    <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            renderPropertyCards()
          )}
        </div>
      ) : null}

      {/* TAB 2: LISTINGS PREVIEW */}
      {activeTab === 'listings' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-body-1 font-bold text-earth">Your properties</h2>
            <Link
              to="/owner/listings"
              className="inline-flex items-center gap-1 text-caption font-semibold text-terracotta-dark hover:underline"
            >
              <span>Manage all</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {properties.length === 0 ? (
            <div className="mx-auto flex max-w-sm flex-col items-center py-8 text-center">
              <Building2 className="mb-2 h-6 w-6 text-terracotta-dark" aria-hidden="true" />
              <p className="font-display text-body-1 font-bold text-earth">No listings yet</p>
              <p className="mt-1 text-caption text-earth/65">
                {isVerified
                  ? 'Start a property draft to add rooms, nightly GH₵ rates, and photos.'
                  : 'Complete owner verification first to create your first listing.'}
              </p>
              <Link
                to={isVerified ? '/owner/listings' : '/owner/verification'}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-earth px-4 py-2 text-caption font-semibold text-on-brand transition-colors hover:bg-terracotta-dark"
              >
                <span>{isVerified ? 'Add property' : 'Go to verification'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            renderPropertyCards()
          )}
        </div>
      ) : null}

      {/* TAB 3: VERTICAL ALTERNATING SETUP TIMELINE */}
      {activeTab === 'setup' ? (
        <section aria-label="Hosting setup process" className="mx-auto max-w-3xl py-2 sm:py-4">
          {/* Centered Process Header */}
          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3 py-1 text-nano font-bold uppercase tracking-wider text-earth/70 shadow-sm">
              <span>{String(completedSteps).padStart(2, '0')}</span>
              <span className="h-1 w-1 rounded-full bg-terracotta-dark" aria-hidden="true" />
              <span>Setup Process</span>
            </span>
            <h2 className="mt-3 font-display text-heading-4 font-bold text-earth sm:text-heading-3">
              Hosting Setup
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-caption text-earth/65">
              A simple step-by-step path to verify your account, publish your first stay, and keep
              your availability ready for guests.
            </p>
          </div>

          {/* Alternating Vertical Timeline */}
          <div className="relative mt-8 space-y-3 sm:mt-10 sm:space-y-4">
            {/* Desktop Center Vertical Spine */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-10 left-1/2 hidden w-px -translate-x-1/2 bg-border-subtle sm:block"
            />
            {/* Mobile Left Vertical Spine */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-6 left-5 w-px bg-border-subtle sm:hidden"
            />

            {checklist.map((step, idx) => {
              const Icon = step.icon;
              const stepNum = String(idx + 1).padStart(2, '0');
              const isHighlighted = idx === highlightedStepIdx;
              const isEven = idx % 2 === 1;

              const iconCluster = (
                <div
                  className={`flex items-center gap-3 ${
                    isEven ? 'sm:justify-start' : 'sm:flex-row-reverse sm:justify-start'
                  }`}
                >
                  <span className="text-nano font-bold tracking-wider text-earth/45">
                    {stepNum}
                  </span>
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition-all ${
                      isHighlighted
                        ? 'border-earth bg-earth text-on-brand shadow-md'
                        : step.done
                          ? 'border-status-success-border bg-status-success-bg text-status-success-fg'
                          : 'border-border-subtle bg-surface-card text-earth/80 shadow-sm group-hover:border-terracotta-dark/40'
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                </div>
              );

              const textBlock = (
                <div className={isEven ? 'sm:text-right' : 'sm:text-left'}>
                  <div
                    className={`flex flex-wrap items-center gap-2 ${
                      isEven ? 'sm:justify-end' : 'sm:justify-start'
                    }`}
                  >
                    <h3 className="font-display text-body-2 font-bold text-earth">{step.label}</h3>
                    {step.done ? (
                      <span className="rounded-full bg-status-success-bg px-2 py-0.5 text-nano font-bold text-status-success-fg">
                        Done
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-micro text-earth/65 sm:text-caption">{step.description}</p>
                  <span
                    className={`mt-2 inline-flex items-center gap-1 text-micro font-bold transition-colors ${
                      isHighlighted
                        ? 'text-terracotta-dark group-hover:text-earth'
                        : 'text-earth/75 group-hover:text-terracotta-dark'
                    }`}
                  >
                    <span>{step.cta}</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </span>
                </div>
              );

              const centerDot = (
                <div className="relative z-raised flex h-6 w-6 shrink-0 items-center justify-center sm:h-8 sm:w-8">
                  {step.done ? (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-olive text-on-brand shadow-sm sm:h-5 sm:w-5">
                      <Check className="h-2.5 w-2.5 sm:h-3 sm:w-3" aria-hidden="true" />
                    </span>
                  ) : isHighlighted ? (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-terracotta/20 ring-2 ring-ivory sm:h-6 sm:w-6 sm:ring-4">
                      <span className="h-2 w-2 rounded-full bg-terracotta-dark sm:h-2.5 sm:w-2.5" />
                    </span>
                  ) : (
                    <span className="h-3 w-3 rounded-full border-2 border-border-subtle bg-surface-card sm:h-3.5 sm:w-3.5" />
                  )}
                </div>
              );

              return (
                <Link
                  key={step.label}
                  to={step.to}
                  className={`group relative block rounded-2xl px-2.5 py-2.5 transition-all sm:rounded-3xl sm:px-6 sm:py-5 ${
                    isHighlighted
                      ? 'border border-border-subtle/80 bg-ivory shadow-sm'
                      : 'border border-transparent hover:bg-surface-card/70'
                  }`}
                >
                  {/* Desktop Alternating 3-Part Row (Left | Center Spine Dot | Right) */}
                  <div className="hidden items-center gap-8 sm:flex">
                    <div className="min-w-0 flex-1">{isEven ? textBlock : iconCluster}</div>
                    {centerDot}
                    <div className="min-w-0 flex-1">{isEven ? iconCluster : textBlock}</div>
                  </div>

                  {/* Compact Mobile Timeline Row */}
                  <div className="flex items-center gap-2.5 sm:hidden">
                    {centerDot}
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                        isHighlighted
                          ? 'border-earth bg-earth text-on-brand shadow-sm'
                          : step.done
                            ? 'border-status-success-border bg-status-success-bg text-status-success-fg'
                            : 'border-border-subtle bg-surface-card text-earth/80'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-nano font-bold text-earth/45">{stepNum}</span>
                        <h3 className="font-display text-micro font-bold leading-snug text-earth">
                          {step.label}
                        </h3>
                        {step.done ? (
                          <span className="shrink-0 rounded-full bg-status-success-bg px-1.5 py-0.5 text-nano font-bold text-status-success-fg">
                            Done
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-nano leading-snug text-earth/65">
                        {step.description}
                      </p>
                    </div>
                    <ArrowRight
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isHighlighted ? 'text-terracotta-dark' : 'text-earth/45'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
};
