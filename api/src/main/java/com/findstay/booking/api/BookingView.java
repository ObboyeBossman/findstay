package com.findstay.booking.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Public read projection of a booking exposed across modules ({@code S2-05}–{@code S2-08}). */
public record BookingView(
        UUID bookingId,
        UUID organizationId,
        UUID propertyId,
        String propertyName,
        String town,
        UUID unitId,
        String unitName,
        UUID guestUserId,
        UUID ownerUserId,
        LocalDate checkInDate,
        LocalDate checkOutDate,
        int nights,
        int guestsCount,
        long nightlyRatePesewas,
        long subtotalPesewas,
        long convenienceFeePesewas,
        long totalPesewas,
        String currency,
        BookingStatus status,
        String paymentStatus,
        Instant paymentExpiresAt,
        Instant checkedOutAt,
        Instant completedAt,
        Instant createdAt
) {
}
