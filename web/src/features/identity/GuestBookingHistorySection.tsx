import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarCheck2, Camera, ShieldCheck, X } from '../../components/icons';
import { StatusBadge, type StatusBadgeVariant } from '../../components/StatusBadge';
import { InlineError, useToast } from '../../components/ui';
import { ApiClientError, apiFetch } from '../../lib/api';
import { getSafeErrorMessage } from '../../lib/errorMessages';
import { invalidateCache } from '../../lib/resourceCache';
import {
  cancelGuestBooking,
  checkInBookingWithQr,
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
function extractQrToken(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      const tokenParam = parsed.searchParams.get('token');
      if (tokenParam && tokenParam.trim()) {
        return tokenParam.trim();
      }
    } catch {
      // Fall back to raw value
    }
  }
  return trimmed;
}

export const GuestBookingHistorySection: React.FC<GuestBookingHistorySectionProps> = ({
  accessToken,
}) => {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [bookings, setBookings] = useState<GuestBookingHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<BookingFilter>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [qrTarget, setQrTarget] = useState<GuestBookingHistoryItem | null>(null);
  const [qrInput, setQrInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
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

  useEffect(() => {
    const urlToken = searchParams.get('token')?.trim();
    if (!urlToken || bookings.length === 0 || qrTarget) return;
    const eligible = bookings.filter((b) => b.status.toUpperCase() === 'CONFIRMED');
    if (eligible.length === 1) {
      setQrTarget(eligible[0]);
      setQrInput(urlToken);
      const next = new URLSearchParams(searchParams);
      next.delete('token');
      setSearchParams(next, { replace: true });
    }
  }, [bookings, qrTarget, searchParams, setSearchParams]);

  useEffect(() => {
    if (!cameraActive) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: number | undefined;

    const startCamera = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera access is not supported in this browser. Enter the manager code below.');
        setCameraActive(false);
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts?: { formats?: string[] }) => {
              detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
            };
          }
        ).BarcodeDetector;

        if (!BarcodeDetectorCtor) {
          setCameraError('Live QR scanning is not supported on this browser; type or paste the code below.');
          return;
        }
        const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
        timer = window.setInterval(async () => {
          if (cancelled || !videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const raw = codes.find((c) => c.rawValue)?.rawValue?.trim();
            if (raw) {
              setQrInput(extractQrToken(raw));
              setCameraActive(false);
            }
          } catch {
            // Ignore frame decode errors
          }
        }, 400);
      } catch {
        setCameraError('Unable to access camera. Enter or paste the manager QR code below.');
        setCameraActive(false);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearInterval(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [cameraActive]);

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
                      Held in escrow — inspect room on arrival, then scan manager&apos;s QR code or request a refund.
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
                        setQrTarget(item);
                        setQrInput('');
                        setCameraError(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-olive px-3.5 py-1 text-micro font-semibold text-on-brand hover:bg-olive-hover disabled:opacity-50"
                    >
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Scan QR to Check In</span>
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

      {/* Manager QR Scan / Check-In Modal */}
      {qrTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Scan manager check-in QR code"
          className="fixed inset-0 z-overlay flex items-center justify-center bg-earth/60 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-body-1 font-bold text-earth">
                  Confirm Room &amp; Check In
                </h3>
                <p className="mt-0.5 text-caption text-earth/75">
                  Scan the manager&apos;s QR code at {qrTarget.propertyName} to complete check-in
                  and release escrow payment.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close check-in dialog"
                onClick={() => {
                  setCameraActive(false);
                  setQrTarget(null);
                }}
                className="rounded-full p-1 text-earth/70 hover:bg-surface-hover"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {cameraActive ? (
              <div className="space-y-2">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="aspect-video w-full rounded-xl border border-border-subtle bg-earth object-cover"
                />
                <p className="text-center text-micro text-earth/70">
                  Point your camera at the manager&apos;s FindStay QR code…
                </p>
              </div>
            ) : null}

            {cameraError ? <p className="text-caption text-status-error-fg">{cameraError}</p> : null}

            <div className="space-y-2">
              <label className="block text-caption font-semibold text-earth">
                Manager QR Code
                <input
                  type="text"
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder="e.g. FS-CHK-A1B2C3D4E5F6"
                  className="mt-1 w-full rounded-xl border border-border-subtle bg-surface-card px-3 py-2 font-mono text-caption text-earth focus:border-olive focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setCameraError(null);
                  setCameraActive((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-3.5 py-2 text-caption font-semibold text-earth hover:bg-surface-hover"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>{cameraActive ? 'Stop camera' : 'Use camera'}</span>
              </button>

              <button
                type="button"
                disabled={busyId !== null || !qrInput.trim()}
                onClick={async () => {
                  if (!accessToken || !qrTarget) return;
                  setBusyId(qrTarget.bookingId);
                  try {
                    await checkInBookingWithQr(
                      accessToken,
                      qrTarget.bookingId,
                      extractQrToken(qrInput),
                    );
                    setCameraActive(false);
                    setQrTarget(null);
                    invalidateCache('owner:bookings:');
                    showToast({
                      variant: 'success',
                      title: 'Checked in!',
                      message: 'Room confirmed and escrow payment released to the host.',
                    });
                    await loadBookings();
                  } catch (err) {
                    showToast({
                      variant: 'error',
                      title: 'Check-in failed',
                      message: getSafeErrorMessage(err, 'Invalid manager QR code.'),
                    });
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="rounded-full bg-olive px-4 py-2 text-caption font-semibold text-on-brand hover:bg-olive-hover disabled:opacity-50"
              >
                {busyId === qrTarget.bookingId ? 'Verifying…' : 'Confirm Check-In'}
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
