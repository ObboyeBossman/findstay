import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Lock,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from '../../components/icons';
import { AdminDashboardSkeleton } from '../../components/PortalShimmers';
import { useRouteLoadingGate } from '../../components/routeLoaderStore';
import { StatusBadge, type StatusBadgeVariant } from '../../components/StatusBadge';
import { InlineError } from '../../components/ui';
import { getSafeErrorMessage } from '../../lib/errorMessages';
import { useAuth } from '../identity';
import { formatGhsPesewas } from '../listing/pricing';
import { fetchAdminEscrowOverview } from './api';
import type { EscrowOverviewView } from './types';

type EscrowFilter = 'ALL' | 'HELD' | 'RELEASED' | 'REFUNDED';

function formatAccraTimestamp(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    timeZone: 'Africa/Accra',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escrowBadge(state: string): { variant: StatusBadgeVariant; label: string } {
  switch (state.toUpperCase()) {
    case 'HELD':
      return { variant: 'warning', label: 'Held in Escrow' };
    case 'RELEASED':
      return { variant: 'success', label: 'Released to Host' };
    case 'REFUNDED':
      return { variant: 'error', label: 'Refunded' };
    case 'CANCELLED':
      return { variant: 'error', label: 'Cancelled' };
    default:
      return { variant: 'info', label: 'Awaiting Payment' };
  }
}

/**
 * Admin Money & Escrow Ledger page (`/admin/escrow`):
 * Shows all incoming booking funds, funds currently held in escrow pending QR check-in,
 * released host payouts, refunds, and per-booking financial breakdown.
 */
export const AdminEscrowPage: React.FC = () => {
  const { session } = useAuth();
  const errorId = useId();

  const [loading, setLoading] = useState(Boolean(session?.access_token));
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<EscrowOverviewView | null>(null);
  const [filter, setFilter] = useState<EscrowFilter>('ALL');

  useRouteLoadingGate(loading);

  const loadOverview = useCallback(async () => {
    const token = session?.access_token;
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminEscrowOverview(token);
      setOverview(data);
    } catch (err) {
      setError(getSafeErrorMessage(err, 'Unable to load escrow and money flow data.'));
    } finally {
      setLoading(false);
    }
  }, [session?.access_token]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const entries = useMemo(() => {
    const list = overview?.entries ?? [];
    if (filter === 'ALL') return list;
    return list.filter((e) => e.escrowState === filter);
  }, [overview?.entries, filter]);

  const tabs: Array<{ id: EscrowFilter; label: string }> = [
    { id: 'ALL', label: `All (${overview?.entries.length ?? 0})` },
    { id: 'HELD', label: `Held in Escrow (${overview?.heldBookingsCount ?? 0})` },
    { id: 'RELEASED', label: `Released (${overview?.releasedBookingsCount ?? 0})` },
    { id: 'REFUNDED', label: `Refunded (${overview?.refundedBookingsCount ?? 0})` },
  ];

  return (
    <div className="w-full min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-caption text-earth/75">
            Track all incoming payments, funds held in escrow until QR check-in, host releases, and
            inspection refunds.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex w-fit items-center justify-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3 py-1.5 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-surface-hover"
        >
          <RefreshCw className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
          Refresh
        </button>
      </div>

      {error ? <InlineError id={errorId} message={error} /> : null}

      {loading || !overview ? (
        <AdminDashboardSkeleton />
      ) : (
        <>
          <section
            aria-label="Money and escrow summary"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption font-semibold text-earth/70">Money Coming In</span>
                <Banknote className="h-4 w-4 text-olive" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-heading-5 font-bold text-earth">
                {formatGhsPesewas(overview.totalMoneyInPesewas)}
              </p>
              <p className="mt-1 text-nano text-earth/65">Total paid across bookings</p>
            </div>

            <div className="rounded-2xl border border-status-warning-border bg-surface-card p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption font-semibold text-earth/70">Held in Escrow</span>
                <Lock className="h-4 w-4 text-status-warning-fg" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-heading-5 font-bold text-earth">
                {formatGhsPesewas(overview.totalEscrowHeldPesewas)}
              </p>
              <p className="mt-1 text-nano text-earth/65">
                {overview.heldBookingsCount} stay{overview.heldBookingsCount === 1 ? '' : 's'} awaiting QR check-in
              </p>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption font-semibold text-earth/70">Released to Hosts</span>
                <CheckCircle2 className="h-4 w-4 text-status-success-fg" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-heading-5 font-bold text-earth">
                {formatGhsPesewas(overview.totalReleasedToHostsPesewas)}
              </p>
              <p className="mt-1 text-nano text-earth/65">
                {overview.releasedBookingsCount} checked-in payout{overview.releasedBookingsCount === 1 ? '' : 's'}
              </p>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption font-semibold text-earth/70">Refunded</span>
                <XCircle className="h-4 w-4 text-status-error-fg" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-heading-5 font-bold text-earth">
                {formatGhsPesewas(overview.totalRefundedPesewas)}
              </p>
              <p className="mt-1 text-nano text-earth/65">
                {overview.refundedBookingsCount} inspection refund{overview.refundedBookingsCount === 1 ? '' : 's'}
              </p>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption font-semibold text-earth/70">Platform Fees</span>
                <ShieldCheck className="h-4 w-4 text-olive" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-heading-5 font-bold text-earth">
                {formatGhsPesewas(overview.totalPlatformFeesPesewas)}
              </p>
              <p className="mt-1 text-nano text-earth/65">Commission &amp; service fees</p>
            </div>
          </section>

          <div role="tablist" aria-label="Filter escrow entries" className="flex flex-wrap gap-2">
            {tabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`inline-flex min-h-touch items-center rounded-full border px-3.5 text-caption font-semibold transition-colors ${
                    active
                      ? 'border-status-info-border bg-status-info-bg text-status-info-fg'
                      : 'border-border-subtle bg-surface-card text-earth/75 hover:bg-surface-hover hover:text-earth'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <section
            aria-label="Escrow breakdown by booking"
            className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm sm:p-5"
          >
            <h2 className="font-display text-heading-5 font-bold text-earth">
              Escrow &amp; Booking Ledger
            </h2>
            <p className="mt-0.5 text-caption text-earth/65">
              Live status of every booking payment across the platform
            </p>

            {entries.length === 0 ? (
              <p className="mt-4 text-caption text-earth/65">
                No payment or escrow entries match this filter yet.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-max border-collapse text-left text-caption">
                  <thead>
                    <tr className="border-b border-border-subtle text-nano font-bold uppercase tracking-wider text-earth/60">
                      <th className="pb-2 pr-3">Property</th>
                      <th className="pb-2 pr-3">Escrow Status</th>
                      <th className="pb-2 pr-3">Booking</th>
                      <th className="pb-2 pr-3 text-right">Money In</th>
                      <th className="pb-2 pr-3 text-right">Platform Fee</th>
                      <th className="pb-2 pr-3 text-right">Host Net</th>
                      <th className="pb-2 pr-3 text-right">Escrow Held</th>
                      <th className="pb-2 text-right">Updated (GMT)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {entries.map((entry) => {
                      const badge = escrowBadge(entry.escrowState);
                      return (
                        <tr key={entry.chargeId}>
                          <td className="py-2.5 pr-3 font-semibold text-earth">
                            {entry.propertyName}
                          </td>
                          <td className="py-2.5 pr-3">
                            <StatusBadge variant={badge.variant} label={badge.label} />
                          </td>
                          <td className="py-2.5 pr-3 text-earth/75">{entry.bookingStatus}</td>
                          <td className="py-2.5 pr-3 text-right font-semibold text-earth">
                            {formatGhsPesewas(entry.grossPesewas)}
                          </td>
                          <td className="py-2.5 pr-3 text-right text-earth/75">
                            {formatGhsPesewas(entry.platformFeePesewas)}
                          </td>
                          <td className="py-2.5 pr-3 text-right text-earth/85">
                            {formatGhsPesewas(entry.netHostPesewas)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-bold text-earth">
                            {formatGhsPesewas(entry.escrowHeldPesewas)}
                          </td>
                          <td className="py-2.5 text-right text-nano text-earth/65">
                            {formatAccraTimestamp(entry.settledAt ?? entry.createdAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
