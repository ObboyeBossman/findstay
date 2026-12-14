import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Building2,
  CalendarDays,
  Check,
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
import { InlineError, SkeletonCard, useToast } from '../../components/ui';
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
  const [searchParams, setSearchParams] = useSearchParams();

  const nameInputId = useId();
  const typeSelectId = useId();
  const areaSelectId = useId();
  const townInputId = useId();
  const createErrorId = useId();
  const loadErrorId = useId();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [properties, setProperties] = useState<PropertyListItemResponse[]>([]);
  const [reference, setReference] = useState<CatalogReferenceResponse | null>(null);
  const [orgDisplayName, setOrgDisplayName] = useState<string | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<string>('NOT_SUBMITTED');
  const [filterTab, setFilterTab] = useState<FilterTab>('ALL');
  const searchQuery = searchParams.get('q') ?? '';
  const setSearchQuery = (nextVal: string) => {
    const next = new URLSearchParams(searchParams);
    if (nextVal.trim()) next.set('q', nextVal);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };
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

  const listingLaunchSteps = useMemo(() => {
    const hasDraft = properties.length > 0;
    const hasLive = portfolioStats.activeCount > 0;
    return [
      {
        label: 'Verify Owner Account',
        description: 'Submit Ghana Card, ownership proof & GTA check.',
        icon: ShieldCheck,
        done: isVerifiedOwner,
        cta: isVerifiedOwner ? 'Verified' : 'Verify now',
        kind: 'link' as const,
        to: '/owner/verification',
      },
      {
        label: 'Create Property Draft',
        description: 'Add property name, area, rooms, GH₵ rates & photos.',
        icon: Building2,
        done: hasDraft,
        cta: 'Create draft',
        kind: 'create' as const,
        to: '/owner/listings',
      },
      {
        label: 'Submit & Go Live',
        description: 'Send for quick review so guests can book your stay.',
        icon: CheckCircle2,
        done: hasLive,
        cta: hasLive ? 'Live on FindStay' : 'Publish stay',
        kind: 'create' as const,
        to: '/owner/listings',
      },
    ];
  }, [isVerifiedOwner, properties.length, portfolioStats.activeCount]);

  const activeLaunchIdx = useMemo(() => {
    const nextIdx = listingLaunchSteps.findIndex((s) => !s.done);
    return nextIdx === -1 ? listingLaunchSteps.length - 1 : nextIdx;
  }, [listingLaunchSteps]);

  return (
    <div className="w-full min-w-0 space-y-4 sm:space-y-6">
      {/* Minimal Dark Editorial Listings Hero */}
      <header className="relative flex flex-col justify-between overflow-hidden rounded-2xl bg-earth px-4 py-3.5 text-on-brand shadow-sm sm:min-h-48 sm:rounded-3xl sm:px-8 sm:py-7 sm:shadow-md">
        {/* Delicate Single-Stroke Terracotta Loop Curve */}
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

        {/* Top Row: Subtle Org / Brand Mark on Top-Right */}
        <div className="relative z-raised flex min-w-0 items-center justify-end">
          <span className="truncate font-display text-nano font-semibold uppercase tracking-wider text-on-brand/75 sm:text-caption">
            {orgDisplayName ?? 'FindStay'}
          </span>
        </div>

        {/* Bottom Row: Left Stacked Editorial Typography + Right Action */}
        <div className="relative z-raised mt-2.5 flex flex-col gap-2.5 sm:mt-8 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-body-1 font-bold leading-snug tracking-tight text-on-brand sm:text-heading-2 sm:font-black sm:leading-none">
              <span className="block">Your stays,</span>
              <span className="block text-terracotta sm:mt-1">
                {!loading && !isVerifiedOwner
                  ? 'ready to launch'
                  : `${portfolioStats.total} ${portfolioStats.total === 1 ? 'listing' : 'listings'}`}
              </span>
            </h1>
            <p className="mt-1 text-nano font-medium uppercase tracking-wide text-on-brand/70 sm:mt-2">
              {!loading && !isVerifiedOwner
                ? 'Verify your account to publish stays'
                : 'Manage rooms, nightly GH₵ rates & photos'}
            </p>
          </div>

          <div className="flex shrink-0 items-center">
            {!loading && !isVerifiedOwner ? (
              <Link
                to="/owner/verification"
                className="inline-flex w-fit items-center gap-1.5 rounded-full bg-terracotta-dark px-3.5 py-1.5 text-nano font-semibold text-on-brand transition-colors hover:bg-terracotta sm:px-5 sm:py-2 sm:text-caption"
              >
                <span>Verify account</span>
                <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            ) : canWrite ? (
              <button
                type="button"
                aria-expanded={showCreateForm}
                onClick={() => setShowCreateForm((prev) => !prev)}
                className="inline-flex w-fit items-center gap-1.5 rounded-full bg-terracotta-dark px-3.5 py-1.5 text-nano font-semibold text-on-brand transition-colors hover:bg-terracotta sm:px-5 sm:py-2 sm:text-caption"
              >
                {showCreateForm ? (
                  <X className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Plus className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>{showCreateForm ? 'Close' : 'New listing'}</span>
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {/* Flat 3-Stat Row (shown once properties exist) */}
      {!loading && properties.length > 0 ? (
        <section
          aria-label="Listings summary"
          className="grid grid-cols-3 divide-x divide-border-subtle border-b border-border-subtle py-2.5 text-center sm:py-4"
        >
          <div className="min-w-0 px-1 sm:px-2">
            <p className="font-display text-body-2 font-bold text-earth sm:text-heading-5">
              {portfolioStats.total}
            </p>
            <p className="truncate text-nano font-semibold uppercase tracking-wide text-earth/60">
              Listed
            </p>
          </div>
          <div className="min-w-0 px-1 sm:px-2">
            <p className="font-display text-body-2 font-bold text-earth sm:text-heading-5">
              {portfolioStats.totalUnits}
            </p>
            <p className="truncate text-nano font-semibold uppercase tracking-wide text-earth/60">
              Units
            </p>
          </div>
          <div className="min-w-0 px-1 sm:px-2">
            <p className="font-display text-body-2 font-bold text-olive sm:text-heading-5">
              {portfolioStats.activeCount}
            </p>
            <p className="truncate text-nano font-semibold uppercase tracking-wide text-earth/60">
              Live
            </p>
          </div>
        </section>
      ) : null}

      {/* Compact Verified-Owner Gate Banner (shown when properties already exist but unverified) */}
      {!loading && !isVerifiedOwner && properties.length > 0 ? (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-2xl border border-status-warning-border bg-status-warning-bg p-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-status-warning-fg" aria-hidden="true" />
            <p className="text-caption text-earth/85">
              <strong className="font-bold text-status-warning-fg">Verification required</strong>{' '}
              ({verificationStatus}) before publishing listings.
            </p>
          </div>
          <Link
            to="/owner/verification"
            className="inline-flex shrink-0 items-center gap-1 text-micro font-bold text-terracotta-dark hover:underline"
          >
            <span>Go to Verification</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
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

      {/* Filter & Inline Search Bar (shown when owner has properties) */}
      {!loading && properties.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface-card p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div
            className="flex flex-wrap items-center gap-1.5"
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
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-micro font-bold transition-colors ${
                    active
                      ? 'border-earth bg-earth text-on-brand'
                      : 'border-border-subtle bg-canvas text-earth hover:bg-surface-hover'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-nano font-bold ${
                      active ? 'bg-on-brand/20 text-on-brand' : 'bg-surface-muted text-earth/75'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-earth/55"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search listings or area…"
              aria-label="Search listings"
              className="w-full rounded-full border border-border-subtle bg-canvas py-1.5 pl-8 pr-3 text-caption text-earth placeholder:text-earth/50 focus:border-earth focus:outline-none"
            />
          </div>
        </div>
      ) : null}

      {loadError ? <InlineError id={loadErrorId} message={loadError} /> : null}

      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : properties.length === 0 ? (
        /* Listing Launch Timeline (tailored alternating vertical timeline for publishing a stay) */
        <section
          aria-label="How to publish your first listing"
          className="mx-auto max-w-3xl py-2 sm:py-4"
        >
          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3 py-1 text-nano font-bold uppercase tracking-wider text-earth/70 shadow-sm">
              <span>{isVerifiedOwner ? '01' : '00'}</span>
              <span className="h-1 w-1 rounded-full bg-terracotta-dark" aria-hidden="true" />
              <span>Listing Launch</span>
            </span>
            <h2 className="mt-3 font-display text-heading-5 font-bold text-earth sm:text-heading-4">
              Publish your first stay
            </h2>
            <p className="mx-auto mt-1 max-w-md text-caption text-earth/65">
              Follow these steps to create your listing, set nightly GH₵ rates, and go live on
              FindStay.
            </p>
          </div>

          <div className="relative mt-7 space-y-3 sm:mt-9 sm:space-y-4">
            {/* Desktop Center Spine */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-10 left-1/2 hidden w-px -translate-x-1/2 bg-border-subtle sm:block"
            />
            {/* Mobile Left Spine */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-6 left-5 w-px bg-border-subtle sm:hidden"
            />

            {listingLaunchSteps.map((step, idx) => {
              const Icon = step.icon;
              const stepNum = String(idx + 1).padStart(2, '0');
              const isHighlighted = idx === activeLaunchIdx;
              const isEven = idx % 2 === 1;
              const canTriggerCreate = step.kind === 'create' && isVerifiedOwner && canWrite;

              const rowClasses = `group relative block w-full rounded-2xl px-2.5 py-2.5 text-left transition-all sm:rounded-3xl sm:px-6 sm:py-5 ${
                isHighlighted
                  ? 'border border-border-subtle/80 bg-ivory shadow-sm'
                  : 'border border-transparent hover:bg-surface-card/70'
              }`;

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
                    <Icon className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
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

              const innerContent = (
                <>
                  <div className="hidden items-center gap-8 sm:flex">
                    <div className="min-w-0 flex-1">{isEven ? textBlock : iconCluster}</div>
                    {centerDot}
                    <div className="min-w-0 flex-1">{isEven ? iconCluster : textBlock}</div>
                  </div>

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
                      <Icon className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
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
                </>
              );

              if (canTriggerCreate) {
                return (
                  <button
                    key={step.label}
                    type="button"
                    onClick={() => setShowCreateForm(true)}
                    className={rowClasses}
                  >
                    {innerContent}
                  </button>
                );
              }

              return (
                <Link
                  key={step.label}
                  to={step.kind === 'link' ? step.to : '/owner/verification'}
                  className={rowClasses}
                >
                  {innerContent}
                </Link>
              );
            })}
          </div>
        </section>
      ) : filteredProperties.length === 0 ? (
        <div className="mx-auto flex max-w-xs flex-col items-center py-8 text-center">
          <Building2 className="mb-2 h-5 w-5 text-terracotta-dark" aria-hidden="true" />
          <h2 className="font-display text-body-2 font-bold text-earth">No matching listings</h2>
          <p className="mt-0.5 text-micro text-earth/65">
            Try switching to All or clearing your search.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilterTab('ALL');
              setSearchQuery('');
            }}
            className="mt-3 inline-flex items-center gap-1 rounded-full border border-border-subtle px-3.5 py-1.5 text-micro font-semibold text-earth transition-colors hover:border-terracotta-dark hover:text-terracotta-dark"
          >
            Reset filters
          </button>
        </div>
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
                      <Building2 className="h-8 w-8" aria-hidden="true" />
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

                  {/* 3-Column Mini Stats Box (matching TTU Hostel Finder prop-stats) */}
                  <div className="my-3.5 grid grid-cols-3 gap-2 rounded-xl border border-border-subtle bg-canvas px-2.5 py-2 text-center">
                    <div>
                      <p className="text-caption font-bold text-earth">{property.unitCount}</p>
                      <p className="text-nano font-semibold text-earth/60">Total Units</p>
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
                      <p className="text-nano font-semibold text-earth/60">Readiness</p>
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
                      <span>Edit Property</span>
                    </Link>

                    {canViewCalendar ? (
                      <Link
                        to={`/owner/listings/${property.id}/calendar`}
                        aria-label={`Availability calendar for ${property.name}`}
                        className="inline-flex min-h-touch flex-1 items-center justify-center gap-1.5 rounded-xl bg-earth px-3 py-1.5 text-micro font-bold text-on-brand transition-colors hover:bg-terracotta-dark"
                      >
                        <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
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
  );
};
