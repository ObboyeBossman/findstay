package com.findstay.search.internal;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Public answer to "which rooms are free?". Deliberately says nothing about why a room is taken. */
record UnitAvailabilityResponse(LocalDate checkIn, LocalDate checkOut, List<Unit> units) {

    record Unit(UUID unitId, boolean available) {
    }
}
