import React from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  MapPin,
  PencilLine,
} from '../components/icons';
import ownerSleepingBeaverUrl from '../assets/owner-sleeping-beaver.png';
import { OwnerOverviewAside } from '../components/OwnerOverviewAside';
import { OwnerOverviewSkeleton } from '../components/PortalShimmers';
import { useRouteLoadingGate } from '../components/routeLoaderStore';
import { StatusBadge } from '../components/StatusBadge';
import { InlineError } from '../components/ui';
import { useAuth } from '../features/identity';
import {
  formatGhsPesewas,
  useOwnerWorkspaceState,
  type OwnerWorkspaceState,
} from '../features/listing';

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

/**
 * Clean Owner Overview (`/owner`):
 * - Main workspace stays open and uncluttered with the transparent sleeping beaver empty state
 *   and single `Complete your listing` trigger opening a viewport-aware checklist popover.
 * - Right-hand compact Overview & Stats card (`OwnerOverviewAside`) compiles setup donut,
 *   portfolio stats, verification status, and clickable setup milestones.
 */
export const OwnerAreaPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const outletWorkspace = useOutletContext<OwnerWorkspaceState | undefined>();
  const localWorkspace = useOwnerWorkspaceState(!outletWorkspace);
  const workspace = outletWorkspace ?? localWorkspace;

  useRouteLoadingGate(workspace.loading);

  const canWriteListings = hasPermission('listing.write');

  if (workspace.loading) {
    return <OwnerOverviewSkeleton />;
  }

  const {
    error,
    org,
    verificationStatus,
    properties,
    activeCount,
    reviewCount,
    totalUnits,
    checklist,
    completedSteps,
    totalSteps,
    hasIncompleteListingOrSetup,
    completeListingHref,
  } = workspace;

  const showEmptyReservationsState = activeCount === 0;
  const verBadge = verificationBadgeVariant(verificationStatus);

  const renderSetupLink = (extraClass = '') => {
    if (!canWriteListings) return null;
    return (
      <Link
        to={completeListingHref}
        className={`inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3.5 py-1.5 text-caption font-medium text-earth shadow-sm transition-colors hover:border-border-subtle hover:bg-surface-hover ${extraClass}`.trim()}
      >
        <span>Setup</span>
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    );
  };

  return (
    <div className="w-full min-w-0 space-y-4">
      {error ? <InlineError id="owner-dashboard-error" message={error} /> : null}

      <div className="flex flex-col items-start gap-6 lg:flex-row lg:gap-0">
        <div className="w-full min-w-0 flex-1">
          {showEmptyReservationsState ? (
            <section
              aria-label="Bookings overview"
              className="flex flex-col items-center justify-center px-3 py-6 text-center sm:min-h-96 sm:px-4 sm:py-20"
            >
              <img
                src={ownerSleepingBeaverUrl}
                alt="Sleeping 3D beaver resting peacefully on a wooden log"
                className="fs-beaver-float h-32 w-32 object-contain sm:h-52 sm:w-52"
              />

              <h1 className="mt-3 font-ui text-body-1 font-medium tracking-tight text-earth sm:mt-4 sm:text-heading-4">
                No bookings on your calendar yet
              </h1>

              {renderSetupLink('mt-4 sm:mt-6')}
            </section>
          ) : (
            <section aria-label="Your active properties" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-ui text-heading-5 font-medium text-earth">
                  Your properties
                </h1>
                <div className="flex items-center gap-2">
                  {hasIncompleteListingOrSetup ? renderSetupLink() : null}
                  <Link
                    to="/owner/listings"
                    className="inline-flex items-center gap-1 text-caption font-semibold text-terracotta-dark hover:underline"
                  >
                    <span>Manage all</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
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
                            <Building2 className="h-7 w-7" weight="duotone" aria-hidden="true" />
                          </div>
                        )}
                        <div className="absolute left-2.5 top-2.5 sm:left-3 sm:top-3">
                          <StatusBadge variant={badge.variant} label={badge.label} />
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col p-3 sm:p-4">
                        <h2 className="truncate font-display text-caption font-bold text-earth sm:text-body-2">
                          {prop.name}
                        </h2>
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
                            <CalendarDays className="h-3 w-3 sm:h-3.5 sm:w-3.5" weight="duotone" aria-hidden="true" />
                            <span>Calendar</span>
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        <OwnerOverviewAside
          ariaLabel="Owner stats and setup progress"
          title={completedSteps < totalSteps ? 'Complete your setup' : 'Workspace overview'}
          subtitle={org?.displayName}
          stats={[
            { label: 'Properties', value: properties.length },
            { label: 'Rooms', value: totalUnits },
            { label: 'Live', value: activeCount },
          ]}
          statusCaption={reviewCount > 0 ? `${reviewCount} in review` : 'Account status'}
          statusBadge={verBadge}
          steps={checklist.map((step) => ({
            label: step.label,
            done: step.done,
            to: step.to,
          }))}
        />
      </div>
    </div>
  );
};
