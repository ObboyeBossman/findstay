import type { VerificationCaseView, VerificationDocumentType } from '../verification';
import type { MediaAssetSummary } from '../media';
import type { AuditLogEntry } from '../audit';

export type ReviewEntityKind = 'VERIFICATION' | 'LISTING';
export type ReviewDecisionType = 'APPROVE' | 'REQUEST_CORRECTIONS' | 'REJECT';
export type ReviewQueueStatusTab = 'PENDING' | 'LIVE' | 'DECIDED' | 'ALL';

export interface ReviewQueueItem {
  id: string;
  kind: ReviewEntityKind;
  organizationId: string;
  organizationName: string;
  title: string;
  subtitle: string;
  status: string;
  updatedAt: string | null;
}

export interface ListingReviewItem {
  propertyId: string;
  organizationId: string;
  name: string;
  description: string | null;
  town: string;
  areaName: string | null;
  address: string | null;
  accommodationTypeCode: string | null;
  houseRules: string | null;
  status: string;
  unitCount: number;
  fromPricePesewas: number | null;
  photoCount: number;
  coverPhotoUrl: string | null;
  updatedAt: string;
}

export interface ReviewUnitSummary {
  unitId: string;
  propertyId: string;
  organizationId: string;
  name: string;
  category: string | null;
  maxGuests: number;
  quantity: number;
  nightlyRatePesewas: number;
  currency: string;
}

export interface ReviewDecisionRecord {
  id: string;
  entityKind: ReviewEntityKind;
  entityId: string;
  decision: ReviewDecisionType;
  reason: string | null;
  corrections: string[];
  decidedByUserId: string;
  decidedAt: string;
}

export interface ReviewDetailResponse {
  id: string;
  kind: ReviewEntityKind;
  organizationId: string;
  organizationName: string;
  status: string;
  verificationCase: VerificationCaseView | null;
  listing: ListingReviewItem | null;
  units: ReviewUnitSummary[];
  listingPhotos: MediaAssetSummary[];
  decisions: ReviewDecisionRecord[];
}

export interface ReviewDecisionPayload {
  decision: ReviewDecisionType;
  reason: string;
  corrections?: string[];
  rejectedDocumentTypes?: VerificationDocumentType[];
}

export interface AdminDashboardResponse {
  pendingVerificationsCount: number;
  pendingListingsCount: number;
  publishedListingsCount: number;
  suspendedListingsCount: number;
  totalUsersCount: number;
  activeUsersCount: number;
  suspendedUsersCount: number;
  recentActivity: AuditLogEntry[];
}

export interface AdminUserItem {
  id: string;
  email: string;
  displayName: string;
  phone: string | null;
  roleCode: string;
  status: 'ACTIVE' | 'SUSPENDED' | string;
  suspendedAt: string | null;
  suspensionReason: string | null;
  createdAt: string;
}

export interface AdminUserPageResponse {
  items: AdminUserItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface CreateAdminUserPayload {
  email: string;
  displayName: string;
  phone?: string;
  role: 'GUEST' | 'OWNER' | 'ADMIN';
}

export interface PlatformSettingItem {
  key: string;
  value: string;
  description: string | null;
  isFeatureFlag: boolean;
  updatedByUserId: string | null;
  updatedAt: string;
}

export interface PaystackAdminConfigView {
  mode: 'TEST' | 'LIVE' | string;
  liveConfigured: boolean;
  source: 'DATABASE' | 'ENV' | 'UNCONFIGURED' | string;
  publicKey: string | null;
  secretKeyConfigured: boolean;
  secretKeyHint: string | null;
  webhookSecretConfigured: boolean;
  webhookSecretHint: string | null;
  updatedAt: string | null;
}

export interface PaystackChannelBreakdown {
  channel: string;
  count: number;
  totalPesewas: number;
}

export interface PaystackRecentTransaction {
  id: string;
  reference: string;
  channel: string;
  status: 'INITIALIZED' | 'SUCCEEDED' | 'FAILED' | 'ABANDONED' | string;
  amountPesewas: number;
  currency: string;
  failureReason: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface PaystackAnalyticsView {
  totalGrossCollectedPesewas: number;
  totalSubtotalPesewas: number;
  totalCommissionPesewas: number;
  totalConvenienceFeePesewas: number;
  totalEscrowReleasedPesewas: number;
  escrowBalanceHeldPesewas: number;
  paidChargeCount: number;
  openChargeCount: number;
  succeededTxCount: number;
  failedTxCount: number;
  byChannel: PaystackChannelBreakdown[];
  recentTransactions: PaystackRecentTransaction[];
}

export interface AdminPaystackOverviewResponse {
  config: PaystackAdminConfigView;
  analytics: PaystackAnalyticsView;
}

export interface UpdatePaystackConfigPayload {
  mode: 'TEST' | 'LIVE';
  publicKey?: string;
  secretKey?: string;
  webhookSecret?: string;
}

export interface EscrowEntryRow {
  chargeId: string;
  bookingId: string | null;
  propertyName: string;
  bookingStatus: string;
  chargeStatus: string;
  escrowState: 'HELD' | 'RELEASED' | 'REFUNDED' | 'OPEN' | 'CANCELLED' | string;
  grossPesewas: number;
  platformFeePesewas: number;
  netHostPesewas: number;
  escrowHeldPesewas: number;
  settledAt: string | null;
  createdAt: string;
}

export interface EscrowOverviewView {
  totalMoneyInPesewas: number;
  totalEscrowHeldPesewas: number;
  totalReleasedToHostsPesewas: number;
  totalRefundedPesewas: number;
  totalPlatformFeesPesewas: number;
  heldBookingsCount: number;
  releasedBookingsCount: number;
  refundedBookingsCount: number;
  entries: EscrowEntryRow[];
}
