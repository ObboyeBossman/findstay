import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck2, KeyRound, ShieldCheck, X } from '../../components/icons';
import { StatusBadge, type StatusBadgeVariant } from '../../components/StatusBadge';
import { InlineError, useToast } from '../../components/ui';
import { ApiClientError, apiFetch } from '../../lib/api';
import { getSafeErrorMessage } from '../../lib/errorMessages';
import { invalidateCache } from '../../lib/resourceCache';
import {
  cancelGuestBooking,
  checkInBookingWithCode,
  refundBookingOnInspection,
} from '../booking';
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
 * Guest booking history panel rendered on `/bookings`.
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
  const [codeTarget, setCodeTarget] = useState<GuestBookingHistoryItem | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [codeModalError, setCodeModalError] = useState<string | null>(null);
  const [refundTarget, setRefundTarget] = useState<GuestBookingHistoryItem | null>(null);
  const [refundReason, setRefundReason] = useState('');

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
                {item.status === 'CONFIRMED' && item.paymentStatus === 'PAID' ? (
                  <p className="inline-flex items-center gap-1.5 text-micro font-medium text-olive">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Held in escrow — inspect the room and get the 6-digit check-in code from your host, or request a refund.
                    </span>
                  </p>
                ) : null}
                {item.decisionReason && (item.status === 'DECLINED' || item.status === 'CANCELLED') ? (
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
                ) : item.status === 'CONFIRMED' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => {
                        setCodeTarget(item);
                        setCodeInput('');
                        setCodeModalError(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-olive px-3.5 py-1 text-micro font-semibold text-on-brand hover:bg-olive-hover disabled:opacity-50"
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Enter Check-In Code</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => {
                        setRefundTarget(item);
                        setRefundReason('');
                      }}
                      className="rounded-full border border-status-error-border bg-surface-card px-3 py-1 text-micro font-semibold text-status-error-fg hover:bg-status-error-bg/40 disabled:opacity-50"
                    >
                      Request Refund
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

      {/* 6-Digit Check-In Code Modal */}
      {codeTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enter 6-digit check-in code"
          className="fixed inset-0 z-overlay flex items-center justify-center bg-earth/60 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-body-1 font-bold text-earth">
                  Confirm Room &amp; Check In
                </h3>
                <p className="mt-0.5 text-caption text-earth/75">
                  Ask the host or staff at {codeTarget.propertyName} for your booking&apos;s
                  6-digit check-in code.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close check-in dialog"
                onClick={() => {
                  setCodeModalError(null);
                  setCodeTarget(null);
                }}
                className="rounded-full p-1 text-earth/70 hover:bg-surface-hover"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl border border-status-warning-border bg-status-warning-bg/50 px-3.5 py-2.5 text-caption font-medium text-status-warning-fg">
              Only enter this code after inspecting the room and receiving the keys — this releases
              your payment immediately.
            </div>

            {codeModalError ? (
              <InlineError id="guest-checkin-code-error" message={codeModalError} />
            ) : null}

            <div className="space-y-2">
              <label className="block text-caption font-semibold text-earth">
                6-Digit Check-In Code
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={codeInput}
                  onChange={(e) => {
                    setCodeModalError(null);
                    setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                  }}
                  placeholder="000000"
                  className="mt-1 w-full rounded-xl border border-border-subtle bg-surface-card px-3 py-2.5 text-center font-mono text-heading-4 font-bold tracking-widest text-earth focus:border-olive focus:outline-none"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCodeModalError(null);
                  setCodeTarget(null);
                }}
                className="rounded-full border border-border-subtle bg-canvas px-4 py-2 text-caption font-semibold text-earth hover:bg-surface-hover"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={busyId !== null || !/^\d{6}$/.test(codeInput.trim())}
                onClick={async () => {
                  if (!accessToken || !codeTarget) return;
                  setBusyId(codeTarget.bookingId);
                  setCodeModalError(null);
                  try {
                    await checkInBookingWithCode(
                      accessToken,
                      codeTarget.bookingId,
                      codeInput.trim(),
                    );
                    setCodeTarget(null);
                    invalidateCache('owner:bookings:');
                    showToast({
                      variant: 'success',
                      title: 'Checked in!',
                      message: 'Room confirmed and escrow payment released to the host.',
                    });
                    await loadBookings();
                  } catch (err) {
                    const msg = getSafeErrorMessage(err, 'Invalid or expired check-in code.');
                    setCodeModalError(msg);
                    showToast({
                      variant: 'error',
                      title: 'Check-in failed',
                      message: msg,
                    });
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="rounded-full bg-olive px-4 py-2 text-caption font-semibold text-on-brand hover:bg-olive-hover disabled:opacity-50"
              >
                {busyId === codeTarget.bookingId ? 'Verifying…' : 'Confirm Check-In'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Room Inspection Refund Modal */}
      {refundTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Request escrow refund"
          className="fixed inset-0 z-overlay flex items-center justify-center bg-earth/60 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-body-1 font-bold text-earth">
                  Request Escrow Refund
                </h3>
                <p className="mt-0.5 text-caption text-earth/75">
                  If the room at {refundTarget.propertyName} does not match what you saw on
                  FindStay, cancel before checking in to receive an escrow refund.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close refund dialog"
                onClick={() => setRefundTarget(null)}
                className="rounded-full p-1 text-earth/70 hover:bg-surface-hover"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <label className="block text-caption font-semibold text-earth">
              What did not match?
              <textarea
                rows={3}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Describe what differed from the listing photos or details..."
                className="mt-1 w-full rounded-xl border border-border-subtle bg-surface-card px-3 py-2 text-caption text-earth focus:border-olive focus:outline-none"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="rounded-full border border-border-subtle bg-canvas px-4 py-2 text-caption font-semibold text-earth hover:bg-surface-hover"
              >
                Keep booking
              </button>
              <button
                type="button"
                disabled={busyId !== null || !refundReason.trim()}
                onClick={async () => {
                  if (!accessToken || !refundTarget) return;
                  setBusyId(refundTarget.bookingId);
                  try {
                    await refundBookingOnInspection(
                      accessToken,
                      refundTarget.bookingId,
                      refundReason.trim(),
                    );
                    setRefundTarget(null);
                    invalidateCache('owner:bookings:');
                    showToast({
                      variant: 'info',
                      title: 'Escrow refund initiated',
                      message: 'Your booking was cancelled and the escrow refund was recorded.',
                    });
                    await loadBookings();
                  } catch (err) {
                    showToast({
                      variant: 'error',
                      title: 'Refund failed',
                      message: getSafeErrorMessage(err, 'Unable to process escrow refund.'),
                    });
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="rounded-full bg-status-error-fg px-4 py-2 text-caption font-semibold text-on-brand hover:opacity-90 disabled:opacity-50"
              >
                {busyId === refundTarget.bookingId ? 'Processing…' : 'Confirm Refund'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
};
