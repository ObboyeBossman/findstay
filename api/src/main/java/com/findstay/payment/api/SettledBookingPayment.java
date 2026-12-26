package com.findstay.payment.api;

import java.util.UUID;

/**
 * Settled escrow amounts for a completed booking, read by {@code payout} ({@code S3-02})
 * without accessing {@code payment.internal}.
 */
public record SettledBookingPayment(
        UUID chargeId,
        UUID bookingId,
        UUID organizationId,
        UUID propertyId,
        long grossAmountPesewas,
        long commissionPesewas,
        long convenienceFeePesewas,
        long netOwnerPayoutPesewas,
        long escrowHeldPesewas,
        String currency
) {
}
