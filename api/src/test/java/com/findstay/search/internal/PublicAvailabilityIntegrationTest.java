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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Anonymous room availability: real blocks are reflected, hidden stays are 404, no owner data. */
@Req("S2-03")
@AutoConfigureMockMvc
class PublicAvailabilityIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    private final LocalDate checkIn = LocalDate.now().plusDays(30);

    private Map<String, Object> seededUnit() {
        return jdbc.queryForMap("""
                SELECT u.id AS unit_id, u.property_id FROM listing.unit u
                JOIN listing.listing l ON l.property_id = u.property_id
                WHERE l.status = 'ACTIVE'
                  AND (SELECT count(*) FROM listing.unit o WHERE o.property_id = u.property_id) = 1
                LIMIT 1
                """);
    }

    private String url(Object propertyId) {
        return "/api/v1/properties/" + propertyId + "/availability?checkIn=" + checkIn
                + "&checkOut=" + checkIn.plusDays(2);
    }

    @Test
    void reflectsAnOwnerBlockWithoutExposingIt() throws Exception {
        Map<String, Object> unit = seededUnit();
        mockMvc.perform(get(url(unit.get("property_id"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.units[0].available").value(true));

        UUID blockedBy = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO availability.availability_block
                    (id, unit_id, start_at, end_at, reason, created_by_user_id, created_at)
                VALUES (?, ?, ?::date, ?::date, 'OWNER_BLOCK', ?, now())
                """, UUID.randomUUID(), unit.get("unit_id"),
                checkIn.toString(), checkIn.plusDays(2).toString(), blockedBy);

        String body = mockMvc.perform(get(url(unit.get("property_id"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.units[0].available").value(false))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain(blockedBy.toString()).doesNotContain("OWNER_BLOCK");
    }

    @Test
    @Req("BRL-03")
    void pausedStayIsNotFound() throws Exception {
        Object propertyId = seededUnit().get("property_id");
        jdbc.update("UPDATE listing.listing SET status = 'PAUSED' WHERE property_id = ?", propertyId);

        mockMvc.perform(get(url(propertyId))).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/properties/" + propertyId)).andExpect(status().isNotFound());
    }

    @Test
    @Req("BR-05")
    void publicDetailCarriesNoOwnerOrPaymentFields() throws Exception {
        String body = mockMvc.perform(get("/api/v1/properties/" + seededUnit().get("property_id")))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain(
                "\"organizationId\"", "\"ownerId\"", "\"userId\"", "\"email\"", "\"phone\"",
                "\"ghanaCardNumber\"", "\"payout\"");
    }
}
