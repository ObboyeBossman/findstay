package com.findstay;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.findstay.testing.AbstractIntegrationTest;
import com.findstay.testing.Req;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Req("FR-23")
@AutoConfigureMockMvc
class SearchApiIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void anonymousSearchReturnsPagedActiveListingsOnly() throws Exception {
        UUID pausedListingId = jdbc.queryForObject(
                "SELECT id FROM listing.listing WHERE status = 'ACTIVE' ORDER BY published_at LIMIT 1",
                UUID.class
        );
        jdbc.update("UPDATE listing.listing SET status = 'PAUSED' WHERE id = ?", pausedListingId);

        MvcResult result = mockMvc.perform(get("/api/v1/search")
                        .param("page", "0")
                        .param("size", "100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isArray())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(100))
                .andExpect(jsonPath("$.totalElements").isNumber())
                .andExpect(jsonPath("$.totalPages").isNumber())
                .andExpect(jsonPath("$.sort").value("price_asc"))
                .andReturn();

        JsonNode response = objectMapper.readTree(result.getResponse().getContentAsString());
        JsonNode items = response.path("items");
        assertThat(items.size()).isPositive();
        assertThat(response.path("totalElements").asLong()).isEqualTo(items.size());
        assertThat(response.path("totalPages").asInt()).isEqualTo(1);
        assertThat(items.findValuesAsText("status"))
                .hasSize(items.size())
                .containsOnly("ACTIVE");
        assertThat(items.findValuesAsText("listingId")).doesNotContain(pausedListingId.toString());
        assertThat(items.get(0).hasNonNull("name")).isTrue();
        assertThat(items.get(0).hasNonNull("fromPricePesewas")).isTrue();
        assertThat(items.get(0).has("ownerEmail")).isFalse();
    }

    @Test
    void unmatchedSearchReturnsAnEmptyPageAndRespondsQuickly() throws Exception {
        long startedAt = System.nanoTime();
        mockMvc.perform(get("/api/v1/search")
                        .param("q", "No such listing should exist")
                        .param("page", "0")
                        .param("size", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isArray())
                .andExpect(jsonPath("$.items.length()").value(0))
                .andExpect(jsonPath("$.totalElements").value(0));

        long elapsedMillis = (System.nanoTime() - startedAt) / 1_000_000;
        assertThat(elapsedMillis).isLessThan(5_000);
    }

    @Test
    void rejectsOutOfRangePageAndSize() throws Exception {
        mockMvc.perform(get("/api/v1/search").param("page", "-1"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        mockMvc.perform(get("/api/v1/search").param("size", "101"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }
}
