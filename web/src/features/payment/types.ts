export interface CheckoutResponse {
  chargeId: string;
  transactionId: string;
  bookingId: string;
  providerReference: string;
  authorizationUrl: string;
  amountPesewas: number;
  currency: string;
  stubMode: boolean;
}

export interface LedgerEntryView {
  entryType: string;
  direction: 'CREDIT' | 'DEBIT' | string;
  amountPesewas: number;
  currency: string;
  reference: string;
  createdAt: string;
}

export interface BookingPaymentResponse {
  chargeId: string;
  bookingId: string;
  status: string;
  subtotalPesewas: number;
  convenienceFeePesewas: number;
  commissionPesewas: number;
  totalPesewas: number;
  escrowHeldPesewas: number;
  currency: string;
  settledAt?: string | null;
  ledgerEntries: LedgerEntryView[];
}
