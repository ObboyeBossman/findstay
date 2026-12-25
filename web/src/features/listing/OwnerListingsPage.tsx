import { getSafeErrorMessage } from '../../lib/errorMessages';
import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import ownerBeaverHouseUrl from '../../assets/owner-beaver-house.png';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  BedDouble,
  Building2,
  CheckCircle2,
  Clock,
  FileEdit,
  MapPin,
  PauseCircle,
  Plus,
  XCircle,
} from '../../components/icons';
import { OwnerOverviewAside } from '../../components/OwnerOverviewAside';
import { OwnerListingsSkeleton } from '../../components/PortalShimmers';
import { usePortalSubnav } from '../../components/portalSubnavStore';
import { useRouteLoadingGate } from '../../components/routeLoaderStore';
import type { StatusBadgeVariant } from '../../components/StatusBadge';
import { formatCompactGhs } from '../../components/StayCard';
import { InlineError } from '../../components/ui';
import { REQUIRE_OWNER_VERIFICATION } from '../../lib/featureFlags';
import { readCache, writeCache } from '../../lib/resourceCache';
import { useAuth } from '../identity';
import { resolveMediaUrl } from '../media';
import { fetchOwnerOrganization } from '../organization';
import {
  fetchCatalogReference,
  fetchOwnerProperties,
} from './api';
import { shortAccommodationTypeLabel } from './filters';
import { getPropertyStatusMeta } from './pricing';
import {
  hasLocalDraftContent,
  useLocalPropertyDraft,
} from './propertySetupDraft';
import type {
  CatalogReferenceResponse,
  PropertyListItemResponse,
  PropertyStatus,
} from './types';

type FilterTab = 'ALL' | PropertyStatus;

const CORE_FILTER_TABS: Array<{ key: FilterTab; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'DRAFT', label: 'Drafts' },
  { key: 'PENDING_REVIEW', label: 'Pending Review' },
  { key: 'CORRECTIONS_REQUESTED', label: 'Needs Fixes' },
  { key: 'PAUSED', label: 'Paused' },
];

const EXTRA_FILTER_TABS: Array<{ key: PropertyStatus; label: string }> = [
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'SUSPENDED', label: 'Suspended' },
];

function StatusIcon({ status }: { status: PropertyStatus }) {
  switch (status) {
    case 'ACTIVE':
      return <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'PENDING_REVIEW':
      return <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'CORRECTIONS_REQUESTED':
      return <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'PAUSED':
      return <PauseCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'REJECTED':
      return <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'SUSPENDED':
      return <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    default:
      return <FileEdit className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
}

function verificationBadgeVariant(
  status?: string,
): { variant: StatusBadgeVariant; label: string } {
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
 * Owner Listings (`/owner/listings`):
 * - Clean Overview-aligned layout: serene empty state with the 3D beaver house mascot
 *   when no stays are listed yet, paired with the compact right-hand `OwnerOverviewAside`.
 * - Full property search, status filter pills, draft creator, edit/calendar shortcuts,
 *   and pause/resume actions once properties exist.
 */
interface CachedOwnerListings {
  properties: PropertyListItemResponse[];
  reference: CatalogReferenceResponse;
  orgDisplayName: string | null;
  verificationStatus: string;
}

export const OwnerListingsPage: React.FC = () => {
  const { session, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const cacheKey = `owner:listings:${session?.user.id ?? 'anon'}`;
  const initialCached = readCache<CachedOwnerListings>(cacheKey);

  const loadErrorId = useId();

  const [loading, setLoading] = useState(!initialCached && Boolean(session?.access_token));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [properties, setProperties] = useState<PropertyListItemResponse[]>(
    () => initialCached?.properties ?? [],
  );
  const [, setReference] = useState<CatalogReferenceResponse | null>(
    () => initialCached?.reference ?? null,
  );
  const [orgDisplayName, setOrgDisplayName] = useState<string | null>(
    () => initialCached?.orgDisplayName ?? null,
  );
  const [verificationStatus, setVerificationStatus] = useState<string>(
    () => initialCached?.verificationStatus ?? 'NOT_SUBMITTED',
  );
  const [filterTab, setFilterTab] = useState<FilterTab>('ALL');
  const [brokenCoverIds, setBrokenCoverIds] = useState<Record<string, boolean>>({});
  const searchQuery = searchParams.get('q') ?? '';
  const setSearchQuery = (nextVal: string) => {
    const next = new URLSearchParams(searchParams);
    if (nextVal.trim()) next.set('q', nextVal);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };

  const canWrite = hasPermission('listing.write');
  const isVerifiedOwner = verificationStatus === 'APPROVED';
  const localDraft = useLocalPropertyDraft(session?.user.id);
  const ongoingDraft = useMemo(
    () => properties.find((p) => p.status === 'DRAFT') ?? null,
    [properties],
  );
  const hasLocalOngoing = hasLocalDraftContent(localDraft);
  const hasOngoingSetup = Boolean(ongoingDraft) || hasLocalOngoing;

  useEffect(() => {
    if (searchParams.get('create') === '1' && canWrite) {
      navigate('/owner/listings/setup', { replace: true });
    }
  }, [canWrite, navigate, searchParams]);

  useRouteLoadingGate(loading);

  const loadData = useCallback(
    async (force = false) => {
      const token = session?.access_token;
      if (!token) {
        setLoading(false);
        return;
      }
      if (!force) {
        const cached = readCache<CachedOwnerListings>(cacheKey);
        if (cached) {
          setProperties(cached.properties);
          setReference(cached.reference);
          setOrgDisplayName(cached.orgDisplayName);
          setVerificationStatus(cached.verificationStatus);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      setLoadError(null);
      try {
        const [propsList, refData, orgProfile] = await Promise.all([
          fetchOwnerProperties(token),
          fetchCatalogReference(),
          fetchOwnerOrganization(token).catch(() => null),
        ]);
        const nextVerification = orgProfile?.verificationStatus ?? 'NOT_SUBMITTED';
        const nextDisplayName = orgProfile?.displayName ?? null;
        setProperties(propsList);
        setReference(refData);
        setVerificationStatus(nextVerification);
        setOrgDisplayName(nextDisplayName);
        writeCache<CachedOwnerListings>(cacheKey, {
          properties: propsList,
          reference: refData,
          orgDisplayName: nextDisplayName,
          verificationStatus: nextVerification,
        });
      } catch (err) {
        setLoadError(getSafeErrorMessage(err, 'Unable to load your properties.'));
      } finally {
        setLoading(false);
      }
    },
    [cacheKey, session?.access_token],
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const countsByStatus = useMemo(() => {
    const counts: Record<string, number> = { ALL: properties.length };
    for (const prop of properties) {
      counts[prop.status] = (counts[prop.status] ?? 0) + 1;
    }
    return counts;
  }, [properties]);

  const visibleTabs = useMemo(() => {
    const extras = EXTRA_FILTER_TABS.filter((tab) => (countsByStatus[tab.key] ?? 0) > 0);
    return [...CORE_FILTER_TABS, ...extras];
  }, [countsByStatus]);

  const portfolioStats = useMemo(() => {
    const activeCount = countsByStatus.ACTIVE ?? 0;
    const reviewCount =
      (countsByStatus.PENDING_REVIEW ?? 0) + (countsByStatus.CORRECTIONS_REQUESTED ?? 0);
    const totalUnits = properties.reduce((sum, p) => sum + p.unitCount, 0);
    return {
      total: properties.length,
      activeCount,
      reviewCount,
      totalUnits,
    };
  }, [countsByStatus, properties]);

  const filteredProperties = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();
    return properties.filter((p) => {
      if (filterTab !== 'ALL' && p.status !== filterTab) {
        return false;
      }
      if (!normalizedSearch) {
        return true;
      }
      const haystack = [p.name, p.areaName, p.town, p.accommodationTypeName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }, [properties, filterTab, searchQuery]);

  const verBadge = verificationBadgeVariant(verificationStatus);

  usePortalSubnav(
    !loading && properties.length > 0
      ? {
          ariaLabel: 'Listing status filter',
          items: visibleTabs.map((tab) => ({
            id: tab.key,
            label: tab.label,
            badge: countsByStatus[tab.key] ?? 0,
          })),
          activeId: filterTab,
          onSelect: (id) => setFilterTab(id as FilterTab),
        }
      : null,
  );

  return (
    <div className="w-full min-w-0 space-y-4">
      {loadError ? <InlineError id={loadErrorId} message={loadError} /> : null}

      <div className="flex flex-col items-start gap-5 lg:flex-row lg:gap-0">
        {/* Main Listings Workspace */}
        <div className="w-full min-w-0 flex-1 space-y-4">
          {loading ? (
            <OwnerListingsSkeleton />
          ) : properties.length === 0 ? (
            /* Serene Centered Empty State matching Overview */
            <section
              aria-label="Properties empty state"
              className="flex flex-col items-center justify-center px-3 py-6 text-center sm:min-h-80 sm:px-4 sm:py-14"
            >
              <img
                src={ownerBeaverHouseUrl}
                alt="3D beaver sitting beside a cozy cottage"
                className="fs-beaver-float h-32 w-32 object-contain sm:h-44 sm:w-44"
              />

              <h1 className="mt-3 font-ui text-body-1 font-medium tracking-tight text-earth sm:mt-4 sm:text-heading-5">
                {hasOngoingSetup
                  ? localDraft?.name.trim()
                    ? `Resume ${localDraft.name.trim()}`
                    : 'Setup in progress'
                  : 'No properties added yet'}
              </h1>

              {canWrite ? (
                hasOngoingSetup ? (
                  <Link
                    to="/owner/listings/setup"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-earth px-3.5 py-1.5 text-caption font-medium text-on-brand shadow-sm transition-colors hover:bg-terracotta-dark"
                  >
                    <span>Resume</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <Link
                    to="/owner/listings/setup"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3.5 py-1.5 text-caption font-medium text-earth shadow-sm transition-colors hover:border-border-subtle hover:bg-surface-hover"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add stay</span>
                  </Link>
                )
              ) : null}
            </section>
          ) : filteredProperties.length === 0 && properties.length > 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-border-subtle bg-surface-card p-6 text-center shadow-sm">
              <Building2 className="mb-2 h-5 w-5 text-terracotta-dark" weight="duotone" aria-hidden="true" />
              <h2 className="font-ui text-body-2 font-medium text-earth">No matching properties</h2>
              <button
                type="button"
                onClick={() => {
                  setFilterTab('ALL');
                  setSearchQuery('');
                }}
                className="mt-3 inline-flex items-center gap-1 rounded-full border border-border-subtle bg-canvas px-3.5 py-1 text-micro font-semibold text-earth transition-colors hover:bg-surface-hover"
              >
                Reset
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
              {filteredProperties.map((property) => {
                const statusMeta = getPropertyStatusMeta(property.status);
                const showReadiness =
                  property.status === 'DRAFT' || property.status === 'CORRECTIONS_REQUESTED';
                const coverUrl = resolveMediaUrl(property.coverPhotoUrl);
                const hasValidCover = Boolean(coverUrl) && !brokenCoverIds[property.id];

                return (
                  <Link
                    key={property.id}
                    to={`/owner/listings/${property.id}`}
                    className="group block focus-visible:outline-none"
                  >
                    <article className="rounded-3xl border border-border-subtle bg-surface-card p-2 shadow-sm transition-all hover:border-border-subtle hover:shadow-md">
                      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-surface-muted">
                        {hasValidCover ? (
                          <img
                            src={coverUrl as string}
                            alt={property.name}
                            loading="lazy"
                            onError={() =>
                              setBrokenCoverIds((prev) =>
                                prev[property.id] ? prev : { ...prev, [property.id]: true },
                              )
                            }
                            className="h-full w-full object-cover transition-transform duration-base group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center bg-ivory text-earth/60">
                            <Building2 className="h-6 w-6" aria-hidden="true" />
                            <span className="mt-1 text-micro font-medium">{property.town}</span>
                          </div>
                        )}

                        <span
                          className={`absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-micro font-semibold shadow-sm backdrop-blur ${statusMeta.badgeClass}`}
                        >
                          <StatusIcon status={property.status} />
                          <span>{statusMeta.label}</span>
                        </span>

                        {showReadiness ? (
                          <span
                            className={`absolute right-2 top-2 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-micro font-semibold shadow-sm backdrop-blur ${
                              property.readyToSubmit
                                ? 'border-status-success-border bg-status-success-bg/95 text-status-success-fg'
                                : 'border-border-subtle bg-surface-card/95 text-earth/75'
                            }`}
                          >
                            {property.readyToSubmit ? 'Ready' : 'Setup'}
                          </span>
                        ) : null}
                      </div>

                      <div className="px-1 pb-0.5 pt-2">
                        <div className="flex items-baseline justify-between gap-1.5">
                          <h2 className="truncate font-display text-caption font-semibold text-earth group-hover:underline">
                            {property.name}
                          </h2>
                          <p className="shrink-0 font-display text-caption font-bold text-earth">
                            {property.fromPricePesewas ? (
                              <>
                                {formatCompactGhs(property.fromPricePesewas)}
                                <span className="text-micro font-medium text-earth/75">/nt</span>
                              </>
                            ) : (
                              <span className="text-micro font-medium text-earth/65">Unpriced</span>
                            )}
                          </p>
                        </div>

                        <p className="mt-0.5 truncate text-micro text-earth/80">
                          {property.areaName
                            ? `${property.areaName}, ${property.town}`
                            : property.town}
                        </p>

                        <div className="mt-1.5 flex items-center justify-between gap-1 border-t border-border-subtle/70 pt-1.5 text-micro font-medium text-earth/90">
                          <span className="inline-flex min-w-0 items-center gap-1 truncate">
                            <BedDouble className="h-3 w-3 shrink-0 text-earth/75" aria-hidden="true" />
                            <span className="truncate">
                              {shortAccommodationTypeLabel(
                                property.accommodationTypeCode,
                                property.accommodationTypeName ?? 'Stay',
                              )}
                            </span>
                          </span>
                          <span className="inline-flex min-w-0 items-center gap-1 truncate">
                            <Building2 className="h-3 w-3 shrink-0 text-earth/75" aria-hidden="true" />
                            <span className="truncate">
                              {property.unitCount} {property.unitCount === 1 ? 'room' : 'rooms'}
                            </span>
                          </span>
                          <span className="inline-flex min-w-0 items-center gap-1 truncate">
                            <MapPin className="h-3 w-3 shrink-0 text-earth/75" aria-hidden="true" />
                            <span className="truncate">{property.areaName || property.town}</span>
                          </span>
                        </div>
                      </div>
                    </article>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Overview Stats & Launch Progress Card */}
        <OwnerOverviewAside
          ariaLabel="Properties stats and setup progress"
          title="Properties overview"
          subtitle={orgDisplayName}
          stats={[
            { label: 'Properties', value: portfolioStats.total },
            { label: 'Rooms', value: portfolioStats.totalUnits },
            { label: 'Live', value: portfolioStats.activeCount },
          ]}
          statusCaption={
            portfolioStats.reviewCount > 0
              ? `${portfolioStats.reviewCount} in review`
              : 'Account status'
          }
          statusBadge={verBadge}
          steps={[
            ...(REQUIRE_OWNER_VERIFICATION
              ? [
                  {
                    label: 'Verify Account',
                    done: isVerifiedOwner,
                    to: '/owner/org?tab=verification',
                  },
                ]
              : []),
            {
              label: hasOngoingSetup ? 'Finish Setup' : 'Add Stay',
              done: properties.some((p) => p.status !== 'DRAFT' || p.readyToSubmit),
              to: '/owner/listings/setup',
            },
            {
              label: 'Publish Live',
              done: portfolioStats.activeCount > 0,
              to: hasOngoingSetup
                ? '/owner/listings/setup'
                : properties.length > 0
                  ? `/owner/listings/${properties[0].id}/edit`
                  : '/owner/listings/setup',
            },
          ]}
        />
      </div>
    </div>
  );
};
