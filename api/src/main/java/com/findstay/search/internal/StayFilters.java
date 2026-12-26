package com.findstay.search.internal;

import com.findstay.availability.api.AvailabilityGate;
import com.findstay.listing.api.UnitSummaryView;
import com.findstay.search.api.ListingRatings;
import com.findstay.shared.time.GhanaTime;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

/** The filter providers, one per filter ({@code FR-25} to {@code FR-30}). */
final class StayFilters {

    private StayFilters() {
    }

    /** All providers, cheapest first: listing fields, then units, then availability. */
    static List<StayFilter> all(AvailabilityGate availability, ListingRatings ratings) {
        return List.of(
                new Destination(),
                new AccommodationType(),
                new Amenities(),
                new Capacity(),
                new PriceRange(),
                new StayDates(availability),
                new Rating(ratings));
    }

    static final class Destination implements StayFilter {
        @Override
        public boolean isActive(StaySearchCriteria criteria) {
            return criteria.destination() != null && !criteria.destination().isBlank();
        }

        @Override
        public List<StayCandidate> apply(List<StayCandidate> candidates, StaySearchCriteria criteria) {
            String wanted = criteria.destination().trim().toLowerCase(Locale.ROOT);
            return candidates.stream()
                    .filter(c -> Stream.of(
                                    c.listing().name(),
                                    c.listing().town(),
                                    c.listing().areaName(),
                                    c.listing().address())
                            .anyMatch(v -> v != null && v.toLowerCase(Locale.ROOT).contains(wanted)))
                    .toList();
        }
    }

    static final class AccommodationType implements StayFilter {
        @Override
        public boolean isActive(StaySearchCriteria criteria) {
            return criteria.accommodationType() != null && !criteria.accommodationType().isBlank();
        }

        @Override
        public List<StayCandidate> apply(List<StayCandidate> candidates, StaySearchCriteria criteria) {
            String wanted = criteria.accommodationType().trim();
            return candidates.stream()
                    .filter(c -> wanted.equalsIgnoreCase(c.listing().accommodationTypeCode()))
                    .toList();
        }
    }

    /** A stay must offer every selected amenity. */
    static final class Amenities implements StayFilter {
        @Override
        public boolean isActive(StaySearchCriteria criteria) {
            return criteria.amenities() != null && !criteria.amenities().isEmpty();
        }

        @Override
        public List<StayCandidate> apply(List<StayCandidate> candidates, StaySearchCriteria criteria) {
            List<String> wanted = criteria.amenities().stream()
                    .map(code -> code.trim().toUpperCase(Locale.ROOT))
                    .toList();
            return candidates.stream()
                    .filter(c -> c.listing().amenities() != null && c.listing().amenities().containsAll(wanted))
                    .toList();
        }
    }

    static final class Capacity implements StayFilter {
        @Override
        public boolean isActive(StaySearchCriteria criteria) {
            return criteria.guests() != null;
        }

        @Override
        public List<StayCandidate> apply(List<StayCandidate> candidates, StaySearchCriteria criteria) {
            return candidates.stream()
                    .filter(c -> c.keepUnits(unit -> unit.maxGuests() >= criteria.guests()))
                    .toList();
        }
    }

    static final class PriceRange implements StayFilter {
        @Override
        public boolean isActive(StaySearchCriteria criteria) {
            return criteria.minPricePesewas() != null || criteria.maxPricePesewas() != null;
        }

        @Override
        public List<StayCandidate> apply(List<StayCandidate> candidates, StaySearchCriteria criteria) {
            Long min = criteria.minPricePesewas();
            Long max = criteria.maxPricePesewas();
            return candidates.stream()
                    .filter(c -> c.keepUnits(unit -> unit.nightlyRatePesewas() > 0
                            && (min == null || unit.nightlyRatePesewas() >= min)
                            && (max == null || unit.nightlyRatePesewas() <= max)))
                    .toList();
        }
    }

    /** Excludes units the {@link AvailabilityGate} reports as taken for any night of the stay. */
    static final class StayDates implements StayFilter {
        private final AvailabilityGate availability;

        StayDates(AvailabilityGate availability) {
            this.availability = availability;
        }

        @Override
        public boolean isActive(StaySearchCriteria criteria) {
            return criteria.checkIn() != null && criteria.checkOut() != null;
        }

        @Override
        public List<StayCandidate> apply(List<StayCandidate> candidates, StaySearchCriteria criteria) {
            List<UUID> unitIds = candidates.stream()
                    .flatMap(c -> c.units().stream())
                    .map(UnitSummaryView::unitId)
                    .toList();
            if (unitIds.isEmpty()) {
                return List.of();
            }
            Set<UUID> blocked = availability.findBlockedUnitIds(
                    unitIds,
                    GhanaTime.startOfDay(criteria.checkIn()),
                    GhanaTime.startOfDay(criteria.checkOut()));
            return candidates.stream()
                    .filter(c -> c.keepUnits(unit -> !blocked.contains(unit.unitId())))
                    .toList();
        }
    }

    /** Inactive until a {@link ListingRatings} bean exists; then unrated stays are excluded. */
    static final class Rating implements StayFilter {
        private final ListingRatings ratings;

        Rating(ListingRatings ratings) {
            this.ratings = ratings;
        }

        @Override
        public boolean isActive(StaySearchCriteria criteria) {
            return ratings != null && criteria.minRating() != null;
        }

        @Override
        public List<StayCandidate> apply(List<StayCandidate> candidates, StaySearchCriteria criteria) {
            Map<UUID, Double> averages = ratings.averageRatings(
                    candidates.stream().map(c -> c.listing().propertyId()).toList());
            return candidates.stream()
                    .filter(c -> averages.getOrDefault(c.listing().propertyId(), 0.0) >= criteria.minRating())
                    .toList();
        }
    }
}
