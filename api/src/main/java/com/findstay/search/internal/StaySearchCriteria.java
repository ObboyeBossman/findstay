package com.findstay.search.internal;

import java.time.LocalDate;
import java.util.List;

/** Filters chosen by a guest. A {@code null} or empty value means "no filter". */
record StaySearchCriteria(
        String destination,
        String accommodationType,
        Long minPricePesewas,
        Long maxPricePesewas,
        List<String> amenities,
        Integer guests,
        LocalDate checkIn,
        LocalDate checkOut,
        Double minRating
) {
}
