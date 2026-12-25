package com.findstay.search.internal;

import com.findstay.availability.api.AvailabilityBlockView;
import com.findstay.availability.api.AvailabilityGate;
import com.findstay.listing.api.PublicListingProjection;
import com.findstay.listing.api.UnitSummaryView;
import com.findstay.search.api.ListingRatings;
import com.findstay.testing.Req;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Every combination of the filters, checked against an independently written expectation. */
@Req("S2-02")
class StayFilterMatrixTest {

    private static final LocalDate IN = LocalDate.of(2027, 1, 10);

    private record Unit(UUID id, int guests, long rate, boolean taken) {
    }

    private record Stay(UUID id, String town, String type, List<String> amenities, double rating, List<Unit> units) {
    }

    private static Unit unit(int guests, long rate, boolean taken) {
        return new Unit(UUID.randomUUID(), guests, rate, taken);
    }

    private static final List<Stay> STAYS = List.of(
            new Stay(UUID.randomUUID(), "Accra", "STUDIO", List.of("WIFI"), 4.5,
                    List.of(unit(2, 15_000, false))),
            new Stay(UUID.randomUUID(), "Accra", "SUITE", List.of("WIFI", "PARKING"), 0,
                    List.of(unit(2, 30_000, false), unit(6, 90_000, true))),
            new Stay(UUID.randomUUID(), "Takoradi", "STUDIO", List.of("PARKING"), 3.0,
                    List.of(unit(4, 40_000, true))),
            new Stay(UUID.randomUUID(), "Takoradi", "SUITE", List.of("WIFI", "PARKING"), 5.0,
                    List.of(unit(6, 45_000, false), unit(2, 12_000, true))));

    @Test
    void everyFilterWorksAloneAndCombined() {
        Set<UUID> taken = STAYS.stream().flatMap(s -> s.units().stream())
                .filter(Unit::taken).map(Unit::id).collect(java.util.stream.Collectors.toSet());
        AvailabilityGate gate = gate(taken);
        Map<UUID, Double> averages = STAYS.stream().filter(s -> s.rating() > 0)
                .collect(java.util.stream.Collectors.toMap(Stay::id, Stay::rating));
        ListingRatings ratings = ids -> averages;

        // One bit per filter: 2^8 = 256 combinations.
        for (int mask = 0; mask < 256; mask++) {
            boolean town = (mask & 1) != 0;
            boolean type = (mask & 2) != 0;
            boolean amenity = (mask & 4) != 0;
            boolean guests = (mask & 8) != 0;
            boolean min = (mask & 16) != 0;
            boolean max = (mask & 32) != 0;
            boolean dates = (mask & 64) != 0;
            boolean rating = (mask & 128) != 0;
            StaySearchCriteria criteria = new StaySearchCriteria(
                    town ? "takoradi" : null, type ? "SUITE" : null,
                    min ? 20_000L : null, max ? 50_000L : null,
                    amenity ? List.of("wifi", "PARKING") : null, guests ? 4 : null,
                    dates ? IN : null, dates ? IN.plusDays(2) : null, rating ? 4.0 : null);

            List<UUID> expected = STAYS.stream()
                    .filter(s -> !town || s.town().equals("Takoradi"))
                    .filter(s -> !type || s.type().equals("SUITE"))
                    .filter(s -> !amenity || s.amenities().containsAll(List.of("WIFI", "PARKING")))
                    .filter(s -> !rating || s.rating() >= 4.0)
                    // One and the same unit has to satisfy capacity, price and dates.
                    .filter(s -> !(guests || min || max || dates) || s.units().stream().anyMatch(u ->
                            (!guests || u.guests() >= 4)
                                    && (!min || u.rate() >= 20_000)
                                    && (!max || u.rate() <= 50_000)
                                    && (!dates || !u.taken())))
                    .map(Stay::id)
                    .toList();

            assertThat(run(criteria, gate, ratings)).as("filter mask %s", mask).isEqualTo(expected);
        }
    }

    @Test
    void minimumRatingDoesNothingUntilRatingsExist() {
        StaySearchCriteria criteria =
                new StaySearchCriteria(null, null, null, null, null, null, null, null, 4.0);
        assertThat(run(criteria, gate(Set.of()), null)).hasSize(STAYS.size());
    }

    private static List<UUID> run(StaySearchCriteria criteria, AvailabilityGate gate, ListingRatings ratings) {
        List<StayCandidate> candidates = STAYS.stream()
                .map(s -> new StayCandidate(listing(s), id -> s.units().stream()
                        .map(u -> new UnitSummaryView(
                                u.id(), s.id(), s.id(), "Room", null, u.guests(), 1, u.rate(), "GHS"))
                        .toList()))
                .toList();
        for (StayFilter filter : StayFilters.all(gate, ratings)) {
            if (filter.isActive(criteria)) {
                candidates = filter.apply(candidates, criteria);
            }
        }
        return candidates.stream().map(c -> c.listing().propertyId()).toList();
    }

    private static PublicListingProjection listing(Stay s) {
        return new PublicListingProjection(
                s.id(), s.id(), "Stay", null, s.town(), null, null, null, null, s.type(), s.amenities(),
                null, null, 10_000, "GHS", true, "ACTIVE", Instant.EPOCH);
    }

    private static AvailabilityGate gate(Set<UUID> taken) {
        return new AvailabilityGate() {
            @Override
            public boolean isUnitAvailable(UUID unitId, Instant startAt, Instant endAt) {
                return !taken.contains(unitId);
            }

            @Override
            public List<AvailabilityBlockView> listBlocksInRange(UUID unitId, Instant from, Instant to) {
                return List.of();
            }

            @Override
            public Set<UUID> findBlockedUnitIds(Collection<UUID> ids, Instant startAt, Instant endAt) {
                return ids.stream().filter(taken::contains).collect(java.util.stream.Collectors.toSet());
            }
        };
    }
}
