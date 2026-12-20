package com.findstay.shared.event;

import java.util.UUID;

/** Frozen Sprint 2 event: owner declined a booking request ({@code S2-13}). */
public record BookingDeclined(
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
        String reason
) implements DomainEvent {
}
