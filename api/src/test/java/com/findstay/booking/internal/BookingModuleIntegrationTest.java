package com.findstay.booking.internal;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.findstay.booking.api.BookingApi;
import com.findstay.booking.api.BookingStatus;
import com.findstay.booking.api.BookingView;
import com.findstay.testing.AbstractIntegrationTest;
import com.findstay.testing.Req;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Req("FR-36")
@AutoConfigureMockMvc
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class BookingModuleIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private BookingService bookingService;

    @Autowired
    private BookingApi bookingApi;

    private UUID ownerId;
    private UUID otherOwnerId;
    private UUID guestId;
    private UUID otherGuestId;
    private UUID orgId;
    private UUID otherOrgId;
    private UUID propertyId;
    private UUID unitId;
    private long unitRatePesewas;

    @BeforeEach
    void setUp() {
        ownerId = UUID.randomUUID();
        otherOwnerId = UUID.randomUUID();
        guestId = UUID.randomUUID();
        otherGuestId = UUID.randomUUID();
        orgId = UUID.randomUUID();
        otherOrgId = UUID.randomUUID();

        seedUser(ownerId, "bk-owner-" + ownerId + "@findstay.gh", "OWNER");
        seedUser(otherOwnerId, "bk-other-owner-" + otherOwnerId + "@findstay.gh", "OWNER");
        seedUser(guestId, "bk-guest-" + guestId + "@findstay.gh", "GUEST");
        seedUser(otherGuestId, "bk-other-guest-" + otherGuestId + "@findstay.gh", "GUEST");

        seedOrg(orgId, ownerId, "Harbour View Stays");
        seedOrg(otherOrgId, otherOwnerId, "Ridge Villas");

        Map<String, Object> seeded = createActivePropertyAndUnit(orgId);
        propertyId = (UUID) seeded.get("propertyId");
        unitId = (UUID) seeded.get("unitId");
        unitRatePesewas = (Long) seeded.get("ratePesewas");
    }

    @Test
    @Req("FR-38")
    void fullBookingRequestAcceptConfirmLifecycleAndValidation() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(14);
        LocalDate checkOut = checkIn.plusDays(3);

        // Over-capacity rejected (400)
        mockMvc.perform(post("/api/v1/bookings")
                        .with(jwt().jwt(j -> j.subject(guestId.toString()).claim("email", "g@findstay.gh")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookingPayload(propertyId, unitId, checkIn, checkOut, 10, null)))
                .andExpect(status().isBadRequest());

        // Past check-in rejected (400)
        mockMvc.perform(post("/api/v1/bookings")
                        .with(jwt().jwt(j -> j.subject(guestId.toString()).claim("email", "g@findstay.gh")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookingPayload(propertyId, unitId, LocalDate.now().minusDays(2), checkOut, 2, null)))
                .andExpect(status().isBadRequest());

        // Guest creates valid booking request
        UUID bookingId = requestBooking(guestId, checkIn, checkOut, 2, "Arriving at 3pm");

        // Second guest sees it won't leak into their list
        mockMvc.perform(get("/api/v1/me/bookings")
                        .with(jwt().jwt(j -> j.subject(otherGuestId.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        // Second overlapping PENDING request is allowed while first is still PENDING (P-03)
        UUID secondPendingId = requestBooking(otherGuestId, checkIn, checkOut, 1, null);

        // Cross-org owner cannot accept (404)
        mockMvc.perform(post("/api/v1/owner/bookings/{id}/accept", bookingId)
                        .with(jwt().jwt(j -> j.subject(otherOwnerId.toString()))))
                .andExpect(status().isNotFound());

        // Owner accepts first -> AWAITING_PAYMENT + HOLD block + auto-declines overlapping PENDING
        mockMvc.perform(post("/api/v1/owner/bookings/{id}/accept", bookingId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("AWAITING_PAYMENT"))
                .andExpect(jsonPath("$.totalPesewas").value(unitRatePesewas * 3))
                .andExpect(jsonPath("$.paymentExpiresAt").isNotEmpty());

        String secondStatus = jdbc.queryForObject(
                "SELECT status FROM booking.booking WHERE id = ?", String.class, secondPendingId);
        assertThat(secondStatus).isEqualTo("DECLINED");

        String blockReason = jdbc.queryForObject(
                "SELECT reason FROM availability.availability_block WHERE id = (SELECT availability_block_id FROM booking.booking WHERE id = ?)",
                String.class, bookingId);
        assertThat(blockReason).isEqualTo("HOLD");

        // Payment confirmation seam promotes HOLD -> BOOKING and is idempotent
        BookingView confirmed = bookingApi.confirmPaidBooking(bookingId, guestId);
        assertThat(confirmed.status()).isEqualTo(BookingStatus.CONFIRMED);
        assertThat(confirmed.paymentStatus()).isEqualTo("PAID");
        assertThat(bookingApi.confirmPaidBooking(bookingId, guestId).status()).isEqualTo(BookingStatus.CONFIRMED);

        String promotedReason = jdbc.queryForObject(
                "SELECT reason FROM availability.availability_block WHERE id = (SELECT availability_block_id FROM booking.booking WHERE id = ?)",
                String.class, bookingId);
        assertThat(promotedReason).isEqualTo("BOOKING");

        // Confirmed cancellation stays blocked behind dark flag booking.cancel_confirmed_enabled=false
        mockMvc.perform(post("/api/v1/bookings/{id}/cancel", bookingId)
                        .with(jwt().jwt(j -> j.subject(guestId.toString()))))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    @Req("FR-46")
    void expiryJobExpiresOverdueHoldReleasesBlockAndIsIdempotent() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(25);
        LocalDate checkOut = checkIn.plusDays(2);
        UUID bookingId = requestBooking(guestId, checkIn, checkOut, 2, null);

        mockMvc.perform(post("/api/v1/owner/bookings/{id}/accept", bookingId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("AWAITING_PAYMENT"));

        UUID blockId = jdbc.queryForObject(
                "SELECT availability_block_id FROM booking.booking WHERE id = ?", UUID.class, bookingId);
        assertThat(blockId).isNotNull();

        // Backdate payment_expires_at to simulate a missed sweep
        jdbc.update(
                "UPDATE booking.booking SET payment_expires_at = now() - interval '5 minutes' WHERE id = ?",
                bookingId);

        assertThat(bookingService.expireOverdueHolds()).isEqualTo(1);
        assertThat(bookingService.expireOverdueHolds()).isEqualTo(0); // idempotent repeat

        String status = jdbc.queryForObject(
                "SELECT status FROM booking.booking WHERE id = ?", String.class, bookingId);
        assertThat(status).isEqualTo("EXPIRED");

        Integer remainingBlocks = jdbc.queryForObject(
                "SELECT count(*) FROM availability.availability_block WHERE id = ?", Integer.class, blockId);
        assertThat(remainingBlocks).isZero();
    }

    @Test
    @Req("NFR-18")
    void concurrentAcceptsForSameUnitAndDatesAllowOnlyOneWinner() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(40);
        LocalDate checkOut = checkIn.plusDays(2);
        UUID b1 = requestBooking(guestId, checkIn, checkOut, 1, null);
        UUID b2 = requestBooking(otherGuestId, checkIn, checkOut, 1, null);

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> f1 = pool.submit(() -> {
                ready.countDown();
                start.await();
                return mockMvc.perform(post("/api/v1/owner/bookings/{id}/accept", b1)
                                .with(jwt().jwt(j -> j.subject(ownerId.toString()))))
                        .andReturn().getResponse().getStatus();
            });
            Future<Integer> f2 = pool.submit(() -> {
                ready.countDown();
                start.await();
                return mockMvc.perform(post("/api/v1/owner/bookings/{id}/accept", b2)
                                .with(jwt().jwt(j -> j.subject(ownerId.toString()))))
                        .andReturn().getResponse().getStatus();
            });
            ready.await();
            start.countDown();
            List<Integer> statuses = List.of(f1.get(), f2.get());
            assertThat(statuses).containsExactlyInAnyOrder(200, 409);
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    @Req("FR-46")
    void sixDigitCheckinCodeEnforcesDateLockExpiryAndSingleUse() throws Exception {
        // 1. Booking with future checkInDate cannot generate a check-in code yet
        LocalDate futureIn = LocalDate.now().plusDays(15);
        UUID futureBookingId = requestBooking(guestId, futureIn, futureIn.plusDays(2), 1, null);
        mockMvc.perform(post("/api/v1/owner/bookings/{id}/accept", futureBookingId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString()))))
                .andExpect(status().isOk());
        bookingService.confirmPaidBooking(futureBookingId, guestId);

        mockMvc.perform(post("/api/v1/owner/bookings/{id}/checkin-code", futureBookingId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString()))))
                .andExpect(status().isUnprocessableEntity());

        // 2. Booking starting today can generate a 6-digit code
        LocalDate today = com.findstay.shared.time.GhanaTime.dateOf(java.time.Instant.now());
        UUID todayBookingId = requestBooking(guestId, today, today.plusDays(2), 1, null);
        mockMvc.perform(post("/api/v1/owner/bookings/{id}/accept", todayBookingId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString()))))
                .andExpect(status().isOk());
        bookingService.confirmPaidBooking(todayBookingId, guestId);

        MvcResult codeRes1 = mockMvc.perform(post("/api/v1/owner/bookings/{id}/checkin-code", todayBookingId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").isString())
                .andReturn();
        String firstCode = objectMapper.readTree(codeRes1.getResponse().getContentAsString()).get("code").asText();
        assertThat(firstCode).matches("\\d{6}");

        // 3. Five wrong attempts lock the code
        String wrongCode = firstCode.equals("000000") ? "111111" : "000000";
        for (int i = 0; i < 4; i++) {
            mockMvc.perform(post("/api/v1/bookings/{id}/checkin-code", todayBookingId)
                            .with(jwt().jwt(j -> j.subject(guestId.toString())))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"code\":\"" + wrongCode + "\"}"))
                    .andExpect(status().isBadRequest());
        }
        // 5th wrong attempt locks the code
        mockMvc.perform(post("/api/v1/bookings/{id}/checkin-code", todayBookingId)
                        .with(jwt().jwt(j -> j.subject(guestId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + wrongCode + "\"}"))
                .andExpect(status().isUnprocessableEntity());

        // Even the right firstCode is now rejected while locked
        mockMvc.perform(post("/api/v1/bookings/{id}/checkin-code", todayBookingId)
                        .with(jwt().jwt(j -> j.subject(guestId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + firstCode + "\"}"))
                .andExpect(status().isUnprocessableEntity());

        // 4. Owner generates a new code -> unlocks and cancels firstCode
        MvcResult codeRes2 = mockMvc.perform(post("/api/v1/owner/bookings/{id}/checkin-code", todayBookingId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString()))))
                .andExpect(status().isOk())
                .andReturn();
        String secondCode = objectMapper.readTree(codeRes2.getResponse().getContentAsString()).get("code").asText();
        assertThat(secondCode).matches("\\d{6}");

        // If secondCode happens to differ from firstCode, firstCode must fail
        if (!secondCode.equals(firstCode)) {
            mockMvc.perform(post("/api/v1/bookings/{id}/checkin-code", todayBookingId)
                            .with(jwt().jwt(j -> j.subject(guestId.toString())))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"code\":\"" + firstCode + "\"}"))
                    .andExpect(status().isBadRequest());
        }

        // 5. Guest confirms check-in with secondCode -> CHECKED_IN
        mockMvc.perform(post("/api/v1/bookings/{id}/checkin-code", todayBookingId)
                        .with(jwt().jwt(j -> j.subject(guestId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + secondCode + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CHECKED_IN"));

        // 6. Code works only once
        mockMvc.perform(post("/api/v1/bookings/{id}/checkin-code", todayBookingId)
                        .with(jwt().jwt(j -> j.subject(guestId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + secondCode + "\"}"))
                .andExpect(status().isConflict());
    }

    private UUID requestBooking(UUID actorId, LocalDate in, LocalDate out, int guests, String note) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/bookings")
                        .with(jwt().jwt(j -> j.subject(actorId.toString()).claim("email", "guest@findstay.gh")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bookingPayload(propertyId, unitId, in, out, guests, note)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andReturn();
        return UUID.fromString(objectMapper.readTree(res.getResponse().getContentAsString()).get("bookingId").asText());
    }

    private static String bookingPayload(
            UUID propertyId, UUID unitId, LocalDate in, LocalDate out, int guests, String note
    ) {
        String noteJson = note == null ? "null" : "\"" + note + "\"";
        return """
                {
                  "propertyId": "%s",
                  "unitId": "%s",
                  "checkInDate": "%s",
                  "checkOutDate": "%s",
                  "guestsCount": %d,
                  "guestNote": %s
                }
                """.formatted(propertyId, unitId, in, out, guests, noteJson);
    }

    private void seedUser(UUID userId, String email, String roleCode) {
        UUID roleId = jdbc.queryForObject("SELECT id FROM identity.role WHERE code = ?", UUID.class, roleCode);
        jdbc.update(
                "INSERT INTO identity.user_account (id, email, role_id, status, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', now(), now())",
                userId, email, roleId);
        jdbc.update(
                "INSERT INTO identity.user_profile (user_id, full_name, updated_at) VALUES (?, ?, now())",
                userId, "Booking Test " + roleCode);
    }

    private void seedOrg(UUID orgId, UUID ownerUserId, String name) {
        jdbc.update(
                """
                INSERT INTO organization.organization
                    (id, name, display_name, contact_email, verification_status, created_at, updated_at)
                VALUES (?, ?, ?, ?, 'APPROVED', now(), now())
                """,
                orgId, name, name, "org-" + orgId + "@findstay.gh");
        jdbc.update(
                """
                INSERT INTO organization.membership
                    (id, organization_id, user_id, role, is_primary_owner, joined_at)
                VALUES (?, ?, ?, 'OWNER', true, now())
                """,
                UUID.randomUUID(), orgId, ownerUserId);
    }

    private Map<String, Object> createActivePropertyAndUnit(UUID orgId) {
        UUID typeId = jdbc.queryForObject(
                "SELECT id FROM listing.accommodation_type WHERE code = 'SUITE'", UUID.class);
        UUID billingId = jdbc.queryForObject(
                "SELECT id FROM listing.billing_period WHERE code = 'NIGHTLY'", UUID.class);
        UUID propId = UUID.randomUUID();
        UUID uId = UUID.randomUUID();
        long rate = 45000L;

        jdbc.update(
                """
                INSERT INTO listing.property
                    (id, organization_id, accommodation_type_id, name, town, status, created_at, updated_at)
                VALUES (?, ?, ?, 'Test Booking Suite', 'Takoradi', 'ACTIVE', now(), now())
                """,
                propId, orgId, typeId);
        jdbc.update(
                """
                INSERT INTO listing.listing
                    (id, property_id, name, description, town, accommodation_type_code, amenities, house_rules, from_price_pesewas, currency, owner_verified, status, published_at, updated_at)
                VALUES (?, ?, 'Test Booking Suite', 'Bright sea-view suite for booking tests.', 'Takoradi', 'SUITE', '["WIFI"]'::jsonb, 'Check-in 14:00, check-out 11:00.', ?, 'GHS', true, 'ACTIVE', now(), now())
                """,
                UUID.randomUUID(), propId, rate);
        jdbc.update(
                """
                INSERT INTO listing.unit
                    (id, property_id, name, max_guests, quantity, created_at, updated_at)
                VALUES (?, ?, 'Ocean Room', 2, 1, now(), now())
                """,
                uId, propId);
        jdbc.update(
                """
                INSERT INTO listing.rate_plan
                    (id, unit_id, billing_period_id, rate_pesewas, currency, created_at, updated_at)
                VALUES (?, ?, ?, ?, 'GHS', now(), now())
                """,
                UUID.randomUUID(), uId, billingId, rate);
        return Map.of("propertyId", propId, "unitId", uId, "ratePesewas", rate);
    }
}
