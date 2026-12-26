package com.findstay.booking.internal;

import com.findstay.booking.api.BookingStatus;
import com.findstay.shared.error.AppException;

import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

/**
 * Single source of truth for allowed booking status transitions ({@code S2-07}).
 * Includes {@code CONFIRMED -> CANCELLED} (gated behind {@code findstay.booking.cancel-confirmed-enabled}).
 */
final class BookingStateMachine {

    private static final Map<BookingStatus, Set<BookingStatus>> TRANSITIONS;

    static {
        Map<BookingStatus, Set<BookingStatus>> map = new EnumMap<>(BookingStatus.class);
        map.put(BookingStatus.PENDING, EnumSet.of(
                BookingStatus.AWAITING_PAYMENT,
                BookingStatus.DECLINED,
                BookingStatus.CANCELLED,
                BookingStatus.EXPIRED
        ));
        map.put(BookingStatus.AWAITING_PAYMENT, EnumSet.of(
                BookingStatus.CONFIRMED,
                BookingStatus.CANCELLED,
                BookingStatus.EXPIRED
        ));
        map.put(BookingStatus.CONFIRMED, EnumSet.of(
                BookingStatus.CHECKED_IN,
                BookingStatus.CANCELLED
        ));
        map.put(BookingStatus.CHECKED_IN, EnumSet.of(BookingStatus.CHECKED_OUT));
        map.put(BookingStatus.CHECKED_OUT, EnumSet.of(BookingStatus.COMPLETED));
        map.put(BookingStatus.COMPLETED, EnumSet.noneOf(BookingStatus.class));
        map.put(BookingStatus.DECLINED, EnumSet.noneOf(BookingStatus.class));
        map.put(BookingStatus.CANCELLED, EnumSet.noneOf(BookingStatus.class));
        map.put(BookingStatus.EXPIRED, EnumSet.noneOf(BookingStatus.class));
        TRANSITIONS = Map.copyOf(map);
    }

    private BookingStateMachine() {
    }

    static boolean canTransition(BookingStatus from, BookingStatus to) {
        if (from == null || to == null) return false;
        return TRANSITIONS.getOrDefault(from, Set.of()).contains(to);
    }

    static void requireTransition(BookingStatus from, BookingStatus to) {
        if (!canTransition(from, to)) {
            throw AppException.conflict("Cannot transition booking from " + from + " to " + to);
        }
    }
}
