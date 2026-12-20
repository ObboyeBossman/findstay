import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, RefreshCw } from '../../components/icons';
import { StatusBadge, type StatusBadgeVariant } from '../../components/StatusBadge';
import { EmptyState, InlineError } from '../../components/ui';
import { useAuth } from '../identity';
import { formatGhsPesewas } from '../listing';
import { fetchOwnerPayouts, type OwnerPayoutItem } from './api';

type PayoutFilter = 'ALL' | 'PAID' | 'PROCESSING' | 'SCHEDULED' | 'FAILED';

function payoutStatusVariant(status: string): StatusBadgeVariant {
  const s = status.toUpperCase();
  if (s === 'PAID') return 'success';
  if (s === 'FAILED') return 'error';
  if (s === 'PROCESSING') return 'info';
  return 'warning';
}

function formatAccraDateTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('en-GH', {
      timeZone: 'Africa/Accra',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/**
 * Owner Portal Payouts & Paystack Settlement view (`S3-02` / `UR-O09` / `FR-63`).
 */
export const OwnerPayoutsPage: React.FC = () => {
  const { session } = useAuth();
  const [payouts, setPayouts] = useState<OwnerPayoutItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<PayoutFilter>('ALL');

  const load = useCallback(async () => {
    const token = session?.access_token;
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOwnerPayouts(token);
      setPayouts(Array.isArray(data) ? data : []);
    } catch {
      setError('Unable to load payout history right now.');
    } finally {
      setLoading(false);
    }
  }, [session?.access_token]);

  useEffect(() => {
    void load();
  }, [load]);

  const totals = useMemo(() => {
    let paidPesewas = 0;
    let pendingPesewas = 0;
    let failedCount = 0;
    for (const p of payouts) {
      const s = p.status.toUpperCase();
      if (s === 'PAID') paidPesewas += p.netAmountPesewas;
      else if (s === 'FAILED') failedCount += 1;
      else pendingPesewas += p.netAmountPesewas;
    }
    return { paidPesewas, pendingPesewas, failedCount };
  }, [payouts]);

  const filtered = useMemo(
    () =>
      filter === 'ALL'
        ? payouts
        : payouts.filter((p) => p.status.toUpperCase() === filter),
    [payouts, filter],
  );

  return (
    <div className="w-full space-y-5 py-4 sm:py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-heading-4 font-bold tracking-tight text-earth sm:text-heading-3">
            Payouts & Settlements
          </h1>
          <p className="mt-0.5 text-caption text-earth/70">
            Automatic Paystack transfers scheduled after completed stays (J-03).
          </p>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-4 py-1.5 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-surface-hover disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm">
          <p className="text-micro font-semibold uppercase tracking-wider text-earth/60">
            Total Settled
          </p>
          <p className="mt-1 font-display text-heading-5 font-bold text-earth">
            {formatGhsPesewas(totals.paidPesewas)}
          </p>
        </div>
        <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm">
          <p className="text-micro font-semibold uppercase tracking-wider text-earth/60">
            Scheduled / Processing
          </p>
          <p className="mt-1 font-display text-heading-5 font-bold text-earth">
            {formatGhsPesewas(totals.pendingPesewas)}
          </p>
        </div>
        <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm">
          <p className="text-micro font-semibold uppercase tracking-wider text-earth/60">
            Failed Transfers
          </p>
          <p className="mt-1 font-display text-heading-5 font-bold text-earth">
            {totals.failedCount}
          </p>
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(['ALL', 'PAID', 'PROCESSING', 'SCHEDULED', 'FAILED'] as const).map((tab) => {
          const active = filter === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-full border px-3 py-1 text-micro font-semibold transition-colors ${
                active
                  ? 'border-olive bg-olive text-on-brand'
                  : 'border-border-subtle bg-surface-card text-earth hover:bg-surface-hover'
              }`}
            >
              {tab === 'ALL' ? 'All' : tab.charAt(0) + tab.slice(1).toLowerCase()}
            </button>
          );
        })}
      </div>

      {error ? <InlineError id="owner-payouts-error" message={error} /> : null}

      {loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-2xl border border-border-subtle bg-surface-muted/60"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Banknote}
          title={payouts.length === 0 ? 'No payouts yet' : 'No matching payouts'}
          description={
            payouts.length === 0
              ? 'Payouts are scheduled automatically once a guest stay is marked completed.'
              : 'Try another settlement status filter.'
          }
        />
      ) : (
        <div className="divide-y divide-border-subtle/75 rounded-2xl border border-border-subtle bg-surface-card shadow-sm">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/owner/listings/${item.propertyId}`}
                    className="truncate font-display text-body-2 font-semibold text-earth hover:underline"
                  >
                    {item.propertyName}
                  </Link>
                  <StatusBadge
                    variant={payoutStatusVariant(item.status)}
                    label={item.status}
                  />
                </div>
                <p className="text-micro text-earth/75">
                  Booking {item.bookingId.slice(0, 8)} ·{' '}
                  {item.settledAt
                    ? `Settled ${formatAccraDateTime(item.settledAt)}`
                    : `Scheduled ${formatAccraDateTime(item.scheduledFor)}`}
                  {item.transferReference ? ` · Ref ${item.transferReference}` : ''}
                </p>
                {item.failureReason ? (
                  <p className="text-micro font-medium text-status-error-fg">
                    {item.failureReason} (attempt {item.attempts})
                  </p>
                ) : null}
              </div>

              <div className="flex shrink-0 items-baseline justify-between gap-3 sm:flex-col sm:items-end">
                <span className="font-display text-body-1 font-bold text-earth">
                  {formatGhsPesewas(item.netAmountPesewas)}
                </span>
                <span className="text-micro text-earth/65">
                  Gross {formatGhsPesewas(item.grossAmountPesewas)}
                  {item.platformFeePesewas > 0
                    ? ` · Fee ${formatGhsPesewas(item.platformFeePesewas)}`
                    : ''}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
