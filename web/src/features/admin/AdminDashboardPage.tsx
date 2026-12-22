import { getSafeErrorMessage } from '../../lib/errorMessages';
import React, { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  Clock,
  RefreshCw,
  ShieldCheck,
  Users,
} from '../../components/icons';
import { AdminDashboardSkeleton } from '../../components/PortalShimmers';
import { useRouteLoadingGate } from '../../components/routeLoaderStore';
import { InlineError } from '../../components/ui';
import { readCache, writeCache } from '../../lib/resourceCache';
import { formatAuditGhanaTime, getAuditActionMeta } from '../audit';
import { useAuth } from '../identity';
import { fetchAdminDashboard } from './api';
import type { AdminDashboardResponse } from './types';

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
 * Admin Dashboard (`SCR-18`, `S1-16-T5`):
 * Displays live KPI cards for pending verifications, pending listings, published listings,
 * and platform users (active vs suspended), quick navigation shortcuts, and recent audit activity.
 */
export const AdminDashboardPage: React.FC = () => {
  const { session } = useAuth();
  const errorId = useId();

  const cacheKey = `admin:dashboard:${session?.user.id ?? 'anon'}`;
  const initialCached = readCache<AdminDashboardResponse>(cacheKey);

  const [loading, setLoading] = useState(!initialCached && Boolean(session?.access_token));
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<AdminDashboardResponse | null>(initialCached);

  useRouteLoadingGate(loading);

  const loadSummary = useCallback(
    async (force = false) => {
      const token = session?.access_token;
      if (!token) {
        setLoading(false);
        return;
      }
      if (!force) {
        const cached = readCache<AdminDashboardResponse>(cacheKey);
        if (cached) {
          setSummary(cached);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      setError(null);
      try {
        const data = await fetchAdminDashboard(token);
        writeCache(cacheKey, data);
        setSummary(data);
      } catch (err) {
        setError(getSafeErrorMessage(err, 'Unable to load dashboard metrics.'));
      } finally {
        setLoading(false);
      }
    },
    [cacheKey, session?.access_token],
  );

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  return (
    <div className="w-full min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-heading-5 font-bold text-earth sm:text-heading-4">
          Dashboard
        </h1>

        <button
          type="button"
          onClick={() => void loadSummary(true)}
          className="inline-flex w-fit items-center justify-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3 py-1.5 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-surface-hover"
        >
          <RefreshCw className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
          Refresh
        </button>
      </div>

      {error ? <InlineError id={errorId} message={error} /> : null}

      {loading || !summary ? (
        <AdminDashboardSkeleton />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            {/* KPI 1: Pending Verifications */}
            <article className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-sm sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-muted text-olive">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-nano font-bold ${
                    summary.pendingVerificationsCount > 0
                      ? 'border-status-warning-border bg-status-warning-bg text-status-warning-fg'
                      : 'border-status-success-border bg-status-success-bg text-status-success-fg'
                  }`}
                >
                  {summary.pendingVerificationsCount > 0 ? 'Review' : 'Clear'}
                </span>
              </div>
              <div className="mt-2.5">
                <p className="text-micro font-semibold text-earth/75">Verifications</p>
                <p className="mt-0.5 font-display text-heading-4 font-bold text-earth">
                  {summary.pendingVerificationsCount}
                </p>
              </div>
              <Link
                to="/admin/reviews"
                className="mt-2.5 inline-flex items-center gap-1 text-micro font-semibold text-olive hover:underline"
              >
                Open Queue
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </article>

            {/* KPI 2: Pending Listings */}
            <article className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-sm sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-muted text-olive">
                  <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-nano font-bold ${
                    summary.pendingListingsCount > 0
                      ? 'border-status-warning-border bg-status-warning-bg text-status-warning-fg'
                      : 'border-status-success-border bg-status-success-bg text-status-success-fg'
                  }`}
                >
                  {summary.pendingListingsCount > 0 ? 'Review' : 'Clear'}
                </span>
              </div>
              <div className="mt-2.5">
                <p className="text-micro font-semibold text-earth/75">Pending Stays</p>
                <p className="mt-0.5 font-display text-heading-4 font-bold text-earth">
                  {summary.pendingListingsCount}
                </p>
              </div>
              <Link
                to="/admin/reviews"
                className="mt-2.5 inline-flex items-center gap-1 text-micro font-semibold text-olive hover:underline"
              >
                Review Stays
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </article>

            {/* KPI 3: Active Published Listings */}
            <article className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-sm sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-muted text-olive">
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                </div>
                <span className="rounded-full border border-status-success-border bg-status-success-bg px-2 py-0.5 text-nano font-bold text-status-success-fg">
                  Live
                </span>
              </div>
              <div className="mt-2.5">
                <p className="text-micro font-semibold text-earth/75">Published</p>
                <p className="mt-0.5 font-display text-heading-4 font-bold text-earth">
                  {summary.publishedListingsCount}
                </p>
                <p className="text-nano text-earth/60">
                  {summary.suspendedListingsCount} suspended
                </p>
              </div>
              <Link
                to="/admin/reviews"
                className="mt-2.5 inline-flex items-center gap-1 text-micro font-semibold text-olive hover:underline"
              >
                Moderate
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </article>

            {/* KPI 4: Platform Users */}
            <article className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-sm sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-muted text-olive">
                  <Users className="h-4 w-4" aria-hidden="true" />
                </div>
                <span className="rounded-full border border-status-info-border bg-status-info-bg px-2 py-0.5 text-nano font-bold text-status-info-fg">
                  {summary.suspendedUsersCount} susp.
                </span>
              </div>
              <div className="mt-2.5">
                <p className="text-micro font-semibold text-earth/75">Users</p>
                <p className="mt-0.5 font-display text-heading-4 font-bold text-earth">
                  {summary.totalUsersCount}
                </p>
                <p className="text-nano text-earth/60">
                  {summary.activeUsersCount} active
                </p>
              </div>
              <Link
                to="/admin/users"
                className="mt-2.5 inline-flex items-center gap-1 text-micro font-semibold text-olive hover:underline"
              >
                Manage
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </article>
          </div>

          {/* Recent Activity Feed */}
          <section className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-body-1 font-bold text-earth">
                Recent Activity
              </h2>
              <Link
                to="/admin/audit"
                className="text-caption font-semibold text-olive hover:underline"
              >
                Full Log
              </Link>
            </div>

            {summary.recentActivity.length === 0 ? (
              <p className="mt-2.5 text-caption text-earth/65">
                No recent activity yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-1.5">
                {summary.recentActivity.map((entry) => {
                  const meta = getAuditActionMeta(entry.action);
                  return (
                    <li
                      key={entry.id}
                      className="flex flex-col gap-1.5 rounded-xl border border-border-subtle bg-canvas px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-nano font-semibold ${meta.toneClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-caption font-semibold text-earth">
                          {entry.actorName ?? 'Administrator'}
                        </span>
                        <span className="text-micro text-earth/65">
                          · {formatEntityLabel(entry.entityType)}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-nano text-earth/60 sm:text-micro">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {formatAuditGhanaTime(entry.createdAt)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
};
