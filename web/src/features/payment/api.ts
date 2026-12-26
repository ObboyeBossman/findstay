import { apiFetch } from '../../lib/api';
import type { BookingPaymentResponse, CheckoutResponse } from './types';

export function initializePaymentCheckout(
  accessToken: string,
  bookingId: string,
  callbackUrl?: string,
): Promise<CheckoutResponse> {
  return apiFetch<CheckoutResponse>('/payments/checkout', {
    method: 'POST',
    accessToken,
    body: JSON.stringify(callbackUrl ? { bookingId, callbackUrl } : { bookingId }),
  });
}

export function verifyPaymentTransaction(
  accessToken: string,
  reference: string,
): Promise<BookingPaymentResponse> {
  return apiFetch<BookingPaymentResponse>(
    `/payments/verify/${encodeURIComponent(reference)}`,
    {
      method: 'POST',
      accessToken,
    },
  );
}

export function fetchBookingPayment(
  accessToken: string,
  bookingId: string,
): Promise<BookingPaymentResponse> {
  return apiFetch<BookingPaymentResponse>(
    `/bookings/${encodeURIComponent(bookingId)}/payment`,
    { accessToken },
  );
}
