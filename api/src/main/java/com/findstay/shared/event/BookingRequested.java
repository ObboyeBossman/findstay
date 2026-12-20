package com.findstay.shared.event;

import java.time.LocalDate;
import java.util.UUID;

/** Frozen Sprint 2 event: guest submitted a booking request ({@code S2-13}). */
public record BookingRequested(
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
        LocalDate checkInDate,
        LocalDate checkOutDate,
        long totalPesewas
) implements DomainEvent {
}
