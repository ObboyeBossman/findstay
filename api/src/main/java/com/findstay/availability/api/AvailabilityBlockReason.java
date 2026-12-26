package com.findstay.availability.api;

/**
 * Reason codes for {@code availability.availability_block} (Extension Seam 1).
 *
 * <p>Sprint 1 persisted {@link #OWNER_BLOCK}; Sprint 2 ({@code V1_24__booking.sql}) widened the
 * database CHECK constraint additively to add {@link #HOLD} and {@link #BOOKING}.
 */
public enum AvailabilityBlockReason {
    OWNER_BLOCK,
    HOLD,
    BOOKING
}
