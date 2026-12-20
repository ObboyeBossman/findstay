package com.findstay.shared.event;

import java.util.UUID;

/** Frozen Sprint 2 event: booking cancelled by guest, owner, or admin ({@code S2-13}). */
public record BookingCancelled(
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
        String cancelledByRole,
        String reason
) implements DomainEvent {
}
