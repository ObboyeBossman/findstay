import { getSafeErrorMessage } from '../../lib/errorMessages';
import React, { useCallback, useEffect, useId, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSearch,
  Filter,
  RefreshCw,
  ShieldCheck,
  User,
} from '../../components/icons';
import { AdminListSkeleton } from '../../components/PortalShimmers';
import { useRouteLoadingGate } from '../../components/routeLoaderStore';
import { EmptyState, InlineError } from '../../components/ui';
import { readCache, writeCache } from '../../lib/resourceCache';
import { useAuth } from '../identity';
import { fetchAdminAuditLogs } from './api';
import {
  AUDIT_ENTITY_TYPES,
  COMMON_AUDIT_ACTIONS,
  extractAuditReason,
  formatAuditGhanaTime,
  getAuditActionMeta,
} from './format';
import type { AuditFilterParams, AuditLogPageResponse } from './types';

const PAGE_SIZE = 20;

function formatEntityLabel(entityType: string): string {
  switch (entityType) {
    case 'VERIFICATION_CASE':
      return 'Owner Verification';
    case 'CONSENT_RECORD':
      return 'Privacy Consent';
    case 'PROPERTY_LISTING':
    case 'LISTING':
      return 'Property Listing';
    case 'USER_ACCOUNT':
    case 'USER':
      return 'User Account';
    case 'PLATFORM_SETTING':
    case 'SETTING':
      return 'Platform Setting';
    case 'ORGANIZATION':
      return 'Business Profile';
    default:
      return entityType
        .toLowerCase()
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

/**
 * Admin Permanent Activity Log Viewer (`SCR-21C`, `S1-08-T5`).
 * Read-only paginated table/cards displaying immutable `audit.audit_log` entries in Ghana time.
 */
export const AdminAuditLogPage: React.FC = () => {
  const { session } = useAuth();

  const actionId = useId();
  const entityTypeId = useId();
  const fromDateId = useId();
  const toDateId = useId();
  const errorId = useId();

  const [actionFilter, setActionFilter] = useState('');
  const [entityTypeFilter, setEntityTypeFilter] = useState('');
  const [actorIdFilter, setActorIdFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [offset, setOffset] = useState(0);

  const [appliedFilters, setAppliedFilters] = useState<AuditFilterParams>({
    limit: PAGE_SIZE,
    offset: 0,
  });

  const auditCacheKey = `admin:audit:${JSON.stringify(appliedFilters)}:${offset}`;
  const initialAuditCached = readCache<AuditLogPageResponse>(auditCacheKey);

  const [loading, setLoading] = useState(!initialAuditCached && Boolean(session?.access_token));
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState<AuditLogPageResponse | null>(initialAuditCached);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useRouteLoadingGate(loading);

  const loadLogs = useCallback(
    async (force = false) => {
      const token = session?.access_token;
      if (!token) {
        setLoading(false);
        return;
      }
      if (!force) {
        const cached = readCache<AuditLogPageResponse>(auditCacheKey);
        if (cached) {
          setPage(cached);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      setError(null);
      try {
        const data = await fetchAdminAuditLogs(token, {
          ...appliedFilters,
          limit: PAGE_SIZE,
          offset,
        });
        writeCache(auditCacheKey, data);
        setPage(data);
      } catch (err) {
        setError(getSafeErrorMessage(err, 'Unable to load activity log.'));
      } finally {
        setLoading(false);
      }
    },
    [auditCacheKey, session?.access_token, appliedFilters, offset],
  );

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const handleApplyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    setOffset(0);
    setAppliedFilters({
      action: actionFilter.trim() || undefined,
      entityType: entityTypeFilter || undefined,
      actorId: actorIdFilter.trim() || undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      limit: PAGE_SIZE,
      offset: 0,
    });
  };

  const handleResetFilters = () => {
    setActionFilter('');
    setEntityTypeFilter('');
    setActorIdFilter('');
    setFromDate('');
    setToDate('');
    setOffset(0);
    setAppliedFilters({ limit: PAGE_SIZE, offset: 0 });
  };

  const total = page?.total ?? 0;
  const items = page?.items ?? [];
  const hasPrev = offset > 0;
  const hasNext = offset + items.length < total;

  return (
    <div className="w-full min-w-0 space-y-3.5">
      {/* Filter Form */}
      <form
        onSubmit={handleApplyFilters}
        className="rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-sm sm:p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
            <h2 className="font-display text-body-2 font-bold text-earth">Filter Activity</h2>
          </div>
          <button
            type="button"
            onClick={() => void loadLogs(true)}
            className="inline-flex items-center justify-center gap-1 rounded-full border border-border-subtle bg-canvas px-3 py-1 text-micro font-semibold text-earth transition-colors hover:bg-surface-hover"
          >
            <RefreshCw className="h-3 w-3 text-olive" aria-hidden="true" />
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor={actionId} className="block text-micro font-semibold text-earth">
              Action
            </label>
            <input
              id={actionId}
              list="findstay-audit-actions"
              type="text"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              placeholder="All actions"
              className="mt-1 w-full rounded-xl border border-border-subtle bg-canvas px-3 py-1.5 text-caption text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25"
            />
            <datalist id="findstay-audit-actions">
              {COMMON_AUDIT_ACTIONS.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor={entityTypeId} className="block text-micro font-semibold text-earth">
              Category
            </label>
            <select
              id={entityTypeId}
              value={entityTypeFilter}
              onChange={(e) => setEntityTypeFilter(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-subtle bg-canvas px-3 py-1.5 text-caption text-earth focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25"
            >
              <option value="">All categories</option>
              {AUDIT_ENTITY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {formatEntityLabel(t)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={fromDateId} className="block text-micro font-semibold text-earth">
              From
            </label>
            <input
              id={fromDateId}
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-subtle bg-canvas px-3 py-1.5 text-caption text-earth focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25"
            />
          </div>

          <div>
            <label htmlFor={toDateId} className="block text-micro font-semibold text-earth">
              To
            </label>
            <input
              id={toDateId}
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-subtle bg-canvas px-3 py-1.5 text-caption text-earth focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center rounded-full border border-border-subtle bg-canvas px-3.5 py-1 text-micro font-medium text-earth hover:bg-surface-hover"
          >
            Clear
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-full bg-olive px-3.5 py-1 text-micro font-semibold text-on-brand shadow-sm hover:bg-olive-hover"
          >
            <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
            Apply
          </button>
        </div>
      </form>

      {error ? <InlineError id={errorId} message={error} /> : null}

      {loading ? (
        <AdminListSkeleton rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No matching activity log entries"
          description="Try widening your date range or clearing filters to view all recorded platform events."
        />
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-micro text-earth/75">
            <span>
              Showing <strong className="font-semibold text-earth">{offset + 1}</strong>–
              <strong className="font-semibold text-earth">{offset + items.length}</strong> of{' '}
              <strong className="font-semibold text-earth">{total}</strong> entries
            </span>
          </div>

          <ul className="space-y-2">
            {items.map((entry) => {
              const meta = getAuditActionMeta(entry.action);
              const reason = extractAuditReason(entry.metadata);
              const isExpanded = expandedId === entry.id;
              return (
                <li
                  key={entry.id}
                  className="rounded-2xl border border-border-subtle bg-surface-card px-3.5 py-2.5 shadow-sm sm:px-4 sm:py-3"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-nano font-semibold ${meta.toneClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-caption font-semibold text-earth">
                          {formatEntityLabel(entry.entityType)}
                        </span>
                      </div>

                      {reason ? (
                        <p className="text-micro text-earth/85">
                          <span className="font-semibold text-earth">Reason: </span>
                          {reason}
                        </p>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-3 text-micro text-earth/65">
                        <span className="inline-flex items-center gap-1">
                          <User className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
                          <span className="font-medium text-earth">
                            {entry.actorName ?? 'System'}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
                          {formatAuditGhanaTime(entry.createdAt)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                      className="inline-flex shrink-0 items-center justify-center rounded-full border border-border-subtle bg-canvas px-3 py-1 text-micro font-semibold text-earth transition-colors hover:bg-surface-hover"
                    >
                      {isExpanded ? 'Hide' : 'Details'}
                    </button>
                  </div>

                  {isExpanded ? (
                    <pre className="mt-2.5 overflow-x-auto rounded-xl border border-border-subtle bg-surface-muted p-2.5 font-mono text-micro text-earth">
                      {JSON.stringify(
                        {
                          id: entry.id,
                          actorId: entry.actorId,
                          orgId: entry.orgId,
                          entityType: entry.entityType,
                          entityId: entry.entityId,
                          createdAtUtc: entry.createdAt,
                          metadata: entry.metadata,
                        },
                        null,
                        2,
                      )}
                    </pre>
                  ) : null}
                </li>
              );
            })}
          </ul>

          {/* Pagination Controls */}
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              disabled={!hasPrev}
              onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
              className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-card px-3 py-1 text-micro font-semibold text-earth shadow-sm hover:bg-surface-hover disabled:opacity-50"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Prev
            </button>
            <button
              type="button"
              disabled={!hasNext}
              onClick={() => setOffset((o) => o + PAGE_SIZE)}
              className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-card px-3 py-1 text-micro font-semibold text-earth shadow-sm hover:bg-surface-hover disabled:opacity-50"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
