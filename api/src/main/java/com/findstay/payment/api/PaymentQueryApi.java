package com.findstay.payment.api;

import java.util.Optional;
import java.util.UUID;

/**
 * Public escrow payment seam consumed by {@code payout} ({@code S3-02}) and reporting modules
 * without touching {@code payment.internal}.
 */
public interface PaymentQueryApi {

    /** Returns the settled escrow amounts for a paid booking, if present. */
    Optional<SettledBookingPayment> findPaidBookingSettlement(UUID bookingId);

    /**
     * Appends an idempotent {@code ESCROW_RELEASE_PAYOUT} debit entry once funds are released
     * to the property owner, bringing the booking's escrow balance down to zero.
     */
    void recordEscrowRelease(UUID bookingId, long netOwnerPayoutPesewas, String payoutReference);
}
