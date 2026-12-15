import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import ownerBeaverHouseUrl from '../../assets/owner-beaver-house.png';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileEdit,
  MapPin,
  PauseCircle,
  PencilLine,
  PlayCircle,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from '../../components/icons';
import { OwnerOverviewAside } from '../../components/OwnerOverviewAside';
import { OwnerListingsSkeleton } from '../../components/PortalShimmers';
import { usePortalSubnav } from '../../components/portalSubnavStore';
import { useRouteLoadingGate } from '../../components/routeLoaderStore';
import type { StatusBadgeVariant } from '../../components/StatusBadge';
import { InlineError, useToast } from '../../components/ui';
import { invalidateCache, readCache, writeCache } from '../../lib/resourceCache';
import { useAuth } from '../identity';
import { fetchOwnerOrganization, formatAccraDateTime } from '../organization';
import {
  createOwnerProperty,
  deleteOwnerPropertyDraft,
  fetchCatalogReference,
  fetchOwnerProperties,
  pauseOwnerProperty,
  resumeOwnerProperty,
} from './api';
import { formatGhsPesewas, getPropertyStatusMeta } from './pricing';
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
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const cacheKey = `owner:listings:${session?.user.id ?? 'anon'}`;
  const initialCached = readCache<CachedOwnerListings>(cacheKey);

  const nameInputId = useId();
  const typeSelectId = useId();
  const areaSelectId = useId();
  const townInputId = useId();
  const createErrorId = useId();
  const loadErrorId = useId();

  const [loading, setLoading] = useState(!initialCached && Boolean(session?.access_token));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [properties, setProperties] = useState<PropertyListItemResponse[]>(
    () => initialCached?.properties ?? [],
  );
  const [reference, setReference] = useState<CatalogReferenceResponse | null>(
    () => initialCached?.reference ?? null,
  );
  const [orgDisplayName, setOrgDisplayName] = useState<string | null>(
    () => initialCached?.orgDisplayName ?? null,
  );
  const [verificationStatus, setVerificationStatus] = useState<string>(
    () => initialCached?.verificationStatus ?? 'NOT_SUBMITTED',
  );
  const [filterTab, setFilterTab] = useState<FilterTab>('ALL');
  const searchQuery = searchParams.get('q') ?? '';
  const setSearchQuery = (nextVal: string) => {
    const next = new URLSearchParams(searchParams);
    if (nextVal.trim()) next.set('q', nextVal);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };
  const [busyPropertyId, setBusyPropertyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(
    () => searchParams.get('create') === '1',
  );
  const [newName, setNewName] = useState('');
  const [newTypeCode, setNewTypeCode] = useState('SUITE');
  const [newTown, setNewTown] = useState('Takoradi');
  const [newAreaId, setNewAreaId] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const canWrite = hasPermission('listing.write');
  const canViewCalendar = hasPermission('availability.read');
  const isVerifiedOwner = verificationStatus === 'APPROVED';
  const ongoingDraft = useMemo(
    () => properties.find((p) => p.status === 'DRAFT') ?? null,
    [properties],
  );
  const effectiveShowCreateForm = showCreateForm && canWrite && !ongoingDraft;

  useEffect(() => {
    if (ongoingDraft && showCreateForm) {
      setShowCreateForm(false);
    } else if (!ongoingDraft && searchParams.get('create') === '1') {
      setShowCreateForm(true);
    }
  }, [ongoingDraft, searchParams, showCreateForm]);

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
          if (cached.reference.accommodationTypes.length > 0) {
            setNewTypeCode((prev) =>
              cached.reference.accommodationTypes.some((t) => t.code === prev)
                ? prev
                : cached.reference.accommodationTypes[0].code,
            );
          }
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
        if (refData.accommodationTypes.length > 0) {
          setNewTypeCode((prev) =>
            refData.accommodationTypes.some((t) => t.code === prev)
              ? prev
              : refData.accommodationTypes[0].code,
          );
        }
        setVerificationStatus(nextVerification);
        setOrgDisplayName(nextDisplayName);
        writeCache<CachedOwnerListings>(cacheKey, {
          properties: propsList,
          reference: refData,
          orgDisplayName: nextDisplayName,
          verificationStatus: nextVerification,
        });
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Unable to load your properties.');
      } finally {
        setLoading(false);
      }
    },
    [cacheKey, session?.access_token],
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = session?.access_token;
    if (!token) return;
    if (ongoingDraft) {
      setCreateError(
        `Complete or delete your ongoing draft ("${ongoingDraft.name}") before starting another listing.`,
      );
      return;
    }
    if (!newName.trim()) {
      setCreateError('Enter a property name to create your draft.');
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const created = await createOwnerProperty(token, {
        name: newName.trim(),
        accommodationTypeCode: newTypeCode,
        town: newTown.trim() || 'Takoradi',
        areaId: newAreaId || null,
      });
      invalidateCache('owner:listings:');
      invalidateCache('owner:workspace:');
      invalidateCache('owner:calendar:');
      showToast({
        variant: 'success',
        title: 'Property draft created',
        message: `${created.name} is ready for room pricing, amenities, and photos.`,
      });
      navigate(`/owner/listings/${created.id}/edit`);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create property.');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteDraft = async (item: PropertyListItemResponse) => {
    const token = session?.access_token;
    if (!token || !canWrite || item.status !== 'DRAFT') return;
    setDeletingId(item.id);
    try {
      await deleteOwnerPropertyDraft(token, item.id);
      setProperties((prev) => {
        const nextProps = prev.filter((p) => p.id !== item.id);
        const cached = readCache<CachedOwnerListings>(cacheKey);
        if (cached) {
          writeCache(cacheKey, { ...cached, properties: nextProps });
        }
        return nextProps;
      });
      invalidateCache('owner:workspace:');
      invalidateCache('owner:calendar:');
      setConfirmDeleteId(null);
      showToast({
        variant: 'success',
        title: 'Draft deleted',
        message: `${item.name} was removed. You can start a fresh listing whenever ready.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not delete draft',
        message: err instanceof Error ? err.message : 'Unable to remove this draft.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handlePauseToggle = async (item: PropertyListItemResponse) => {
    const token = session?.access_token;
    if (!token) return;
    setBusyPropertyId(item.id);
    try {
      const updated =
        item.status === 'ACTIVE'
          ? await pauseOwnerProperty(token, item.id)
          : await resumeOwnerProperty(token, item.id);
      setProperties((prev) => {
        const nextProps = prev.map((p) => (p.id === item.id ? { ...p, status: updated.status } : p));
        const cached = readCache<CachedOwnerListings>(cacheKey);
        if (cached) {
          writeCache(cacheKey, { ...cached, properties: nextProps });
        }
        return nextProps;
      });
      invalidateCache('owner:workspace:');
      showToast({
        variant: 'success',
        title: updated.status === 'PAUSED' ? 'Listing paused' : 'Listing resumed',
        message:
          updated.status === 'PAUSED'
            ? `${item.name} is temporarily hidden from guest search.`
            : `${item.name} is live in guest search again.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Status update failed',
        message: err instanceof Error ? err.message : 'Unable to update listing status.',
      });
    } finally {
      setBusyPropertyId(null);
    }
  };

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
    <div className="w-full min-w-0 space-y-5">
      {loadError ? <InlineError id={loadErrorId} message={loadError} /> : null}

      <div className="flex flex-col items-start gap-6 lg:flex-row lg:gap-0">
        {/* Main Listings Workspace */}
        <div className="w-full min-w-0 flex-1 space-y-5">
          {/* Calm Toolbar when properties exist or create form is open */}
          {!loading && (properties.length > 0 || effectiveShowCreateForm) ? (
            <div className="flex flex-wrap items-center justify-end gap-2.5">
              {properties.length > 0 ? (
                <div className="relative mr-auto w-52 sm:w-60">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-earth/55"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search properties…"
                    aria-label="Search properties"
                    className="w-full rounded-full border border-border-subtle bg-surface-card py-2 pl-8 pr-3 text-caption text-earth shadow-sm placeholder:text-earth/50 focus:border-earth focus:outline-none"
                  />
                </div>
              ) : null}
              {canWrite && ongoingDraft ? (
                <Link
                  to={`/owner/listings/${ongoingDraft.id}/edit`}
                  className="inline-flex min-h-touch items-center gap-1.5 rounded-full bg-earth px-4 py-2 text-caption font-semibold text-on-brand shadow-sm transition-colors hover:bg-terracotta-dark"
                >
                  <span>Continue setup</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : canWrite ? (
                <button
                  type="button"
                  aria-expanded={effectiveShowCreateForm}
                  onClick={() => setShowCreateForm((prev) => !prev)}
                  className="inline-flex min-h-touch items-center gap-1.5 rounded-full bg-status-info-border px-4 py-2 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-status-info-fg hover:text-on-brand"
                >
                  {effectiveShowCreateForm ? (
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{effectiveShowCreateForm ? 'Close form' : 'Add property'}</span>
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Ongoing Draft Guidance Banner (one draft at a time until finished or deleted) */}
          {!loading && ongoingDraft ? (
            <section
              aria-label="Ongoing property draft"
              className="flex flex-col gap-3 rounded-2xl border border-status-info-border bg-surface-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-status-info-border bg-status-info-bg px-2.5 py-0.5 text-nano font-bold text-status-info-fg">
                    <FileEdit className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Ongoing draft</span>
                  </span>
                  <h2 className="truncate font-display text-body-1 font-bold text-earth">
                    {ongoingDraft.name}
                  </h2>
                </div>
                <p className="text-caption text-earth/75">
                  Finish or delete this draft before starting another listing.{' '}
                  {!isVerifiedOwner
                    ? 'You can complete details, rooms, and photos now — owner verification is checked when you publish live.'
                    : ongoingDraft.readyToSubmit
                      ? 'All property checks are ready to submit for review.'
                      : 'Complete remaining details, rooms, or photos to submit for review.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/owner/listings/${ongoingDraft.id}/edit`}
                  className="inline-flex min-h-touch items-center gap-1.5 rounded-full bg-earth px-4 py-2 text-caption font-semibold text-on-brand shadow-sm transition-colors hover:bg-terracotta-dark"
                >
                  <span>Continue setup</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                {canWrite ? (
                  confirmDeleteId === ongoingDraft.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deletingId === ongoingDraft.id}
                        aria-busy={deletingId === ongoingDraft.id}
                        onClick={() => void handleDeleteDraft(ongoingDraft)}
                        className="inline-flex min-h-touch items-center gap-1 rounded-full border border-status-error-border bg-status-error-bg px-3.5 py-2 text-caption font-semibold text-status-error-fg transition-colors hover:bg-surface-hover disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{deletingId === ongoingDraft.id ? 'Deleting…' : 'Confirm delete'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === ongoingDraft.id}
                        onClick={() => setConfirmDeleteId(null)}
                        className="inline-flex min-h-touch items-center rounded-full border border-border-subtle bg-canvas px-3 py-2 text-caption font-medium text-earth hover:bg-surface-hover"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(ongoingDraft.id)}
                      className="inline-flex min-h-touch items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-3.5 py-2 text-caption font-semibold text-earth/80 transition-colors hover:border-status-error-border hover:bg-status-error-bg hover:text-status-error-fg"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete draft</span>
                    </button>
                  )
                ) : null}
              </div>
            </section>
          ) : null}

          {/* Create Property Draft Form */}
          {effectiveShowCreateForm ? (
            <form
              onSubmit={(e) => void handleCreateProperty(e)}
              noValidate
              className="rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-sm sm:p-8"
            >
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle/75 pb-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-olive" weight="duotone" aria-hidden="true" />
                  <h2 className="font-display text-body-1 font-bold text-earth">
                    Start a new property draft
                  </h2>
                </div>
                <span className="rounded-full bg-ivory px-3 py-1 text-micro font-semibold text-earth/75">
                  Step 1 of 2 · Details next
                </span>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor={nameInputId} className="mb-2 block text-caption font-semibold text-earth">
                    Property name *
                  </label>
                  <input
                    id={nameInputId}
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    aria-invalid={createError ? 'true' : undefined}
                    aria-describedby={createError ? createErrorId : undefined}
                    placeholder="e.g. Atlantic Breeze Residence"
                    className="min-h-touch w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2.5 text-body-2 text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25"
                  />
                </div>

                <div>
                  <label htmlFor={typeSelectId} className="mb-2 block text-caption font-semibold text-earth">
                    Accommodation type *
                  </label>
                  <select
                    id={typeSelectId}
                    value={newTypeCode}
                    onChange={(e) => setNewTypeCode(e.target.value)}
                    className="min-h-touch w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2.5 text-body-2 text-earth focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25"
                  >
                    {(reference?.accommodationTypes ?? []).map((type) => (
                      <option key={type.id} value={type.code}>
                        {type.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor={townInputId} className="mb-2 block text-caption font-semibold text-earth">
                    Town / City *
                  </label>
                  <input
                    id={townInputId}
                    type="text"
                    required
                    value={newTown}
                    onChange={(e) => setNewTown(e.target.value)}
                    className="min-h-touch w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2.5 text-body-2 text-earth focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25"
                  />
                </div>

                <div>
                  <label htmlFor={areaSelectId} className="mb-2 block text-caption font-semibold text-earth">
                    Takoradi pilot area
                  </label>
                  <select
                    id={areaSelectId}
                    value={newAreaId}
                    onChange={(e) => setNewAreaId(e.target.value)}
                    className="min-h-touch w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2.5 text-body-2 text-earth focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25"
                  >
                    <option value="">Choose later in editor</option>
                    {(reference?.areas ?? []).map((area) => (
                      <option key={area.id} value={area.id}>
                        {area.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {createError ? (
                <div className="mt-4">
                  <InlineError id={createErrorId} message={createError} />
                </div>
              ) : null}

              <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-border-subtle/75 pt-5">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="inline-flex min-h-touch items-center justify-center rounded-full border border-border-subtle bg-canvas px-5 py-2 text-body-2 font-medium text-earth hover:bg-surface-hover"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  aria-busy={creating}
                  className="inline-flex min-h-touch items-center justify-center rounded-full bg-status-info-border px-6 py-2 text-body-2 font-semibold text-earth shadow-sm transition-colors hover:bg-status-info-fg hover:text-on-brand disabled:opacity-50"
                >
                  {creating ? 'Creating draft…' : 'Create & Open Editor'}
                </button>
              </div>
            </form>
          ) : null}

          {loading ? (
            <OwnerListingsSkeleton />
          ) : properties.length === 0 && !effectiveShowCreateForm ? (
            /* Serene Centered Empty State matching Overview */
            <section
              aria-label="Properties empty state"
              className="flex min-h-96 flex-col items-center justify-center px-4 py-12 text-center sm:py-20"
            >
              <img
                src={ownerBeaverHouseUrl}
                alt="3D beaver sitting beside a cozy cottage"
                className="fs-beaver-float h-44 w-44 object-contain sm:h-52 sm:w-52"
              />

              <h1 className="mt-4 font-ui text-heading-5 font-medium tracking-tight text-earth sm:text-heading-4">
                No properties added yet
              </h1>

              {canWrite ? (
                <button
                  type="button"
                  onClick={() => setShowCreateForm(true)}
                  className="mt-6 inline-flex min-h-touch items-center gap-2 rounded-full border border-earth/20 bg-surface-card px-5 py-2.5 text-body-2 font-medium text-earth shadow-sm transition-colors hover:border-earth/45 hover:bg-surface-hover"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add a property</span>
                </button>
              ) : null}
            </section>
          ) : filteredProperties.length === 0 && properties.length > 0 ? (
            <div className="flex min-h-72 flex-col items-center justify-center rounded-3xl border border-border-subtle bg-surface-card p-8 text-center shadow-sm">
              <Building2 className="mb-2 h-6 w-6 text-terracotta-dark" weight="duotone" aria-hidden="true" />
              <h2 className="font-ui text-body-1 font-medium text-earth">No matching properties</h2>
              <button
                type="button"
                onClick={() => {
                  setFilterTab('ALL');
                  setSearchQuery('');
                }}
                className="mt-4 inline-flex items-center gap-1 rounded-full border border-border-subtle bg-canvas px-4 py-1.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {filteredProperties.map((property) => {
                const statusMeta = getPropertyStatusMeta(property.status);
                const isBusy = busyPropertyId === property.id;
                const showReadiness =
                  property.status === 'DRAFT' || property.status === 'CORRECTIONS_REQUESTED';

                return (
                  <article
                    key={property.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-sm transition-all hover:shadow-md"
                  >
                    <div className="relative aspect-video bg-ivory">
                      {property.coverPhotoUrl ? (
                        <img
                          src={property.coverPhotoUrl}
                          alt={property.name}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-terracotta-dark/60">
                          <Building2 className="h-8 w-8" weight="duotone" aria-hidden="true" />
                          <span className="text-micro font-medium text-earth/60">No cover photo</span>
                        </div>
                      )}

                      <span
                        className={`absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-nano font-bold shadow-sm ${statusMeta.badgeClass}`}
                      >
                        <StatusIcon status={property.status} />
                        <span>{statusMeta.label}</span>
                      </span>

                      {property.accommodationTypeName ? (
                        <span className="absolute right-3 top-3 rounded-lg bg-earth/80 px-2.5 py-1 text-nano font-bold uppercase tracking-wider text-on-brand backdrop-blur">
                          {property.accommodationTypeName}
                        </span>
                      ) : null}

                      {showReadiness ? (
                        <span
                          className={`absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-nano font-semibold ${
                            property.readyToSubmit
                              ? 'border-status-success-border bg-status-success-bg text-status-success-fg'
                              : 'border-border-subtle bg-surface-card/95 text-earth/80'
                          }`}
                        >
                          {property.readyToSubmit ? (
                            <>
                              <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>Ready to submit</span>
                            </>
                          ) : (
                            <>
                              <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>Incomplete</span>
                            </>
                          )}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <h2 className="truncate font-display text-body-1 font-bold text-earth">
                        {property.name}
                      </h2>
                      <p className="mt-0.5 flex items-center gap-1 text-micro text-earth/65">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {property.areaName ? `${property.areaName} · ` : ''}
                          {property.town}
                        </span>
                      </p>

                      <div className="my-3.5 grid grid-cols-3 gap-2 rounded-xl border border-border-subtle bg-canvas px-2.5 py-2 text-center">
                        <div>
                          <p className="text-caption font-bold text-earth">{property.unitCount}</p>
                          <p className="text-nano font-semibold text-earth/60">Rooms</p>
                        </div>
                        <div>
                          <p className="truncate text-caption font-bold text-olive">
                            {property.fromPricePesewas
                              ? formatGhsPesewas(property.fromPricePesewas)
                              : '—'}
                          </p>
                          <p className="text-nano font-semibold text-earth/60">Per Night</p>
                        </div>
                        <div>
                          <p className="truncate text-caption font-bold text-terracotta-dark">
                            {property.status === 'ACTIVE'
                              ? 'Live'
                              : property.readyToSubmit
                                ? 'Ready'
                                : 'Setup'}
                          </p>
                          <p className="text-nano font-semibold text-earth/60">Status</p>
                        </div>
                      </div>

                      <p className="mb-3 text-nano text-earth/55">
                        Updated {formatAccraDateTime(property.updatedAt)}
                      </p>

                      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
                        <Link
                          to={`/owner/listings/${property.id}/edit`}
                          className="inline-flex min-h-touch flex-1 items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-surface-card px-3 py-1.5 text-micro font-bold text-earth transition-colors hover:bg-surface-hover"
                        >
                          <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{property.status === 'DRAFT' ? 'Continue draft' : 'Edit Property'}</span>
                        </Link>

                        {canWrite && property.status === 'DRAFT' ? (
                          confirmDeleteId === property.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingId === property.id}
                                aria-busy={deletingId === property.id}
                                onClick={() => void handleDeleteDraft(property)}
                                className="inline-flex min-h-touch items-center justify-center gap-1 rounded-xl border border-status-error-border bg-status-error-bg px-2.5 py-1.5 text-micro font-bold text-status-error-fg transition-colors hover:bg-surface-hover disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{deletingId === property.id ? 'Deleting…' : 'Confirm'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === property.id}
                                onClick={() => setConfirmDeleteId(null)}
                                className="inline-flex min-h-touch items-center justify-center rounded-xl border border-border-subtle bg-canvas px-2 py-1.5 text-micro font-semibold text-earth hover:bg-surface-hover"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Delete draft ${property.name}`}
                              onClick={() => setConfirmDeleteId(property.id)}
                              className="inline-flex min-h-touch items-center justify-center gap-1 rounded-xl border border-border-subtle bg-canvas px-2.5 py-1.5 text-micro font-bold text-earth/75 transition-colors hover:border-status-error-border hover:bg-status-error-bg hover:text-status-error-fg"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          )
                        ) : null}

                        {canViewCalendar ? (
                          <Link
                            to={`/owner/listings/${property.id}/calendar`}
                            aria-label={`Calendar for ${property.name}`}
                            className="inline-flex min-h-touch flex-1 items-center justify-center gap-1.5 rounded-xl bg-earth px-3 py-1.5 text-micro font-bold text-on-brand transition-colors hover:bg-terracotta-dark"
                          >
                            <CalendarDays className="h-3.5 w-3.5" weight="duotone" aria-hidden="true" />
                            <span>Calendar</span>
                          </Link>
                        ) : null}

                        {canWrite && (property.status === 'ACTIVE' || property.status === 'PAUSED') ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-busy={isBusy}
                            onClick={() => void handlePauseToggle(property)}
                            className="inline-flex min-h-touch items-center justify-center gap-1 rounded-xl border border-border-subtle bg-canvas px-2.5 py-1.5 text-micro font-bold text-earth transition-colors hover:bg-surface-hover disabled:opacity-50"
                          >
                            {property.status === 'ACTIVE' ? (
                              <>
                                <PauseCircle
                                  className="h-3.5 w-3.5 text-terracotta-dark"
                                  aria-hidden="true"
                                />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <PlayCircle className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
                                <span>Resume</span>
                              </>
                            )}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </article>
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
            {
              label: 'Owner Verification',
              done: isVerifiedOwner,
              to: '/owner/org?tab=verification',
            },
            {
              label: ongoingDraft ? 'Continue Property Draft' : 'Add a Property',
              done: properties.some((p) => p.status !== 'DRAFT' || p.readyToSubmit),
              onClick:
                !ongoingDraft && canWrite ? () => setShowCreateForm(true) : undefined,
              to: ongoingDraft ? `/owner/listings/${ongoingDraft.id}/edit` : '/owner/listings',
            },
            {
              label: 'Publish Live',
              done: portfolioStats.activeCount > 0,
              to: ongoingDraft
                ? `/owner/listings/${ongoingDraft.id}/edit`
                : properties.length > 0
                  ? `/owner/listings/${properties[0].id}/edit`
                  : '/owner/listings',
            },
          ]}
        />
      </div>
    </div>
  );
};
