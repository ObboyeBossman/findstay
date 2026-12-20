package com.findstay.shared.event;

import java.util.UUID;

/** Frozen Sprint 2 event: payment failed ({@code S2-13}). */
public record PaymentFailed(
        EventMeta meta,
        UUID paymentId,
        UUID bookingId,
        UUID propertyId,
        String propertyName,
        UUID guestUserId,
        UUID ownerUserId,
        String guestEmail,
        String guestPhone,
        String ownerEmail,
        String ownerPhone,
        long amountPesewas,
        String failureReason
) implements DomainEvent {
}
