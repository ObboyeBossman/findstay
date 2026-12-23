package com.findstay.search.api;

import java.util.List;

public record SearchPage(
        List<SearchListingProjection> items,
        int page,
        int size,
        long totalElements,
        int totalPages,
        String sort
) {
    public SearchPage {
        items = List.copyOf(items);
    }
}
