package com.findstay.booking.api;

import java.util.Optional;
import java.util.UUID;

/**
 * Public booking seam consumed by payments ({@code S2-09}–{@code S2-11}), payouts ({@code S3-02}),
 * and reviews without touching {@code booking.internal}.
 */
public interface BookingApi {

    Optional<BookingView> findById(UUID bookingId);

    /** Confirms an {@code AWAITING_PAYMENT} booking after verified payment settlement. */
    BookingView confirmPaidBooking(UUID bookingId, UUID actorUserId);
}
