import { apiFetch } from '../../lib/api';

export interface OwnerPayoutItem {
  id: string;
  bookingId: string;
  propertyId: string;
  propertyName: string;
  grossAmountPesewas: number;
  platformFeePesewas: number;
  netAmountPesewas: number;
  currency: string;
  status: 'SCHEDULED' | 'PROCESSING' | 'PAID' | 'FAILED' | string;
  transferReference: string | null;
  paystackTransferCode: string | null;
  failureReason: string | null;
  attempts: number;
  scheduledFor: string;
  settledAt: string | null;
  createdAt: string;
}

export async function fetchOwnerPayouts(accessToken: string): Promise<OwnerPayoutItem[]> {
  return apiFetch<OwnerPayoutItem[]>('/owner/payouts', { accessToken });
}
