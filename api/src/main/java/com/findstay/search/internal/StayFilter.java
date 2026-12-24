package com.findstay.search.internal;

import java.util.List;

/**
 * One search filter. Unit-level filters narrow each candidate's units in turn, so capacity, price
 * and dates must all be satisfied by the same unit.
 */
interface StayFilter {

    boolean isActive(StaySearchCriteria criteria);

    List<StayCandidate> apply(List<StayCandidate> candidates, StaySearchCriteria criteria);
}
