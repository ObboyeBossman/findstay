package com.findstay.booking.internal;

import com.findstay.shared.validation.SafeText;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

final class BookingDtos {

    private BookingDtos() {
    }

    record CreateBookingRequest(
            @NotNull(message = "Property ID is required")
            UUID propertyId,
            @NotNull(message = "Unit ID is required")
            UUID unitId,
            @NotNull(message = "Check-in date is required")
            LocalDate checkInDate,
            @NotNull(message = "Check-out date is required")
            LocalDate checkOutDate,
            @Min(value = 1, message = "At least 1 guest is required")
            int guestsCount,
            @Size(max = 1000, message = "Note must be at most 1000 characters")
            @SafeText(message = "Note cannot contain < or > characters or control characters")
            String guestNote,
            Boolean instantPay
    ) {
    }

    record BookingDecisionRequest(
            @Size(max = 500, message = "Reason must be at most 500 characters")
            @SafeText(message = "Reason cannot contain < or > characters or control characters")
            String reason
    ) {
    }

    record CheckinQrRequest(
            @NotBlank(message = "Manager QR code is required")
            @Size(max = 120, message = "QR code is too long")
            @SafeText(message = "QR code contains invalid characters")
            String qrToken
    ) {
    }

    record CheckinCodeRequest(
            @NotBlank(message = "Check-in code is required")
            @Pattern(regexp = "\\d{6}", message = "Enter the 6-digit check-in code")
            String code
    ) {
    }

    record CheckinCodeResponse(
            UUID bookingId,
            String code,
            Instant expiresAt
    ) {
    }

    record BookingHistoryItem(
            String fromStatus,
            String toStatus,
            String actorRole,
            String reason,
            Instant createdAt
    ) {
    }

    /**
     * Booking payload compatible with {@code GuestBookingHistorySection} ({@code /api/v1/me/bookings})
     * and the Owner Bookings dashboard ({@code /api/v1/owner/bookings}).
     */
    record BookingResponse(
            UUID bookingId,
            UUID organizationId,
            UUID propertyId,
            String propertyName,
            String town,
            UUID unitId,
            String unitName,
            UUID guestUserId,
            String guestEmail,
            String guestPhone,
            LocalDate checkInDate,
            LocalDate checkOutDate,
            int nights,
            int guestsCount,
            long nightlyRatePesewas,
            long subtotalPesewas,
            long convenienceFeePesewas,
            long totalPesewas,
            String currency,
            String status,
            String paymentStatus,
            Instant paymentExpiresAt,
            String guestNote,
            String decisionReason,
            String cancelledByRole,
            Instant checkedInAt,
            Instant checkinCodeExpiresAt,
            boolean checkinCodeLocked,
            Instant checkedOutAt,
            Instant completedAt,
            Instant createdAt,
            List<BookingHistoryItem> history
    ) {
    }
}
