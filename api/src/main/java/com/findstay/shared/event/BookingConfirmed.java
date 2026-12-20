package com.findstay.shared.event;

import java.util.UUID;

/** Frozen Sprint 2 event: booking confirmed after payment ({@code S2-13}). */
public record BookingConfirmed(
        EventMeta meta,
        UUID bookingId,
        UUID propertyId,
        String propertyName,
        UUID guestUserId,
        UUID ownerUserId,
        String guestEmail,
        String guestPhone,
        String ownerEmail,
        String ownerPhone,
        long totalPesewas
) implements DomainEvent {
}
