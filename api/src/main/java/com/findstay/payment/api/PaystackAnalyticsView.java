package com.findstay.payment.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Aggregated Paystack payment and escrow analytics for the Admin Paystack portal.
 * All monetary amounts are integer GHS pesewas.
 */
public record PaystackAnalyticsView(
        long totalGrossCollectedPesewas,
        long totalSubtotalPesewas,
        long totalCommissionPesewas,
        long totalConvenienceFeePesewas,
        long totalEscrowReleasedPesewas,
        long escrowBalanceHeldPesewas,
        long paidChargeCount,
        long openChargeCount,
        long succeededTxCount,
        long failedTxCount,
        List<ChannelBreakdown> byChannel,
        List<RecentTransactionView> recentTransactions
) {
    public record ChannelBreakdown(
            String channel,
            long count,
            long totalPesewas
    ) {
    }

    public record RecentTransactionView(
            UUID id,
            String reference,
            String channel,
            String status,
            long amountPesewas,
            String currency,
            String failureReason,
            Instant verifiedAt,
            Instant createdAt
    ) {
    }
}
