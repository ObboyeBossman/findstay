import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from '../../components/icons';
import { StatusBadge, type StatusBadgeVariant } from '../../components/StatusBadge';
import { EmptyState, InlineError, useToast } from '../../components/ui';
import { getSafeErrorMessage } from '../../lib/errorMessages';
import { invalidateCache, readCache, writeCache } from '../../lib/resourceCache';
import { useAuth } from '../identity';
import { formatGhsPesewas } from '../listing';
import { formatAccraDateTime } from '../organization';
import {
  acceptOwnerBooking,
  cancelOwnerBooking,
  declineOwnerBooking,
  fetchOwnerBookings,
  generateBookingCheckinCode,
} from './api';
import type { BookingItem, CheckinCodeResponse } from './types';

type OwnerBookingFilter = 'ALL' | 'PENDING' | 'AWAITING_PAYMENT' | 'CONFIRMED' | 'CLOSED';

const CLOSED_STATUSES = new Set(['DECLINED', 'CANCELLED', 'EXPIRED', 'COMPLETED', 'CHECKED_OUT']);

function bookingBadge(status: string): { variant: StatusBadgeVariant; label: string } {
  switch (status.toUpperCase()) {
    case 'PENDING':
      return { variant: 'warning', label: 'Pending review' };
    case 'AWAITING_PAYMENT':
      return { variant: 'info', label: 'Awaiting payment' };
    case 'CONFIRMED':
      return { variant: 'success', label: 'Confirmed' };
    case 'CHECKED_IN':
      return { variant: 'success', label: 'Checked in' };
    case 'CHECKED_OUT':
    case 'COMPLETED':
      return { variant: 'success', label: 'Completed' };
    case 'DECLINED':
      return { variant: 'error', label: 'Declined' };
    case 'CANCELLED':
      return { variant: 'error', label: 'Cancelled' };
    case 'EXPIRED':
      return { variant: 'error', label: 'Expired' };
    default:
      return { variant: 'info', label: status };
  }
}

export const OwnerBookingsPage: React.FC = () => {
  const { session, hasPermission } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const token = session?.access_token ?? '';
  const cacheKey = `owner:bookings:${session?.user.id ?? 'anon'}`;
  const canDecide = hasPermission('booking.decide');
  const canCancel = hasPermission('booking.cancel');

  const [bookings, setBookings] = useState<BookingItem[]>(
    () => readCache<BookingItem[]>(cacheKey) ?? [],
  );
  const [loading, setLoading] = useState(() => !readCache<BookingItem[]>(cacheKey) && Boolean(token));
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<OwnerBookingFilter>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [declineTargetId, setDeclineTargetId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState('');
  const [generatedCodes, setGeneratedCodes] = useState<Record<string, CheckinCodeResponse>>({});

  const todayGhanaDate = useMemo(
    () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Accra' }).format(new Date()),
    [],
  );

  const handleGenerateCheckinCode = async (booking: BookingItem) => {
    if (!token || !canDecide) return;
    setBusyId(booking.bookingId);
    setError(null);
    try {
      const res = await generateBookingCheckinCode(token, booking.bookingId);
      setGeneratedCodes((prev) => ({ ...prev, [booking.bookingId]: res }));
      showToast({
        variant: 'success',
        title: 'Check-in code generated',
        message: 'Share this 6-digit code with the guest after they inspect the room. It expires in 15 minutes.',
      });
    } catch (err) {
      setError(getSafeErrorMessage(err, 'Unable to generate check-in code right now.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyCheckinCode = async (code: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(code);
      showToast({ variant: 'success', title: '6-digit check-in code copied' });
    } catch {
      showToast({ variant: 'info', title: code });
    }
  };

  const loadBookings = useCallback(
    async (force = false) => {
      if (!token) {
        setLoading(false);
        return;
      }
      if (!force) {
        const cached = readCache<BookingItem[]>(cacheKey);
        if (cached) {
          setBookings(cached);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      setError(null);
      try {
        const data = await fetchOwnerBookings(token);
        const list = Array.isArray(data) ? data : [];
        setBookings(list);
        writeCache(cacheKey, list);
      } catch (err) {
        setError(getSafeErrorMessage(err, 'Unable to load bookings right now.'));
      } finally {
        setLoading(false);
      }
    },
    [cacheKey, token],
  );

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const counts = useMemo(() => {
    return {
      ALL: bookings.length,
      PENDING: bookings.filter((b) => b.status === 'PENDING').length,
      AWAITING_PAYMENT: bookings.filter((b) => b.status === 'AWAITING_PAYMENT').length,
      CONFIRMED: bookings.filter((b) => b.status === 'CONFIRMED' || b.status === 'CHECKED_IN').length,
      CLOSED: bookings.filter((b) => CLOSED_STATUSES.has(b.status)).length,
    };
  }, [bookings]);

  const filtered = useMemo(() => {
    if (filter === 'ALL') return bookings;
    if (filter === 'CONFIRMED') {
      return bookings.filter((b) => b.status === 'CONFIRMED' || b.status === 'CHECKED_IN');
    }
    if (filter === 'CLOSED') {
      return bookings.filter((b) => CLOSED_STATUSES.has(b.status));
    }
    return bookings.filter((b) => b.status === filter);
  }, [bookings, filter]);

  const invalidateAfterMutation = () => {
    invalidateCache('owner:bookings:');
    invalidateCache('owner:calendar:');
    invalidateCache('owner:workspace:');
    invalidateCache('public:listings:');
  };

  const handleAccept = async (booking: BookingItem) => {
    if (!token || !canDecide) return;
    setBusyId(booking.bookingId);
    setError(null);
    try {
      await acceptOwnerBooking(token, booking.bookingId);
      invalidateAfterMutation();
      showToast({
        variant: 'success',
        title: 'Booking accepted',
        message: `Hold placed on ${booking.unitName}. Guest has 30 minutes to complete payment.`,
      });
      await loadBookings(true);
    } catch (err) {
      setError(getSafeErrorMessage(err, 'Unable to accept booking request.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (booking: BookingItem) => {
    if (!token || !canDecide) return;
    const cleanReason = declineReason.trim();
    if (!cleanReason) {
      setError('Enter a brief reason before declining this request.');
      return;
    }
    setBusyId(booking.bookingId);
    setError(null);
    try {
      await declineOwnerBooking(token, booking.bookingId, cleanReason);
      invalidateAfterMutation();
      setDeclineTargetId(null);
      setDeclineReason('');
      showToast({
        variant: 'info',
        title: 'Booking declined',
        message: `${booking.propertyName} request has been declined and the guest notified.`,
      });
      await loadBookings(true);
    } catch (err) {
      setError(getSafeErrorMessage(err, 'Unable to decline booking request.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (booking: BookingItem) => {
    if (!token || !canCancel) return;
    setBusyId(booking.bookingId);
    setError(null);
    try {
      await cancelOwnerBooking(token, booking.bookingId, 'Cancelled by property team');
      invalidateAfterMutation();
      showToast({
        variant: 'info',
        title: 'Booking cancelled',
        message: 'Dates have been released back to your calendar.',
      });
      await loadBookings(true);
    } catch (err) {
      setError(getSafeErrorMessage(err, 'Unable to cancel booking.'));
    } finally {
      setBusyId(null);
    }
  };

  const filterTabs: ReadonlyArray<{ id: OwnerBookingFilter; label: string }> = [
    { id: 'ALL', label: `All (${counts.ALL})` },
    { id: 'PENDING', label: `Pending (${counts.PENDING})` },
    { id: 'AWAITING_PAYMENT', label: `Awaiting payment (${counts.AWAITING_PAYMENT})` },
    { id: 'CONFIRMED', label: `Confirmed (${counts.CONFIRMED})` },
    { id: 'CLOSED', label: `Closed (${counts.CLOSED})` },
  ];

  return (
    <div className="w-full min-w-0 space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-heading-4 font-bold text-earth sm:text-heading-3">
            Bookings
          </h1>
          <p className="text-caption text-earth/70">
            Review incoming requests, place 30-minute payment holds, and track confirmed stays.
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadBookings(true)}
          className="inline-flex min-h-touch items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-4 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover disabled:opacity-50"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </header>

      <div role="tablist" aria-label="Filter bookings" className="flex flex-wrap gap-1.5">
        {filterTabs.map((tab) => {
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

      {error ? <InlineError id="owner-bookings-error" message={error} /> : null}

      {loading ? (
        <div className="rounded-2xl border border-border-subtle bg-surface-card p-6 text-caption text-earth/70">
          Loading bookings…
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={CalendarCheck2}
          title={bookings.length === 0 ? 'No booking requests yet' : 'No bookings in this tab'}
          description={
            bookings.length === 0
              ? 'When guests request your published stays, they will appear here for review.'
              : 'Switch tabs to view bookings in other stages.'
          }
          actionLabel="View my properties"
          onAction={() => navigate('/owner/listings')}
        />
      ) : (
        <ul className="space-y-3">
          {filtered.map((item) => {
            const badge = bookingBadge(item.status);
            const busy = busyId === item.bookingId;
            const showDeclineForm = declineTargetId === item.bookingId;

            return (
              <li
                key={item.bookingId}
                className="space-y-3 rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/owner/listings/${item.propertyId}`}
                        className="font-display text-body-1 font-bold text-earth hover:underline"
                      >
                        {item.propertyName}
                      </Link>
                      <StatusBadge variant={badge.variant} label={badge.label} />
                    </div>
                    <p className="text-caption text-earth/75">
                      {item.unitName} · {item.guestsCount} guest{item.guestsCount === 1 ? '' : 's'} ·{' '}
                      {item.nights} night{item.nights === 1 ? '' : 's'}
                    </p>
                    <p className="text-caption font-medium text-earth">
                      {item.checkInDate} → {item.checkOutDate}
                    </p>
                    <p className="text-micro text-earth/65">
                      Guest: {item.guestEmail ?? item.guestUserId}
                      {item.guestPhone ? ` · ${item.guestPhone}` : ''}
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="font-display text-heading-5 font-bold text-earth">
                      {formatGhsPesewas(item.totalPesewas)}
                    </p>
                    <p className="text-micro text-earth/65">
                      Requested {formatAccraDateTime(item.createdAt)}
                    </p>
                    {item.status === 'AWAITING_PAYMENT' && item.paymentExpiresAt ? (
                      <p className="mt-1 inline-flex items-center gap-1 text-micro font-semibold text-status-warning-fg">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Hold expires {formatAccraDateTime(item.paymentExpiresAt)}
                      </p>
                    ) : null}
                  </div>
                </div>

                {item.guestNote ? (
                  <p className="rounded-xl bg-surface-muted/60 px-3 py-2 text-caption text-earth/85">
                    Guest note: {item.guestNote}
                  </p>
                ) : null}

                {item.decisionReason ? (
                  <p className="rounded-xl bg-surface-muted/40 px-3 py-2 text-micro text-earth/75">
                    Note: {item.decisionReason}
                  </p>
                ) : null}

                {item.status === 'PENDING' && canDecide ? (
                  showDeclineForm ? (
                    <div className="space-y-2 border-t border-border-subtle pt-3">
                      <label className="block text-caption font-semibold text-earth">
                        Reason for declining
                        <input
                          type="text"
                          value={declineReason}
                          onChange={(e) => setDeclineReason(e.target.value)}
                          placeholder="e.g. Room is being refurbished on these dates"
                          className="mt-1.5 w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-caption text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25"
                        />
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDecline(item)}
                          className="inline-flex min-h-touch items-center gap-1.5 rounded-full bg-status-error-fg px-4 text-caption font-semibold text-on-brand disabled:opacity-50"
                        >
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          <span>{busy ? 'Declining…' : 'Confirm decline'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setDeclineTargetId(null);
                            setDeclineReason('');
                          }}
                          className="inline-flex min-h-touch items-center rounded-full border border-border-subtle bg-canvas px-4 text-caption font-semibold text-earth hover:bg-surface-hover"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleAccept(item)}
                        className="inline-flex min-h-touch items-center gap-1.5 rounded-full bg-olive px-4 text-caption font-semibold text-on-brand transition-colors hover:bg-olive-hover disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>{busy ? 'Accepting…' : 'Accept & hold dates'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setDeclineTargetId(item.bookingId);
                          setDeclineReason('');
                          setError(null);
                        }}
                        className="inline-flex min-h-touch items-center gap-1.5 rounded-full border border-status-error-border bg-status-error-bg px-4 text-caption font-semibold text-status-error-fg disabled:opacity-50"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Decline</span>
                      </button>
                    </div>
                  )
                ) : null}

                {item.status === 'AWAITING_PAYMENT' && canCancel ? (
                  <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleCancel(item)}
                      className="inline-flex min-h-touch items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-4 text-caption font-semibold text-earth hover:bg-surface-hover disabled:opacity-50"
                    >
                      <span>{busy ? 'Cancelling…' : 'Cancel hold'}</span>
                    </button>
                  </div>
                ) : null}

                {item.status === 'CONFIRMED' && item.paymentStatus === 'PAID' && canDecide ? (
                  <div className="space-y-2 border-t border-border-subtle pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-micro font-medium text-earth/75">
                        <ShieldCheck className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
                        <span>
                          {todayGhanaDate < item.checkInDate
                            ? `Check-in code available on ${item.checkInDate}`
                            : item.checkinCodeLocked
                              ? 'Previous code locked after 5 wrong attempts — generate a new code.'
                              : 'Once the guest inspects the room, generate a 6-digit check-in code (expires in 15 min).'}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={busy || todayGhanaDate < item.checkInDate}
                        onClick={() => void handleGenerateCheckinCode(item)}
                        className="inline-flex min-h-touch items-center gap-1.5 rounded-full bg-olive px-4 text-caption font-semibold text-on-brand transition-colors hover:bg-olive-hover disabled:opacity-50"
                      >
                        <KeyRound className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {busy
                            ? 'Generating…'
                            : generatedCodes[item.bookingId] || item.checkinCodeExpiresAt
                              ? 'Generate New Code'
                              : 'Get Check-In Code'}
                        </span>
                      </button>
                    </div>

                    {generatedCodes[item.bookingId] ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-olive/30 bg-surface-muted/60 px-3.5 py-2.5">
                        <div className="space-y-0.5">
                          <p className="text-micro font-semibold text-earth/75">
                            Booking Check-In Code (single-use)
                          </p>
                          <p className="font-mono text-heading-4 font-bold tracking-widest text-earth">
                            {generatedCodes[item.bookingId].code}
                          </p>
                          <p className="text-micro text-earth/70">
                            Expires at {formatAccraDateTime(generatedCodes[item.bookingId].expiresAt)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyCheckinCode(generatedCodes[item.bookingId].code)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3 py-1.5 text-micro font-semibold text-earth hover:bg-surface-hover"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy code</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
