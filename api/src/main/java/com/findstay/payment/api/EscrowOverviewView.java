package com.findstay.payment.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Platform-wide money flow and escrow ledger overview for the Admin Escrow & Finance page.
 */
public record EscrowOverviewView(
        long totalMoneyInPesewas,
        long totalEscrowHeldPesewas,
        long totalReleasedToHostsPesewas,
        long totalRefundedPesewas,
        long totalPlatformFeesPesewas,
        long heldBookingsCount,
        long releasedBookingsCount,
        long refundedBookingsCount,
        List<EscrowEntryRow> entries
) {
    public record EscrowEntryRow(
            UUID chargeId,
            UUID bookingId,
            String propertyName,
            String bookingStatus,
            String chargeStatus,
            String escrowState,
            long grossPesewas,
            long platformFeePesewas,
            long netHostPesewas,
            long escrowHeldPesewas,
            Instant settledAt,
            Instant createdAt
    ) {
    }
}
