package com.findstay.payment.internal;

import com.findstay.shared.validation.SafeText;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

final class PaymentDtos {

    private PaymentDtos() {
    }

    record CheckoutRequest(
            @NotNull(message = "Booking ID is required")
            UUID bookingId,
            @Size(max = 500, message = "Callback URL is too long")
            @SafeText(message = "Invalid callback URL")
            String callbackUrl
    ) {
    }

    record CheckoutResponse(
            UUID chargeId,
            UUID transactionId,
            UUID bookingId,
            String providerReference,
            String authorizationUrl,
            long amountPesewas,
            String currency,
            boolean stubMode
    ) {
    }

    record LedgerEntryView(
            String entryType,
            String direction,
            long amountPesewas,
            String currency,
            String reference,
            Instant createdAt
    ) {
    }

    record BookingPaymentResponse(
            UUID chargeId,
            UUID bookingId,
            String status,
            long subtotalPesewas,
            long convenienceFeePesewas,
            long commissionPesewas,
            long totalPesewas,
            long escrowHeldPesewas,
            String currency,
            Instant settledAt,
            List<LedgerEntryView> ledgerEntries
    ) {
    }
}
