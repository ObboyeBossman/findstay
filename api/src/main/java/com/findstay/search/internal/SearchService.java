package com.findstay.search.internal;

import com.findstay.availability.api.AvailabilityGate;
import com.findstay.listing.api.CatalogQuery;
import com.findstay.listing.api.PublicListingProjection;
import com.findstay.listing.api.UnitSummaryView;
import com.findstay.search.api.SearchListingProjection;
import com.findstay.search.api.SearchPage;
import com.findstay.shared.error.AppException;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
class SearchService {

    private final CatalogQuery catalogQuery;
    private final AvailabilityGate availabilityGate;

    SearchService(CatalogQuery catalogQuery, AvailabilityGate availabilityGate) {
        this.catalogQuery = catalogQuery;
        this.availabilityGate = availabilityGate;
    }

    SearchPage search(String q, String town, String area, String type,
                      Long minPesewas, Long maxPesewas, String campus,
                      Double latitude, Double longitude, Double maxDistanceKm,
                      String sort, Instant checkIn, Instant checkOut,
                      int page, int size) {
        String effectiveSort = normalizeSort(sort);
        if (page < 0) throw AppException.validation("page must be zero or greater", List.of());
        if (size < 1 || size > 100) {
            throw AppException.validation("size must be between 1 and 100", List.of());
        }
        if ((checkIn == null) != (checkOut == null)) {
            throw AppException.validation("checkIn and checkOut must be supplied together", List.of());
        }
        if (checkIn != null && !checkOut.isAfter(checkIn)) {
            throw AppException.validation("checkOut must be after checkIn", List.of());
        }
        if ((latitude == null) != (longitude == null)) {
            throw AppException.validation("latitude and longitude must be supplied together", List.of());
        }
        if (latitude != null && (!Double.isFinite(latitude) || latitude < -90 || latitude > 90
                || !Double.isFinite(longitude) || longitude < -180 || longitude > 180)) {
            throw AppException.validation("latitude and longitude must be valid coordinates", List.of());
        }
        if (maxDistanceKm != null && (!Double.isFinite(maxDistanceKm) || maxDistanceKm <= 0)) {
            throw AppException.validation("maxDistanceKm must be greater than zero", List.of());
        }
        if ((minPesewas != null && minPesewas < 0)
                || (maxPesewas != null && maxPesewas < 0)
                || (minPesewas != null && maxPesewas != null && minPesewas > maxPesewas)) {
            throw AppException.validation("price range must be non-negative and ordered", List.of());
        }

        Coordinates origin = latitude == null ? null : new Coordinates(latitude, longitude);
        if ("distance".equals(effectiveSort) && origin == null) {
            throw AppException.validation(
                    "distance sorting requires latitude and longitude", List.of());
        }
        Double effectiveMaxDistanceKm = maxDistanceKm != null ? maxDistanceKm : (origin != null ? 50.0 : null);
        String normalizedQuery = normalize(q);
        String normalizedCampus = normalize(campus);
        List<PublicListingProjection> listings =
                catalogQuery.listActiveListings(town, area, minPesewas, maxPesewas);

        List<SearchListingProjection> matches = new ArrayList<>();
        for (PublicListingProjection listing : listings) {
            if (!"ACTIVE".equals(listing.status())) continue;
            if (type != null && !type.isBlank()
                    && !type.equalsIgnoreCase("ALL")
                    && !type.equalsIgnoreCase(listing.accommodationTypeCode())) continue;
            if (!matchesKeyword(listing, normalizedQuery)) continue;
            if (!normalizedCampus.isBlank() && !matchesKeyword(listing, normalizedCampus)) continue;

            if (checkIn != null && !isAvailable(listing.propertyId(), checkIn, checkOut)) continue;

            Double distance = distanceKm(origin, listing.latitude(), listing.longitude());
            if (origin != null && distance == null) continue;
            if (distance != null && effectiveMaxDistanceKm != null && distance > effectiveMaxDistanceKm) continue;

            matches.add(toSearchProjection(listing, distance));
        }

        sortMatches(matches, effectiveSort);
        long total = matches.size();
        int totalPages = (int) Math.ceil(total / (double) size);
        long offset = (long) page * size;
        int from = (int) Math.min(offset, matches.size());
        int to = Math.min(from + size, matches.size());

        return new SearchPage(matches.subList(from, to), page, size, total, totalPages, effectiveSort);
    }

    private boolean isAvailable(UUID propertyId, Instant checkIn, Instant checkOut) {
        List<UnitSummaryView> units =
                catalogQuery.listUnitsForProperty(propertyId);
        if (units.isEmpty()) return false;
        Set<UUID> blocked = availabilityGate.findBlockedUnitIds(
                units.stream().map(UnitSummaryView::unitId).toList(), checkIn, checkOut);
        return units.stream().anyMatch(unit -> !blocked.contains(unit.unitId()));
    }

    private boolean matchesKeyword(PublicListingProjection listing, String query) {
        if (query == null || query.isBlank()) return true;
        String haystack = String.join(" ",
                safe(listing.name()), safe(listing.description()), safe(listing.town()),
                safe(listing.areaName()), safe(listing.address()),
                listing.amenities() == null ? "" : String.join(" ", listing.amenities()),
                safe(listing.accommodationTypeCode()));
        return normalize(haystack).contains(query);
    }

    private static void sortMatches(List<SearchListingProjection> matches, String sort) {
        switch (sort) {
            case "price_desc" -> matches.sort(Comparator.comparingLong(SearchListingProjection::fromPricePesewas).reversed());
            case "distance" -> matches.sort(Comparator.comparing(SearchListingProjection::distanceKm));
            case "rating" -> matches.sort(Comparator.comparing(SearchListingProjection::ratingAvg,
                    Comparator.nullsLast(Comparator.reverseOrder())));
            case "newest" -> matches.sort(Comparator.comparing(SearchListingProjection::publishedAt,
                    Comparator.nullsLast(Comparator.reverseOrder())));
            default -> matches.sort(Comparator.comparingLong(SearchListingProjection::fromPricePesewas));
        }
    }

    private static String normalizeSort(String sort) {
        if (sort == null) return "price_asc";
        return switch (sort.toLowerCase(Locale.ROOT)) {
            case "price_asc", "price_desc", "distance", "rating", "newest" -> sort.toLowerCase(Locale.ROOT);
            default -> throw AppException.validation("sort must be price_asc, price_desc, distance, rating, or newest",
                    List.of());
        };
    }

    private static SearchListingProjection toSearchProjection(PublicListingProjection listing, Double distanceKm) {
        return new SearchListingProjection(
                listing.listingId(), listing.propertyId(), listing.name(), listing.description(),
                listing.town(), listing.areaName(), listing.address(), listing.latitude(), listing.longitude(),
                listing.accommodationTypeCode(), listing.amenities(), listing.houseRules(), listing.coverPhotoUrl(),
                listing.fromPricePesewas(), listing.currency(), listing.ownerVerified(), listing.status(),
                listing.publishedAt(), distanceKm, null, null);
    }

    private static Double distanceKm(Coordinates origin, BigDecimal latitude, BigDecimal longitude) {
        if (origin == null || latitude == null || longitude == null) return null;
        return haversineKm(origin.latitude(), origin.longitude(),
                latitude.doubleValue(), longitude.doubleValue());
    }

    private static double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        double earthRadiusKm = 6371.0088;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        a = Math.min(1.0, Math.max(0.0, a));
        return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    private static String normalize(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }

    private static String safe(String value) {
        return value == null ? "" : value;
    }

    private record Coordinates(double latitude, double longitude) {}
}
