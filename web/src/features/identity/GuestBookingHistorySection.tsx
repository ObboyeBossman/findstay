import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck2 } from '../../components/icons';
import { StatusBadge, type StatusBadgeVariant } from '../../components/StatusBadge';
import { InlineError, useToast } from '../../components/ui';
import { ApiClientError, apiFetch } from '../../lib/api';
import { getSafeErrorMessage } from '../../lib/errorMessages';
import { invalidateCache } from '../../lib/resourceCache';
import { cancelGuestBooking } from '../booking';
import { formatGhsPesewas } from '../listing';
import { formatAccraDateTime } from '../organization';
import { initializePaymentCheckout } from '../payment';

function bookingStatusVariant(status: string): StatusBadgeVariant {
  const s = status.toUpperCase();
  if (s === 'CONFIRMED' || s === 'CHECKED_IN' || s === 'COMPLETED') return 'success';
  if (s === 'CANCELLED' || s === 'DECLINED' || s === 'EXPIRED') return 'error';
  if (s === 'PENDING' || s === 'REQUESTED' || s === 'ACCEPTED' || s === 'AWAITING_PAYMENT') {
    return 'warning';
  }
  return 'info';
}

export interface GuestBookingHistoryItem {
  bookingId: string;
  propertyId: string;
  propertyName: string;
  town?: string | null;
  unitName?: string | null;
  nights?: number;
  guestsCount?: number;
  checkInDate: string;
  checkOutDate: string;
  totalPesewas: number;
  status: string;
  paymentStatus?: string | null;
  paymentExpiresAt?: string | null;
  decisionReason?: string | null;
  createdAt?: string | null;
}

type BookingFilter = 'ALL' | 'UPCOMING' | 'PAST' | 'CANCELLED';

const CANCELLED_STATUSES = new Set(['CANCELLED', 'DECLINED', 'EXPIRED']);
const PAST_STATUSES = new Set(['CHECKED_OUT', 'COMPLETED']);

function matchesBookingFilter(item: GuestBookingHistoryItem, filter: BookingFilter): boolean {
  const status = item.status.toUpperCase();
  if (filter === 'ALL') return true;
  if (filter === 'CANCELLED') return CANCELLED_STATUSES.has(status);
  if (filter === 'PAST') return PAST_STATUSES.has(status);
  return !CANCELLED_STATUSES.has(status) && !PAST_STATUSES.has(status);
}

interface GuestBookingHistorySectionProps {
  accessToken?: string;
}

/**
 * Guest booking history panel on `/profile?tab=bookings` (`S2-13` / `UR-G16`).
 */
export const GuestBookingHistorySection: React.FC<GuestBookingHistorySectionProps> = ({
  accessToken,
}) => {
  const { showToast } = useToast();
  const [bookings, setBookings] = useState<GuestBookingHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<BookingFilter>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    if (!accessToken) {
      setBookings([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<GuestBookingHistoryItem[]>('/me/bookings', { accessToken });
      setBookings(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) {
        setBookings([]);
      } else {
        setError('Unable to load your booking history right now.');
      }
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const filtered = useMemo(
    () => bookings.filter((item) => matchesBookingFilter(item, filter)),
    [bookings, filter],
  );

  const handlePayNow = async (item: GuestBookingHistoryItem) => {
    if (!accessToken || busyId !== null) return;
    setBusyId(item.bookingId);
    setError(null);
    try {
      const callbackUrl = `${window.location.origin}/payments/callback`;
      const checkout = await initializePaymentCheckout(accessToken, item.bookingId, callbackUrl);
      window.location.assign(checkout.authorizationUrl);
    } catch (err) {
      setError(getSafeErrorMessage(err, 'Unable to start escrow checkout right now.'));
      setBusyId(null);
    }
  };

  const handleCancelBooking = async (item: GuestBookingHistoryItem) => {
    if (!accessToken || busyId !== null) return;
    setBusyId(item.bookingId);
    setError(null);
    try {
      await cancelGuestBooking(accessToken, item.bookingId, 'Cancelled by guest');
      invalidateCache('owner:bookings:');
      invalidateCache('owner:calendar:');
      invalidateCache('public:listings:');
      showToast({
        variant: 'info',
        title: 'Booking cancelled',
        message: `${item.propertyName} request has been cancelled.`,
      });
      await loadBookings();
    } catch (err) {
      setError(getSafeErrorMessage(err, 'Unable to cancel booking right now.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-label="Booking history" className="mt-2 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'UPCOMING', 'PAST', 'CANCELLED'] as const).map((tab) => {
            const active = filter === tab;
            const label =
              tab === 'ALL'
                ? 'All'
                : tab === 'UPCOMING'
                  ? 'Upcoming'
                  : tab === 'PAST'
                    ? 'Past'
                    : 'Cancelled';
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
                {label}
              </button>
            );
          })}
        </div>

        <Link
          to="/"
          className="text-caption font-semibold text-status-info-fg hover:underline"
        >
          Browse stays
        </Link>
      </div>

      {error ? (
        <div className="space-y-2">
          <InlineError id="guest-bookings-error" message={error} />
          <button
            type="button"
            onClick={() => void loadBookings()}
            className="rounded-full border border-border-subtle bg-surface-card px-3.5 py-1.5 text-micro font-semibold text-earth hover:bg-surface-hover"
          >
            Retry
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-2.5">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-20 animate-pulse rounded-2xl border border-border-subtle bg-surface-muted/60"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center py-8 text-center">
          <CalendarCheck2 className="h-6 w-6 text-earth/60" aria-hidden="true" />
          <h3 className="mt-2 font-display text-body-1 font-semibold text-earth">
            {bookings.length === 0 ? 'No bookings yet' : 'No bookings in this view'}
          </h3>
          <p className="mt-1 max-w-xs text-caption text-earth/70">
            {bookings.length === 0
              ? 'Your stay requests, confirmed trips, and past bookings will appear here.'
              : 'Try another filter to view your other bookings.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border-subtle/75 rounded-2xl border border-border-subtle bg-surface-card">
          {filtered.map((item) => (
            <div
              key={item.bookingId}
              className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/properties/${item.propertyId}`}
                    className="truncate font-display text-body-2 font-semibold text-earth hover:underline"
                  >
                    {item.propertyName}
                  </Link>
                  <StatusBadge
                    variant={bookingStatusVariant(item.status)}
                    label={item.status}
                  />
                </div>
                <p className="text-caption text-earth/75">
                  {item.checkInDate} → {item.checkOutDate}
                  {item.unitName ? ` · ${item.unitName}` : ''}
                  {item.town ? ` · ${item.town}` : ''}
                </p>
                {item.status === 'AWAITING_PAYMENT' && item.paymentExpiresAt ? (
                  <p className="text-micro font-medium text-status-warning-fg">
                    Accepted — pay before {formatAccraDateTime(item.paymentExpiresAt)} to confirm.
                  </p>
                ) : null}
                {item.decisionReason && item.status === 'DECLINED' ? (
                  <p className="text-micro text-earth/70">Reason: {item.decisionReason}</p>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                <span className="font-display text-body-2 font-bold text-earth">
                  {formatGhsPesewas(item.totalPesewas)}
                </span>
                {item.paymentStatus ? (
                  <span className="text-micro font-medium text-earth/70">
                    Payment: {item.paymentStatus}
                  </span>
                ) : null}
                {item.status === 'AWAITING_PAYMENT' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handlePayNow(item)}
                      className="rounded-full bg-olive px-3.5 py-1 text-micro font-semibold text-on-brand hover:bg-olive-hover disabled:opacity-50"
                    >
                      {busyId === item.bookingId ? 'Opening…' : 'Pay now (escrow)'}
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleCancelBooking(item)}
                      className="rounded-full border border-border-subtle bg-canvas px-3 py-1 text-micro font-semibold text-earth hover:bg-surface-hover disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                ) : item.status === 'PENDING' ? (
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void handleCancelBooking(item)}
                    className="rounded-full border border-border-subtle bg-canvas px-3 py-1 text-micro font-semibold text-earth hover:bg-surface-hover disabled:opacity-50"
                  >
                    {busyId === item.bookingId ? 'Cancelling…' : 'Cancel'}
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
