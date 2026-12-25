package com.findstay.search.internal;

import com.findstay.testing.AbstractIntegrationTest;
import com.findstay.testing.Req;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** The search endpoint over the seeded stays and a real availability block. */
@Req("S2-02")
@AutoConfigureMockMvc
class StaySearchIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void dateSearchExcludesABlockedUnit() throws Exception {
        Map<String, Object> seeded = jdbc.queryForMap("""
                SELECT u.id AS unit_id, u.property_id FROM listing.unit u
                JOIN listing.listing l ON l.property_id = u.property_id
                WHERE l.status = 'ACTIVE'
                  AND (SELECT count(*) FROM listing.unit o WHERE o.property_id = u.property_id) = 1
                LIMIT 1
                """);
        String propertyId = seeded.get("property_id").toString();
        LocalDate checkIn = LocalDate.now().plusDays(30);

        assertThat(search(checkIn)).contains(propertyId);

        jdbc.update("""
                INSERT INTO availability.availability_block
                    (id, unit_id, start_at, end_at, reason, created_by_user_id, created_at)
                VALUES (?, ?, ?::date, ?::date, 'OWNER_BLOCK', ?, now())
                """, UUID.randomUUID(), seeded.get("unit_id"),
                checkIn.toString(), checkIn.plusDays(2).toString(), UUID.randomUUID());

        assertThat(search(checkIn)).doesNotContain(propertyId);
    }

    @Test
    void oneDateOnItsOwnIsRejected() throws Exception {
        mockMvc.perform(get("/api/v1/properties/search").param("checkIn", "2099-01-01"))
                .andExpect(status().isBadRequest());
    }

    private String search(LocalDate checkIn) throws Exception {
        return mockMvc.perform(get("/api/v1/properties/search")
                        .param("guests", "1")
                        .param("minPricePesewas", "1")
                        .param("checkIn", checkIn.toString())
                        .param("checkOut", checkIn.plusDays(2).toString()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
    }
}
