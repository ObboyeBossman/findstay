package com.findstay.search.internal;

import com.findstay.availability.api.AvailabilityGate;
import com.findstay.listing.api.CatalogQuery;
import com.findstay.listing.api.PublicListingProjection;
import com.findstay.search.api.SearchPage;
import com.findstay.testing.Req;
import com.findstay.listing.api.UnitSummaryView;
import com.findstay.search.api.SearchListingProjection;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@Req("FR-23")
class SearchServiceTest {

    private CatalogQuery catalogQuery;
    private AvailabilityGate availabilityGate;
    private SearchService service;

    @BeforeEach
    void setUp() {
        catalogQuery = mock(CatalogQuery.class);
        availabilityGate = mock(AvailabilityGate.class);
        service = new SearchService(catalogQuery, availabilityGate);
    }

    @Test
    void keywordSearchOnlyReturnsPublishedCatalogMatchesAndPaginates() {
        PublicListingProjection takoradi = projection("Atlantic Breeze", "Takoradi", "Anaji", 42000,
                new BigDecimal("4.8956"), new BigDecimal("-1.7535"));
        PublicListingProjection accra = projection("Accra City Suite", "Accra", "Cantonments", 78000,
                new BigDecimal("5.6037"), new BigDecimal("-0.1870"));
        when(catalogQuery.listActiveListings(null, null, null, null)).thenReturn(List.of(accra, takoradi));

        SearchPage page = service.search("Takoradi", null, null, null, null, null,
                null, null, null, null, "price_asc", null, null, 0, 1);

        assertThat(page.totalElements()).isEqualTo(1);
        assertThat(page.totalPages()).isEqualTo(1);
        assertThat(page.items()).hasSize(1);
        assertThat(page.items().getFirst().town()).isEqualTo("Takoradi");
    }

    @Test
    void campusKeywordSearchMatchesListingTextWithoutAssumingAnOrigin() {
        PublicListingProjection kumasi = projection("KNUST Student Stay", "Kumasi", "Ayeduase", 16000,
                new BigDecimal("6.6800"), new BigDecimal("-1.5700"));
        when(catalogQuery.listActiveListings(null, null, null, null)).thenReturn(List.of(kumasi));

        SearchPage page = service.search("KNUST", null, null, null, null, null,
                null, null, null, null, "price_asc", null, null, 0, 20);

        assertThat(page.totalElements()).isEqualTo(1);
        assertThat(page.items()).hasSize(1);
        assertThat(page.items().getFirst().distanceKm()).isNull();
    }

    @Test
    void distanceSortUsesSuppliedCoordinatesInsteadOfCampusNames() {
        PublicListingProjection kumasi = projection("Ayeduase Campus Suites", "Kumasi", "Ayeduase", 16000,
                new BigDecimal("6.6800"), new BigDecimal("-1.5700"));
        PublicListingProjection accra = projection("Accra City Suite", "Accra", "Cantonments", 78000,
                new BigDecimal("5.6037"), new BigDecimal("-0.1870"));
        when(catalogQuery.listActiveListings(null, null, null, null)).thenReturn(List.of(accra, kumasi));

        SearchPage page = service.search(null, null, null, null, null, null,
                null, 6.6738, -1.5716, 300.0, "distance", null, null, 0, 20);

        assertThat(page.items()).extracting(SearchListingProjection::name)
                .containsExactly("Ayeduase Campus Suites", "Accra City Suite");
        assertThat(page.items().getFirst().distanceKm()).isNotNull();
    }

    @Test
    void distanceSortRejectsCampusNameWithoutCoordinates() {
        assertThatThrownBy(() -> service.search(null, null, null, null, null, null,
                "KNUST", null, null, null, "distance", null, null, 0, 20))
                .hasMessageContaining("distance sorting requires latitude and longitude");
    }

    @Test
    void priceSortAndPaginationAreDeterministic() {
        PublicListingProjection expensive = projection("Expensive", "Takoradi", "Anaji", 90000, null, null);
        PublicListingProjection cheap = projection("Cheap", "Takoradi", "Anaji", 20000, null, null);
        when(catalogQuery.listActiveListings(null, null, null, null)).thenReturn(List.of(expensive, cheap));

        SearchPage first = service.search(null, null, null, null, null, null,
                null, null, null, null, "price_asc", null, null, 0, 1);

        assertThat(first.totalElements()).isEqualTo(2);
        assertThat(first.items()).hasSize(1);
        assertThat(first.items().getFirst().fromPricePesewas()).isEqualTo(20000);
    }

    @Test
    void rejectsNonPublishedResultsEvenIfCatalogProjectionIncludesThem() {
        PublicListingProjection active = projection("Published stay", "Takoradi", "Anaji", 42000,
                null, null, "ACTIVE");
        PublicListingProjection pending = projection("Pending stay", "Takoradi", "Anaji", 30000,
                null, null, "PENDING_REVIEW");
        when(catalogQuery.listActiveListings(null, null, null, null)).thenReturn(List.of(pending, active));

        SearchPage result = service.search(null, null, null, null, null, null,
                null, null, null, null, null, null, null, 0, 20);

        assertThat(result.items()).extracting(SearchListingProjection::status).containsExactly("ACTIVE");
    }

    @Test
    void unmatchedKeywordReturnsHelpfulEmptyPage() {
        when(catalogQuery.listActiveListings(null, null, null, null)).thenReturn(List.of(
                projection("Atlantic Breeze", "Takoradi", "Anaji", 42000,
                        new BigDecimal("4.8956"), new BigDecimal("-1.7535"))));

        SearchPage result = service.search("No matching invented place", null, null,
                null, null, null, null, null, null, null, null, null, null, 0, 20);

        assertThat(result.items()).isEmpty();
        assertThat(result.totalElements()).isZero();
        assertThat(result.totalPages()).isZero();
    }

    @Test
    @Req("FR-24")
    void dateSearchUsesAvailabilityGateToExcludeBlockedUnits() {
        UUID propertyId = UUID.randomUUID();
        UUID unitId = UUID.randomUUID();
        PublicListingProjection stay = projection("Takoradi Stay", "Takoradi", "Anaji", 42000, null, null);
        when(catalogQuery.listActiveListings(null, null, null, null)).thenReturn(List.of(stay));
        when(catalogQuery.listUnitsForProperty(stay.propertyId())).thenReturn(List.of(
                new UnitSummaryView(unitId, propertyId, UUID.randomUUID(), "Room", "SUITE",
                        2, 1, 42000, "GHS")));
        when(availabilityGate.findBlockedUnitIds(
                List.of(unitId), Instant.parse("2026-12-23T00:00:00Z"), Instant.parse("2026-12-25T00:00:00Z")))
                .thenReturn(Set.of(unitId));

        SearchPage result = service.search("Takoradi", null, null, null, null, null,
                null, null, null, null, "price_asc", Instant.parse("2026-12-23T00:00:00Z"),
                Instant.parse("2026-12-25T00:00:00Z"), 0, 20);

        assertThat(result.items()).isEmpty();
        verify(availabilityGate).findBlockedUnitIds(
                List.of(unitId), Instant.parse("2026-12-23T00:00:00Z"), Instant.parse("2026-12-25T00:00:00Z"));
    }

    @Test
    void rejectsPaginationAndCoordinateInputsOutsideSupportedRanges() {
        assertThatThrownBy(() -> service.search(null, null, null, null, null, null,
                null, null, null, null, null, null, null, -1, 20))
                .hasMessageContaining("page must be zero or greater");
        assertThatThrownBy(() -> service.search(null, null, null, null, null, null,
                null, 91.0, 0.0, null, null, null, null, 0, 20))
                .hasMessageContaining("valid coordinates");
        assertThatThrownBy(() -> service.search(null, null, null, null, null, null,
                null, null, null, null, "unrecognized", null, null, 0, 20))
                .hasMessageContaining("sort must be");
    }

    private PublicListingProjection projection(String name, String town, String area,
                                                long price, BigDecimal latitude, BigDecimal longitude) {
        return projection(name, town, area, price, latitude, longitude, "ACTIVE");
    }

    private PublicListingProjection projection(String name, String town, String area,
                                                long price, BigDecimal latitude, BigDecimal longitude,
                                                String status) {
        return new PublicListingProjection(
                UUID.randomUUID(), UUID.randomUUID(), name, name + " description",
                town, area, "Address", latitude, longitude, "SUITE", List.of("WIFI"),
                "House rules", null, price, "GHS", true, status, Instant.parse("2026-12-01T00:00:00Z")
        );
    }
}
