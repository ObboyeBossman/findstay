package com.findstay.search.api;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

/**
 * Rating hook for the search rating filter ({@code FR-30}). Sprint 3 reviews supply an
 * implementation as a Spring bean; until then {@code minRating} has no effect.
 */
public interface ListingRatings {

    /** Average rating (1 to 5) per property. Properties without ratings are absent. */
    Map<UUID, Double> averageRatings(Collection<UUID> propertyIds);
}
