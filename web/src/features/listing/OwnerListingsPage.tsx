import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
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
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState, InlineError, SkeletonCard, useToast } from '../../components/ui';
import { useAuth } from '../identity';
import { fetchOwnerOrganization, formatAccraDateTime } from '../organization';
import {
  createOwnerProperty,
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

function verificationBadgeMeta(
  status: string,
): { variant: 'success' | 'warning' | 'error' | 'info'; label: string } {
  switch (status) {
    case 'APPROVED':
      return { variant: 'success', label: 'Verified Owner' };
    case 'PENDING':
      return { variant: 'warning', label: 'Verification Pending' };
    case 'PARTIALLY_REJECTED':
    case 'REJECTED':
      return { variant: 'error', label: 'Verification Action Needed' };
    default:
      return { variant: 'info', label: 'Verification Required' };
  }
}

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

/**
 * Owner Listings List (`SCR-07B`, `S1-13-T5`):
 * - Displays verified-owner gate banner (`BR-02`) linking to `/owner/verification` when unverified.
 * - Shows portfolio KPIs, search, and status filter tabs (covering all 7 `PropertyStatus` values).
 * - Lists organisation properties with cover image, Takoradi area, icon+text status pill, readiness state,
 *   unit count, lowest GHS nightly price, and quick links to Edit, Calendar, and Pause/Resume.
 */
export const OwnerListingsPage: React.FC = () => {
  const { session, hasPermission } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const nameInputId = useId();
  const typeSelectId = useId();
  const areaSelectId = useId();
  const townInputId = useId();
  const searchInputId = useId();
  const createErrorId = useId();
  const loadErrorId = useId();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [properties, setProperties] = useState<PropertyListItemResponse[]>([]);
  const [reference, setReference] = useState<CatalogReferenceResponse | null>(null);
  const [orgDisplayName, setOrgDisplayName] = useState<string | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<string>('NOT_SUBMITTED');
  const [filterTab, setFilterTab] = useState<FilterTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyPropertyId, setBusyPropertyId] = useState<string | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTypeCode, setNewTypeCode] = useState('SUITE');
  const [newTown, setNewTown] = useState('Takoradi');
  const [newAreaId, setNewAreaId] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const canWrite = hasPermission('listing.write');
  const canViewCalendar = hasPermission('availability.read');
  const isVerifiedOwner = verificationStatus === 'APPROVED';

  const loadData = useCallback(async () => {
    const token = session?.access_token;
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const [propsList, refData, orgProfile] = await Promise.all([
        fetchOwnerProperties(token),
        fetchCatalogReference(),
        fetchOwnerOrganization(token).catch(() => null),
      ]);
      setProperties(propsList);
      setReference(refData);
      if (refData.accommodationTypes.length > 0) {
        setNewTypeCode((prev) =>
          refData.accommodationTypes.some((t) => t.code === prev)
            ? prev
            : refData.accommodationTypes[0].code,
        );
      }
      if (orgProfile?.verificationStatus) {
        setVerificationStatus(orgProfile.verificationStatus);
      }
      if (orgProfile?.displayName) {
        setOrgDisplayName(orgProfile.displayName);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load your properties.');
    } finally {
      setLoading(false);
    }
  }, [session?.access_token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = session?.access_token;
    if (!token) return;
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

  const handlePauseToggle = async (item: PropertyListItemResponse) => {
    const token = session?.access_token;
    if (!token) return;
    setBusyPropertyId(item.id);
    try {
      const updated =
        item.status === 'ACTIVE'
          ? await pauseOwnerProperty(token, item.id)
          : await resumeOwnerProperty(token, item.id);
      setProperties((prev) =>
        prev.map((p) => (p.id === item.id ? { ...p, status: updated.status } : p)),
      );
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

  const verBadge = verificationBadgeMeta(verificationStatus);

  return (
    <div className="space-y-6">
      {/* Header Banner (aligned with Owner Portal Dashboard) */}
      <header className="flex flex-col gap-4 rounded-3xl border border-border-subtle bg-ivory p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-caption font-semibold text-olive">
              {orgDisplayName ?? 'Owner Listings'}
            </span>
            {!loading ? (
              <StatusBadge variant={verBadge.variant} label={verBadge.label} />
            ) : null}
          </div>
          <h1 className="font-display text-heading-2 font-bold text-earth">My Listings</h1>
          <p className="max-w-2xl text-body-2 text-earth/75">
            Create and manage your Takoradi properties, rooms, nightly GH₵ prices, and WebP photo
            galleries.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2.5">
          {!loading && !isVerifiedOwner ? (
            <Link
              to="/owner/verification"
              className="inline-flex min-h-touch items-center justify-center gap-2 rounded-full bg-terracotta-dark px-5 py-2.5 text-caption font-semibold text-on-brand shadow-sm transition-colors hover:bg-earth"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Complete Verification</span>
            </Link>
          ) : null}

          {canWrite ? (
            <button
              type="button"
              disabled={!isVerifiedOwner}
              aria-expanded={showCreateForm}
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="inline-flex min-h-touch items-center justify-center gap-2 rounded-full bg-olive px-5 py-2.5 text-caption font-semibold text-on-brand shadow-sm transition-colors hover:bg-olive-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {showCreateForm ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{showCreateForm ? 'Close Draft Form' : 'Create Property'}</span>
            </button>
          ) : null}
        </div>
      </header>

      {/* Portfolio KPI Summary */}
      {!loading ? (
        <section
          aria-label="Listings summary"
          className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
        >
          <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 sm:p-5">
            <p className="text-caption font-medium text-earth/70">Total properties</p>
            <p className="mt-1.5 font-display text-heading-4 font-bold text-earth">
              {portfolioStats.total}
            </p>
          </div>
          <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 sm:p-5">
            <p className="text-caption font-medium text-earth/70">Live on FindStay</p>
            <p className="mt-1.5 font-display text-heading-4 font-bold text-olive">
              {portfolioStats.activeCount}
            </p>
          </div>
          <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 sm:p-5">
            <p className="text-caption font-medium text-earth/70">In review / fixes</p>
            <p className="mt-1.5 font-display text-heading-4 font-bold text-terracotta-dark">
              {portfolioStats.reviewCount}
            </p>
          </div>
          <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 sm:p-5">
            <p className="text-caption font-medium text-earth/70">Rooms &amp; units</p>
            <p className="mt-1.5 font-display text-heading-4 font-bold text-earth">
              {portfolioStats.totalUnits}
            </p>
          </div>
        </section>
      ) : null}

      {/* Verified-Owner Gate Banner (BR-02) */}
      {!loading && !isVerifiedOwner ? (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-2xl border border-status-warning-border bg-status-warning-bg p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-status-warning-fg"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-body-2 font-semibold text-status-warning-fg">
                Owner verification required before creating or publishing listings
              </p>
              <p className="mt-0.5 text-caption text-earth/80">
                Current verification status:{' '}
                <strong className="font-semibold">{verificationStatus}</strong>. Submit your Ghana
                Card, ownership proof, and GTA licence check to unlock property creation.
              </p>
            </div>
          </div>
          <Link
            to="/owner/verification"
            className="inline-flex min-h-touch shrink-0 items-center justify-center gap-2 rounded-full border border-status-warning-border bg-surface-card px-4 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
          >
            <ShieldCheck className="h-4 w-4 text-olive" aria-hidden="true" />
            <span>Go to Verification</span>
          </Link>
        </div>
      ) : null}

      {/* Create Property Draft Form */}
      {showCreateForm && isVerifiedOwner ? (
        <form
          onSubmit={(e) => void handleCreateProperty(e)}
          noValidate
          className="rounded-3xl border border-olive/40 bg-surface-card p-5 shadow-sm sm:p-6"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-olive" aria-hidden="true" />
              <h2 className="font-display text-heading-4 font-bold text-earth">
                Start a new property draft
              </h2>
            </div>
            <span className="rounded-full bg-ivory px-3 py-1 text-micro font-semibold text-earth/75">
              Step 1 of 2 · Details &amp; photos next
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={nameInputId} className="block text-label font-semibold text-earth">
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
                className="mt-1.5 min-h-touch w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 text-body-2 text-earth placeholder:text-earth/45 focus:border-olive focus:outline-none focus:ring-2 focus:ring-olive/15"
              />
            </div>

            <div>
              <label htmlFor={typeSelectId} className="block text-label font-semibold text-earth">
                Accommodation type *
              </label>
              <select
                id={typeSelectId}
                value={newTypeCode}
                onChange={(e) => setNewTypeCode(e.target.value)}
                className="mt-1.5 min-h-touch w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 text-body-2 text-earth focus:border-olive focus:outline-none focus:ring-2 focus:ring-olive/15"
              >
                {(reference?.accommodationTypes ?? []).map((type) => (
                  <option key={type.id} value={type.code}>
                    {type.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={townInputId} className="block text-label font-semibold text-earth">
                Town / City *
              </label>
              <input
                id={townInputId}
                type="text"
                required
                value={newTown}
                onChange={(e) => setNewTown(e.target.value)}
                className="mt-1.5 min-h-touch w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 text-body-2 text-earth focus:border-olive focus:outline-none focus:ring-2 focus:ring-olive/15"
              />
            </div>

            <div>
              <label htmlFor={areaSelectId} className="block text-label font-semibold text-earth">
                Takoradi pilot area
              </label>
              <select
                id={areaSelectId}
                value={newAreaId}
                onChange={(e) => setNewAreaId(e.target.value)}
                className="mt-1.5 min-h-touch w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 text-body-2 text-earth focus:border-olive focus:outline-none focus:ring-2 focus:ring-olive/15"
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

          <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="inline-flex min-h-touch items-center justify-center rounded-full border border-border-subtle bg-canvas px-4 py-2 text-caption font-semibold text-earth hover:bg-surface-hover"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              aria-busy={creating}
              className="inline-flex min-h-touch items-center justify-center rounded-full bg-olive px-5 py-2 text-caption font-semibold text-on-brand hover:bg-olive-hover disabled:opacity-50"
            >
              {creating ? 'Creating draft…' : 'Create & Open Editor'}
            </button>
          </div>
        </form>
      ) : null}

      {/* Search & Status Filter Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="Filter listings by status"
        >
          {visibleTabs.map((tab) => {
            const active = filterTab === tab.key;
            const count = countsByStatus[tab.key] ?? 0;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilterTab(tab.key)}
                className={`inline-flex min-h-touch items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-caption font-semibold transition-colors ${
                  active
                    ? 'border-olive bg-olive text-on-brand'
                    : 'border-border-subtle bg-surface-card text-earth hover:bg-surface-hover'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-micro font-bold ${
                    active ? 'bg-on-brand/20 text-on-brand' : 'bg-surface-muted text-earth/75'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <label htmlFor={searchInputId} className="sr-only">
            Search your listings
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-earth/55"
            aria-hidden="true"
          />
          <input
            id={searchInputId}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name or Takoradi area…"
            className="min-h-touch w-full rounded-full border border-border-subtle bg-surface-card py-2 pl-10 pr-9 text-caption text-earth placeholder:text-earth/50 focus:border-olive focus:outline-none focus:ring-2 focus:ring-olive/15"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear listing search"
              className="absolute right-1 top-1/2 inline-flex min-h-touch min-w-touch -translate-y-1/2 items-center justify-center rounded-full text-earth/60 hover:text-earth"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {loadError ? <InlineError id={loadErrorId} message={loadError} /> : null}

      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : filteredProperties.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={
            properties.length === 0
              ? 'No properties listed yet'
              : 'No properties match your current filter'
          }
          description={
            properties.length > 0
              ? 'Try switching to the All tab or clearing your search text.'
              : isVerifiedOwner
                ? 'Start your first property draft to add rooms, nightly GH₵ prices, amenities, and WebP photos.'
                : 'Once your owner verification is approved, you can create properties and submit them for listing review.'
          }
          actionLabel={
            properties.length > 0
              ? 'Reset filters'
              : isVerifiedOwner && canWrite
                ? 'Create Property'
                : undefined
          }
          onAction={
            properties.length > 0
              ? () => {
                  setFilterTab('ALL');
                  setSearchQuery('');
                }
              : isVerifiedOwner && canWrite
                ? () => setShowCreateForm(true)
                : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredProperties.map((property) => {
            const statusMeta = getPropertyStatusMeta(property.status);
            const isBusy = busyPropertyId === property.id;
            const showReadiness =
              property.status === 'DRAFT' || property.status === 'CORRECTIONS_REQUESTED';

            return (
              <article
                key={property.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="relative aspect-video bg-sand/30">
                  {property.coverPhotoUrl ? (
                    <img
                      src={property.coverPhotoUrl}
                      alt={property.name}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-earth/60">
                      <Building2 className="h-8 w-8" aria-hidden="true" />
                      <span className="text-caption font-medium">No cover photo yet</span>
                    </div>
                  )}

                  <span
                    className={`absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-micro font-bold shadow-sm ${statusMeta.badgeClass}`}
                  >
                    <StatusIcon status={property.status} />
                    <span>{statusMeta.label}</span>
                  </span>

                  {showReadiness ? (
                    <span
                      className={`absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-micro font-semibold ${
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
                          <span>Checklist incomplete</span>
                        </>
                      )}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-1 flex-col justify-between gap-4 p-4">
                  <div className="min-w-0 space-y-2">
                    <div>
                      <h2 className="truncate font-display text-heading-5 font-bold text-earth">
                        {property.name}
                      </h2>
                      <p className="mt-1 flex items-center gap-1 text-caption text-earth/75">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-olive" aria-hidden="true" />
                        <span className="truncate">
                          {property.areaName ? `${property.areaName}, ` : ''}
                          {property.town}
                          {property.accommodationTypeName
                            ? ` · ${property.accommodationTypeName}`
                            : ''}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-surface-muted/60 px-3 py-2">
                      <span className="text-caption font-medium text-earth/75">
                        {property.unitCount} unit{property.unitCount === 1 ? '' : 's'}
                      </span>
                      <span className="font-display text-body-2 font-bold text-olive">
                        {property.fromPricePesewas
                          ? `${formatGhsPesewas(property.fromPricePesewas)} / night`
                          : 'Price not set'}
                      </span>
                    </div>

                    <p className="text-micro text-earth/60">
                      Updated {formatAccraDateTime(property.updatedAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
                    <Link
                      to={`/owner/listings/${property.id}/edit`}
                      className="inline-flex min-h-touch flex-1 items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                    >
                      <PencilLine className="h-4 w-4 text-olive" aria-hidden="true" />
                      <span>Edit &amp; Manage</span>
                    </Link>

                    {canViewCalendar ? (
                      <Link
                        to={`/owner/listings/${property.id}/calendar`}
                        aria-label={`Availability calendar for ${property.name}`}
                        className="inline-flex min-h-touch items-center justify-center gap-1.5 rounded-xl bg-surface-muted px-3 py-2 text-caption font-semibold text-earth transition-colors hover:bg-sand/40"
                      >
                        <CalendarDays className="h-4 w-4 text-olive" aria-hidden="true" />
                        <span>Calendar</span>
                      </Link>
                    ) : null}

                    {canWrite && (property.status === 'ACTIVE' || property.status === 'PAUSED') ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-busy={isBusy}
                        onClick={() => void handlePauseToggle(property)}
                        className="inline-flex min-h-touch items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover disabled:opacity-50"
                      >
                        {property.status === 'ACTIVE' ? (
                          <>
                            <PauseCircle
                              className="h-4 w-4 text-terracotta-dark"
                              aria-hidden="true"
                            />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="h-4 w-4 text-olive" aria-hidden="true" />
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
  );
};
