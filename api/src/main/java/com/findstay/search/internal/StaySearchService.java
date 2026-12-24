package com.findstay.search.internal;

import com.findstay.availability.api.AvailabilityGate;
import com.findstay.listing.api.CatalogQuery;
import com.findstay.listing.api.PublicListingProjection;
import com.findstay.search.api.ListingRatings;
import com.findstay.shared.error.ApiError;
import com.findstay.shared.error.AppException;
import com.findstay.shared.time.GhanaTime;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;

/** Runs the active filters over published listings ({@code S2-02}). */
@Service
class StaySearchService {

    private static final long MAX_NIGHTS = 365;

    private final CatalogQuery catalog;
    private final AvailabilityGate availability;
    private final ObjectProvider<ListingRatings> ratings;
    private final Clock clock;

    StaySearchService(
            CatalogQuery catalog,
            AvailabilityGate availability,
            ObjectProvider<ListingRatings> ratings,
            Clock clock
    ) {
        this.catalog = catalog;
        this.availability = availability;
        this.ratings = ratings;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    List<PublicListingProjection> search(StaySearchCriteria criteria, String sort) {
        validate(criteria);
        List<StayCandidate> candidates = catalog.listActiveListings(null, null, null, null).stream()
                .map(listing -> new StayCandidate(listing, catalog::listUnitsForProperty))
                .toList();
        for (StayFilter filter : StayFilters.all(availability, ratings.getIfAvailable())) {
            if (filter.isActive(criteria)) {
                candidates = filter.apply(candidates, criteria);
            }
        }
        List<PublicListingProjection> results = candidates.stream().map(StaySearchService::toResult).toList();
        Comparator<PublicListingProjection> byPrice =
                Comparator.comparingLong(PublicListingProjection::fromPricePesewas);
        return switch (sort == null ? "newest" : sort) {
            case "newest" -> results;
            case "price_asc" -> results.stream().sorted(byPrice).toList();
            case "price_desc" -> results.stream().sorted(byPrice.reversed()).toList();
            default -> throw invalid("sort", "Use newest, price_asc or price_desc.");
        };
    }

    private void validate(StaySearchCriteria c) {
        if ((c.minPricePesewas() != null && c.minPricePesewas() < 0)
                || (c.maxPricePesewas() != null && c.maxPricePesewas() < 0)) {
            throw invalid("minPricePesewas", "Prices cannot be negative.");
        }
        if (c.minPricePesewas() != null && c.maxPricePesewas() != null
                && c.minPricePesewas() > c.maxPricePesewas()) {
            throw invalid("maxPricePesewas", "The maximum price is below the minimum price.");
        }
        if (c.guests() != null && c.guests() < 1) {
            throw invalid("guests", "Guests must be at least 1.");
        }
        if ((c.checkIn() == null) != (c.checkOut() == null)) {
            throw invalid("checkOut", "Choose both a check-in and a check-out date.");
        }
        if (c.checkIn() != null) {
            if (!c.checkOut().isAfter(c.checkIn())) {
                throw invalid("checkOut", "Check-out must be after check-in.");
            }
            if (c.checkIn().isBefore(GhanaTime.dateOf(clock.instant()))) {
                throw invalid("checkIn", "Check-in cannot be in the past.");
            }
            if (ChronoUnit.DAYS.between(c.checkIn(), c.checkOut()) > MAX_NIGHTS) {
                throw invalid("checkOut", "A stay can be at most 365 nights.");
            }
        }
    }

    private static AppException invalid(String field, String message) {
        return AppException.validation(message, List.of(new ApiError.Detail(field, message)));
    }

    private static PublicListingProjection toResult(StayCandidate candidate) {
        PublicListingProjection l = candidate.listing();
        return new PublicListingProjection(
                l.listingId(), l.propertyId(), l.name(), l.description(), l.town(), l.areaName(), l.address(),
                l.latitude(), l.longitude(), l.accommodationTypeCode(), l.amenities(), l.houseRules(),
                l.coverPhotoUrl(), candidate.matchingFromPricePesewas(), l.currency(), l.ownerVerified(),
                l.status(), l.publishedAt());
    }
}
