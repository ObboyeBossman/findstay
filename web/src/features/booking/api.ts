import { apiFetch } from '../../lib/api';
import type { BookingItem, CheckinCodeResponse, CreateBookingPayload } from './types';

export function createBookingRequest(
  accessToken: string,
  payload: CreateBookingPayload,
): Promise<BookingItem> {
  return apiFetch<BookingItem>('/bookings', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function fetchGuestBookings(accessToken: string): Promise<BookingItem[]> {
  return apiFetch<BookingItem[]>('/me/bookings', { accessToken });
}

export function cancelGuestBooking(
  accessToken: string,
  bookingId: string,
  reason?: string,
): Promise<BookingItem> {
  return apiFetch<BookingItem>(`/bookings/${encodeURIComponent(bookingId)}/cancel`, {
    method: 'POST',
    accessToken,
    body: JSON.stringify(reason ? { reason } : {}),
  });
}

export function fetchOwnerBookings(accessToken: string): Promise<BookingItem[]> {
  return apiFetch<BookingItem[]>('/owner/bookings', { accessToken });
}

export function acceptOwnerBooking(
  accessToken: string,
  bookingId: string,
  reason?: string,
): Promise<BookingItem> {
  return apiFetch<BookingItem>(`/owner/bookings/${encodeURIComponent(bookingId)}/accept`, {
    method: 'POST',
    accessToken,
    body: JSON.stringify(reason ? { reason } : {}),
  });
}

export function declineOwnerBooking(
  accessToken: string,
  bookingId: string,
  reason: string,
): Promise<BookingItem> {
  return apiFetch<BookingItem>(`/owner/bookings/${encodeURIComponent(bookingId)}/decline`, {
    method: 'POST',
    accessToken,
    body: JSON.stringify({ reason }),
  });
}

export function cancelOwnerBooking(
  accessToken: string,
  bookingId: string,
  reason?: string,
): Promise<BookingItem> {
  return apiFetch<BookingItem>(`/owner/bookings/${encodeURIComponent(bookingId)}/cancel`, {
    method: 'POST',
    accessToken,
    body: JSON.stringify(reason ? { reason } : {}),
  });
}

export function generateBookingCheckinCode(
  accessToken: string,
  bookingId: string,
): Promise<CheckinCodeResponse> {
  return apiFetch<CheckinCodeResponse>(
    `/owner/bookings/${encodeURIComponent(bookingId)}/checkin-code`,
    {
      method: 'POST',
      accessToken,
    },
  );
}

export function checkInBookingWithCode(
  accessToken: string,
  bookingId: string,
  code: string,
): Promise<BookingItem> {
  return apiFetch<BookingItem>(`/bookings/${encodeURIComponent(bookingId)}/checkin-code`, {
    method: 'POST',
    accessToken,
    body: JSON.stringify({ code }),
  });
}

export function refundBookingOnInspection(
  accessToken: string,
  bookingId: string,
  reason: string,
): Promise<BookingItem> {
  return apiFetch<BookingItem>(`/bookings/${encodeURIComponent(bookingId)}/refund`, {
    method: 'POST',
    accessToken,
    body: JSON.stringify({ reason }),
  });
}
