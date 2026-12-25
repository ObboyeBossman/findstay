package com.findstay.search.internal;

import com.findstay.listing.api.PublicListingProjection;
import com.findstay.listing.api.UnitSummaryView;

import java.util.List;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Predicate;

/** A published listing plus the units still matching. Units are loaded only when a filter needs them. */
final class StayCandidate {

    private final PublicListingProjection listing;
    private final Function<UUID, List<UnitSummaryView>> unitLoader;
    private List<UnitSummaryView> units;
    private boolean narrowed;

    StayCandidate(PublicListingProjection listing, Function<UUID, List<UnitSummaryView>> unitLoader) {
        this.listing = listing;
        this.unitLoader = unitLoader;
    }

    PublicListingProjection listing() {
        return listing;
    }

    List<UnitSummaryView> units() {
        if (units == null) {
            units = unitLoader.apply(listing.propertyId());
        }
        return units;
    }

    /** Keeps only units passing {@code test}; false when none remain. */
    boolean keepUnits(Predicate<UnitSummaryView> test) {
        units = units().stream().filter(test).toList();
        narrowed = true;
        return !units.isEmpty();
    }

    /** The "from" price a guest can actually get under the chosen filters. */
    long matchingFromPricePesewas() {
        if (!narrowed) {
            return listing.fromPricePesewas();
        }
        return units.stream()
                .mapToLong(UnitSummaryView::nightlyRatePesewas)
                .filter(rate -> rate > 0)
                .min()
                .orElse(listing.fromPricePesewas());
    }
}
