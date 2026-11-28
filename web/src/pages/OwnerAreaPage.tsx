import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Circle,
  MapPin,
  Plus,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState, InlineError, SkeletonList } from '../components/ui';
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

function verificationBadgeVariant(
  status?: string,
): { variant: 'success' | 'warning' | 'error' | 'info'; label: string } {
  switch (status) {
    case 'APPROVED':
      return { variant: 'success', label: 'Verified Owner' };
    case 'PENDING':
      return { variant: 'warning', label: 'Verification Pending' };
    case 'PARTIALLY_REJECTED':
    case 'REJECTED':
      return { variant: 'error', label: 'Action Required' };
    default:
      return { variant: 'info', label: 'Not Verified Yet' };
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
 * Live Owner Portal Dashboard (`/owner`).
 * Loads organisation profile, verification status, and properties from the live API.
 */
export const OwnerAreaPage: React.FC = () => {
  const { session, sessionContext, hasPermission } = useAuth();
  const accessToken = session?.access_token ?? '';

  const canManageOrg = hasPermission('org.staff.manage');
  const canVerify = hasPermission('verification.read');
  const canWriteListings = hasPermission('listing.write');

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
          setError('Unable to load your property summary right now.');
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

  const checklist = [
    {
      label: 'Set up your company profile',
      done: Boolean(org?.displayName),
      to: '/owner/org',
      visible: canManageOrg,
      cta: 'Company settings',
    },
    {
      label: 'Verify your identity & property documents',
      done: verificationStatus === 'APPROVED',
      to: '/owner/verification',
      visible: canVerify,
      cta:
        verificationStatus === 'PENDING'
          ? 'View status'
          : verificationStatus === 'APPROVED'
            ? 'Verified'
            : 'Start verification',
    },
    {
      label: 'Create your first listing with rooms & photos',
      done: properties.length > 0,
      to: '/owner/listings',
      visible: true,
      cta: properties.length > 0 ? 'Manage listings' : 'Create listing',
    },
    {
      label: 'Keep your availability calendar up to date',
      done: stats.activeCount > 0,
      to: '/owner/calendar',
      visible: true,
      cta: 'Open calendar',
    },
  ].filter((item) => item.visible);

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonList count={4} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <header className="flex flex-col gap-4 rounded-3xl border border-border-subtle bg-ivory p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-caption font-semibold text-olive">
              {org?.displayName ?? 'Owner Portal'}
            </span>
            <StatusBadge variant={verBadge.variant} label={verBadge.label} />
          </div>
          <h1 className="font-display text-heading-3 font-bold text-earth">
            Welcome back, {sessionContext?.profile.fullName?.split(' ')[0] ?? 'Host'}
          </h1>
          <p className="max-w-2xl text-body-2 text-earth/75">
            Manage your verification status, Takoradi listings, nightly GH₵ pricing, and
            availability calendar in one place.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-3">
          {verificationStatus !== 'APPROVED' && canVerify ? (
            <Link
              to="/owner/verification"
              className="inline-flex min-h-touch items-center gap-2 rounded-full bg-terracotta-dark px-5 py-2.5 text-caption font-semibold text-on-brand transition-colors hover:bg-earth"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Complete verification</span>
            </Link>
          ) : null}
          {canWriteListings ? (
            <Link
              to="/owner/listings"
              className="inline-flex min-h-touch items-center gap-2 rounded-full bg-olive px-5 py-2.5 text-caption font-semibold text-on-brand transition-colors hover:bg-olive-hover"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Manage listings</span>
            </Link>
          ) : null}
        </div>
      </header>

      {error ? <InlineError id="owner-dashboard-error" message={error} /> : null}

      {/* KPI Metric Cards */}
      <section aria-label="Host overview metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border-subtle bg-surface-card p-5">
          <p className="text-caption font-medium text-earth/70">Verification</p>
          <p className="mt-2 font-display text-heading-5 font-bold text-earth">
            {verBadge.label}
          </p>
        </div>

        <div className="rounded-2xl border border-border-subtle bg-surface-card p-5">
          <p className="text-caption font-medium text-earth/70">Live listings</p>
          <p className="mt-2 font-display text-heading-4 font-bold text-olive">
            {stats.activeCount}
          </p>
        </div>

        <div className="rounded-2xl border border-border-subtle bg-surface-card p-5">
          <p className="text-caption font-medium text-earth/70">Pending / Review</p>
          <p className="mt-2 font-display text-heading-4 font-bold text-terracotta-dark">
            {stats.reviewCount}
          </p>
        </div>

        <div className="rounded-2xl border border-border-subtle bg-surface-card p-5">
          <p className="text-caption font-medium text-earth/70">Total rooms &amp; units</p>
          <p className="mt-2 font-display text-heading-4 font-bold text-earth">
            {stats.totalUnits}
          </p>
        </div>
      </section>

      {/* Onboarding / Host Next Steps */}
      <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface-card p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-heading-5 font-bold text-earth">
            Hosting checklist
          </h2>
          {canManageOrg ? (
            <Link
              to="/owner/org"
              className="inline-flex items-center gap-1 text-caption font-semibold text-olive hover:underline"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Team &amp; staff</span>
            </Link>
          ) : null}
        </div>

        <div className="divide-y divide-border-subtle">
          {checklist.map((step) => (
            <div
              key={step.label}
              className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3">
                {step.done ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-olive" aria-hidden="true" />
                ) : (
                  <Circle className="h-5 w-5 shrink-0 text-earth/40" aria-hidden="true" />
                )}
                <span
                  className={`text-body-2 ${
                    step.done ? 'font-medium text-earth/70' : 'font-semibold text-earth'
                  }`}
                >
                  {step.label}
                </span>
              </div>
              <Link
                to={step.to}
                className="inline-flex items-center gap-1 text-caption font-semibold text-olive hover:underline"
              >
                <span>{step.cta}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Properties Preview */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-heading-5 font-bold text-earth">
            Your properties
          </h2>
          <Link
            to="/owner/listings"
            className="text-caption font-semibold text-olive hover:underline"
          >
            View all ({properties.length})
          </Link>
        </div>

        {properties.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No properties yet"
            description={
              verificationStatus === 'APPROVED'
                ? 'Your account is verified! Add your first Takoradi property, rooms, and photos to publish.'
                : 'Complete owner verification first, then add your properties, rooms, and nightly GH₵ prices.'
            }
            actionLabel={
              verificationStatus === 'APPROVED' ? 'Add your first property' : 'Go to verification'
            }
            onAction={() => {
              window.location.href =
                verificationStatus === 'APPROVED' ? '/owner/listings' : '/owner/verification';
            }}
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {properties.slice(0, 6).map((prop) => {
              const badge = listingBadgeVariant(prop.status);
              return (
                <article
                  key={prop.id}
                  className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-sm"
                >
                  <div className="relative aspect-video w-full bg-surface-muted">
                    {prop.coverPhotoUrl ? (
                      <img
                        src={prop.coverPhotoUrl}
                        alt={prop.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-earth/45">
                        <Building2 className="h-9 w-9" aria-hidden="true" />
                      </div>
                    )}
                    <div className="absolute left-3 top-3">
                      <StatusBadge variant={badge.variant} label={badge.label} />
                    </div>
                  </div>

                  <div className="space-y-3 p-4">
                    <div>
                      <h3 className="truncate text-body-2 font-bold text-earth">{prop.name}</h3>
                      <p className="mt-0.5 flex items-center gap-1 text-caption text-earth/70">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{[prop.areaName, prop.town].filter(Boolean).join(', ')}</span>
                      </p>
                    </div>

                    <div className="flex items-center justify-between text-caption">
                      <span className="text-earth/75">
                        {prop.unitCount} unit{prop.unitCount === 1 ? '' : 's'}
                      </span>
                      <span className="font-bold text-olive">
                        {prop.fromPricePesewas
                          ? `${formatGhsPesewas(prop.fromPricePesewas)} / night`
                          : 'Rate not set'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 border-t border-border-subtle pt-3">
                      <Link
                        to={`/owner/listings/${prop.id}/edit`}
                        className="inline-flex min-h-touch flex-1 items-center justify-center rounded-xl border border-border-subtle bg-surface-card px-3 py-1.5 text-caption font-semibold text-earth hover:bg-surface-hover"
                      >
                        Edit listing
                      </Link>
                      <Link
                        to={`/owner/listings/${prop.id}/calendar`}
                        className="inline-flex min-h-touch items-center justify-center gap-1.5 rounded-xl bg-surface-muted px-3 py-1.5 text-caption font-semibold text-earth hover:bg-sand/40"
                      >
                        <CalendarDays className="h-4 w-4" aria-hidden="true" />
                        <span>Calendar</span>
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
