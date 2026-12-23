package com.findstay.search.api;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record SearchListingProjection(
        UUID listingId,
        UUID propertyId,
        String name,
        String description,
        String town,
        String areaName,
        String address,
        BigDecimal latitude,
        BigDecimal longitude,
        String accommodationTypeCode,
        List<String> amenities,
        String houseRules,
        String coverPhotoUrl,
        long fromPricePesewas,
        String currency,
        boolean ownerVerified,
        String status,
        Instant publishedAt,
        Double distanceKm,
        BigDecimal ratingAvg,
        Long reviewCount
) {}
