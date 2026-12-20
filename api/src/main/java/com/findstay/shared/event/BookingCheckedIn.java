package com.findstay.shared.event;

import java.util.UUID;

/** Frozen Sprint 2 event: guest checked in ({@code S2-13}). */
public record BookingCheckedIn(
        EventMeta meta,
        UUID bookingId,
        UUID propertyId,
        String propertyName,
        UUID guestUserId,
        UUID ownerUserId,
        String guestEmail,
        String guestPhone,
        String ownerEmail,
        String ownerPhone
) implements DomainEvent {
}
