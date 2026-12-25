package com.findstay.search.internal;

import com.findstay.listing.api.PublicListingProjection;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Anonymous stay search. */
@RestController
@RequestMapping("/api/v1")
class StaySearchController {

    private final StaySearchService searchService;

    StaySearchController(StaySearchService searchService) {
        this.searchService = searchService;
    }

    @GetMapping("/properties/search")
    List<PublicListingProjection> search(
            @RequestParam(required = false) String destination,
            @RequestParam(required = false) String accommodationType,
            @RequestParam(required = false) Long minPricePesewas,
            @RequestParam(required = false) Long maxPricePesewas,
            @RequestParam(required = false) List<String> amenities,
            @RequestParam(required = false) Integer guests,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkIn,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkOut,
            @RequestParam(required = false) Double minRating,
            @RequestParam(required = false) String sort
    ) {
        return searchService.search(
                new StaySearchCriteria(destination, accommodationType, minPricePesewas, maxPricePesewas,
                        amenities, guests, checkIn, checkOut, minRating),
                sort);
    }

    @GetMapping("/properties/{propertyId}/availability")
    UnitAvailabilityResponse availability(
            @PathVariable UUID propertyId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkIn,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate checkOut
    ) {
        return searchService.availability(propertyId, checkIn, checkOut);
    }
}
