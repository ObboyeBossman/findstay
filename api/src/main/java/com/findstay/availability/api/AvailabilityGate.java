package com.findstay.availability.api;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Extension Seam 1 — Availability Gate ({@code docs/rules/module-boundaries.md}, {@code S1-14-T3}).
 *
 * <p>Allows Sprint 2 {@code search} and {@code booking} modules to check unit availability without
 * touching {@code availability.internal}.
 */
public interface AvailabilityGate {

    /**
     * Returns {@code true} when {@code unitId} has no overlapping availability blocks in the
     * half-open UTC interval {@code [startAt, endAt)}.
     */
    boolean isUnitAvailable(UUID unitId, Instant startAt, Instant endAt);

    /**
     * Lists all availability blocks on {@code unitId} overlapping {@code [rangeStart, rangeEnd)}.
     */
    List<AvailabilityBlockView> listBlocksInRange(UUID unitId, Instant rangeStart, Instant rangeEnd);

    /**
     * Returns the subset of {@code unitIds} that have at least one overlapping block in
     * {@code [startAt, endAt)}.
     */
    Set<UUID> findBlockedUnitIds(Collection<UUID> unitIds, Instant startAt, Instant endAt);

    /**
     * Places a {@code HOLD} or {@code BOOKING} block on {@code unitId} backed by the PostgreSQL
     * GiST exclusion constraint ({@code S2-08}). Throws {@code 409 CONFLICT} on overlap.
     */
    default AvailabilityBlockView placeBookingBlock(
            UUID unitId,
            Instant startAt,
            Instant endAt,
            AvailabilityBlockReason reason,
            UUID actorUserId
    ) {
        throw new UnsupportedOperationException("Booking blocks not supported by this AvailabilityGate");
    }

    /** Promotes an existing {@code HOLD} block to {@code BOOKING} once payment is verified. */
    default void promoteHoldToBooking(UUID blockId) {
        throw new UnsupportedOperationException("Hold promotion not supported by this AvailabilityGate");
    }

    /** Releases a {@code HOLD} or {@code BOOKING} block idempotently (never deletes {@code OWNER_BLOCK}). */
    default void releaseBookingBlock(UUID blockId) {
        throw new UnsupportedOperationException("Booking block release not supported by this AvailabilityGate");
    }
}
