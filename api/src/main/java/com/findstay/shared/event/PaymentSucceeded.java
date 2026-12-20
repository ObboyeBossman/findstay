package com.findstay.shared.event;

import java.util.UUID;

/** Frozen Sprint 2 event: payment succeeded ({@code S2-13}). */
public record PaymentSucceeded(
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
        String providerReference
) implements DomainEvent {
}
