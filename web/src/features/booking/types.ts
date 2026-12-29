export type BookingStatus =
  | 'PENDING'
  | 'AWAITING_PAYMENT'
  | 'CONFIRMED'
  | 'CHECKED_IN'
  | 'CHECKED_OUT'
  | 'COMPLETED'
  | 'DECLINED'
  | 'CANCELLED'
  | 'EXPIRED';

export interface BookingHistoryItem {
  fromStatus: string | null;
  toStatus: string;
  actorRole: string | null;
  reason: string | null;
  createdAt: string;
}

export interface BookingItem {
  bookingId: string;
  organizationId: string;
  propertyId: string;
  propertyName: string;
  town?: string | null;
  unitId: string;
  unitName: string;
  guestUserId: string;
  guestEmail?: string | null;
  guestPhone?: string | null;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  guestsCount: number;
  nightlyRatePesewas: number;
  subtotalPesewas: number;
  convenienceFeePesewas: number;
  totalPesewas: number;
  currency: string;
  status: BookingStatus | string;
  paymentStatus: string;
  paymentExpiresAt?: string | null;
  guestNote?: string | null;
  decisionReason?: string | null;
  cancelledByRole?: string | null;
  checkedInAt?: string | null;
  checkinCodeExpiresAt?: string | null;
  checkinCodeLocked?: boolean;
  checkedOutAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  history: BookingHistoryItem[];
}

export interface CreateBookingPayload {
  propertyId: string;
  unitId: string;
  checkInDate: string;
  checkOutDate: string;
  guestsCount: number;
  guestNote?: string;
  instantPay?: boolean;
}

export interface CheckinCodeResponse {
  bookingId: string;
  code: string;
  expiresAt: string;
}
