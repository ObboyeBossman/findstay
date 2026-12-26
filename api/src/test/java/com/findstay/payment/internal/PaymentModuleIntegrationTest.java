package com.findstay.payment.internal;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.findstay.payment.api.PaymentQueryApi;
import com.findstay.payment.api.SettledBookingPayment;
import com.findstay.testing.AbstractIntegrationTest;
import com.findstay.testing.Req;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDate;
import java.util.HexFormat;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Req("FR-56")
@AutoConfigureMockMvc
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@TestPropertySource(properties = {
        "findstay.paystack.webhook-secret=test-escrow-webhook-secret",
        "findstay.payments.commission-bps=1000",
        "findstay.payments.convenience-fee-bps=0"
})
class PaymentModuleIntegrationTest extends AbstractIntegrationTest {

    private static final String WEBHOOK_SECRET = "test-escrow-webhook-secret";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private PaymentService paymentService;

    @Autowired
    private PaymentQueryApi paymentQueryApi;

    @Test
    @Req("FR-54")
    void createsStandaloneChargeWithoutABooking() {
        UUID orgId = UUID.randomUUID();
        UUID sourceId = UUID.randomUUID();
        UUID payerId = UUID.randomUUID();

        Charge charge = paymentService.createStandaloneCharge(
                orgId, null, "TENANCY_RENT", sourceId, payerId, 200_000L);
        assertThat(charge.getTotalPesewas()).isEqualTo(200_000L);
        assertThat(charge.getCommissionPesewas()).isEqualTo(20_000L);
        assertThat(charge.netOwnerPayoutPesewas()).isEqualTo(180_000L);
        assertThat(charge.getStatus()).isEqualTo("OPEN");
    }

    @Test
    @Req("FR-51")
    void escrowCheckoutSignedWebhookIdempotencyReleaseAndAppendOnlyLedger() throws Exception {
        UUID ownerId = UUID.randomUUID();
        UUID guestId = UUID.randomUUID();
        UUID orgId = UUID.randomUUID();
        seedUser(ownerId, "pay-owner-" + ownerId + "@findstay.gh", "OWNER");
        seedUser(guestId, "pay-guest-" + guestId + "@findstay.gh", "GUEST");
        seedOrg(orgId, ownerId);
        UUID[] propAndUnit = createActivePropertyAndUnit(orgId, 50_000L);
        UUID propertyId = propAndUnit[0];
        UUID unitId = propAndUnit[1];

        LocalDate checkIn = LocalDate.now().plusDays(18);
        LocalDate checkOut = checkIn.plusDays(2); // 100,000 pesewas total

        // 1. Guest requests booking
        MvcResult bkRes = mockMvc.perform(post("/api/v1/bookings")
                        .with(jwt().jwt(j -> j.subject(guestId.toString()).claim("email", "g@findstay.gh")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "propertyId": "%s",
                                  "unitId": "%s",
                                  "checkInDate": "%s",
                                  "checkOutDate": "%s",
                                  "guestsCount": 2
                                }
                                """.formatted(propertyId, unitId, checkIn, checkOut)))
                .andExpect(status().isCreated())
                .andReturn();
        UUID bookingId = UUID.fromString(objectMapper.readTree(bkRes.getResponse().getContentAsString()).get("bookingId").asText());

        // 2. Owner accepts -> AWAITING_PAYMENT + automatic OPEN escrow charge via BookingAccepted event
        mockMvc.perform(post("/api/v1/owner/bookings/{id}/accept", bookingId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("AWAITING_PAYMENT"));

        // 3. Guest initializes hosted checkout (local stub mode)
        MvcResult checkoutRes = mockMvc.perform(post("/api/v1/payments/checkout")
                        .with(jwt().jwt(j -> j.subject(guestId.toString()).claim("email", "g@findstay.gh")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"bookingId": "%s", "callbackUrl": "http://localhost:3000/payments/callback"}
                                """.formatted(bookingId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.amountPesewas").value(100000))
                .andExpect(jsonPath("$.stubMode").value(true))
                .andReturn();
        JsonNode checkoutJson = objectMapper.readTree(checkoutRes.getResponse().getContentAsString());
        String reference = checkoutJson.get("providerReference").asText();

        String webhookBody = """
                {
                  "event": "charge.success",
                  "data": {
                    "id": "evt-%s",
                    "reference": "%s",
                    "amount": 100000,
                    "channel": "mobile_money"
                  }
                }
                """.formatted(reference, reference);

        // 4. Forged webhook signature MUST be rejected (403)
        mockMvc.perform(post("/api/v1/webhooks/paystack/charges")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Paystack-Signature", "deadbeef")
                        .content(webhookBody))
                .andExpect(status().isForbidden());

        // 5. Valid HMAC-SHA512 webhook settles into escrow & confirms booking (HOLD -> BOOKING)
        String validSig = sign(webhookBody);
        mockMvc.perform(post("/api/v1/webhooks/paystack/charges")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Paystack-Signature", validSig)
                        .content(webhookBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.processed").value(true));

        // 6. Replayed webhook MUST be ignored (processed=false)
        mockMvc.perform(post("/api/v1/webhooks/paystack/charges")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Paystack-Signature", validSig)
                        .content(webhookBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.processed").value(false));

        // 7. Booking is CONFIRMED and escrow holds net owner payout (90,000 after 10% commission)
        String bkStatus = jdbc.queryForObject("SELECT status FROM booking.booking WHERE id = ?", String.class, bookingId);
        assertThat(bkStatus).isEqualTo("CONFIRMED");

        SettledBookingPayment settled = paymentQueryApi.findPaidBookingSettlement(bookingId).orElseThrow();
        assertThat(settled.grossAmountPesewas()).isEqualTo(100_000L);
        assertThat(settled.commissionPesewas()).isEqualTo(10_000L);
        assertThat(settled.netOwnerPayoutPesewas()).isEqualTo(90_000L);
        assertThat(settled.escrowHeldPesewas()).isEqualTo(90_000L);

        // 8. Guest payment status endpoint shows ledger entries
        mockMvc.perform(get("/api/v1/bookings/{id}/payment", bookingId)
                        .with(jwt().jwt(j -> j.subject(guestId.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PAID"))
                .andExpect(jsonPath("$.escrowHeldPesewas").value(90000));

        // 9. Escrow release brings balance to 0 and is idempotent
        paymentQueryApi.recordEscrowRelease(bookingId, 90_000L, "FS-PAYOUT-TEST-1");
        paymentQueryApi.recordEscrowRelease(bookingId, 90_000L, "FS-PAYOUT-TEST-1");
        assertThat(paymentQueryApi.findPaidBookingSettlement(bookingId).orElseThrow().escrowHeldPesewas()).isZero();

        // 10. Append-only DB grant: findstay_app cannot UPDATE or DELETE payment.ledger_entry
        try (Connection conn = jdbc.getDataSource().getConnection()) {
            conn.setAutoCommit(false);
            try (Statement stmt = conn.createStatement()) {
                stmt.execute("SET LOCAL ROLE findstay_app");
                assertThatThrownBy(() -> stmt.execute("DELETE FROM payment.ledger_entry"))
                        .isInstanceOf(SQLException.class);
            } finally {
                conn.rollback();
            }
        }
    }

    private static String sign(String rawBody) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA512");
        mac.init(new SecretKeySpec(WEBHOOK_SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
        return HexFormat.of().formatHex(mac.doFinal(rawBody.getBytes(StandardCharsets.UTF_8)));
    }

    private void seedUser(UUID userId, String email, String roleCode) {
        UUID roleId = jdbc.queryForObject("SELECT id FROM identity.role WHERE code = ?", UUID.class, roleCode);
        jdbc.update(
                "INSERT INTO identity.user_account (id, email, role_id, status, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', now(), now())",
                userId, email, roleId);
        jdbc.update(
                "INSERT INTO identity.user_profile (user_id, full_name, updated_at) VALUES (?, ?, now())",
                userId, "Payment Test " + roleCode);
    }

    private void seedOrg(UUID orgId, UUID ownerUserId) {
        jdbc.update(
                """
                INSERT INTO organization.organization
                    (id, name, display_name, contact_email, verification_status, created_at, updated_at)
                VALUES (?, 'Escrow Host Org', 'Escrow Host Org', ?, 'APPROVED', now(), now())
                """,
                orgId, "escrow-" + orgId + "@findstay.gh");
        jdbc.update(
                """
                INSERT INTO organization.membership
                    (id, organization_id, user_id, role, is_primary_owner, joined_at)
                VALUES (?, ?, ?, 'OWNER', true, now())
                """,
                UUID.randomUUID(), orgId, ownerUserId);
    }

    private UUID[] createActivePropertyAndUnit(UUID orgId, long ratePesewas) {
        UUID typeId = jdbc.queryForObject(
                "SELECT id FROM listing.accommodation_type WHERE code = 'SUITE'", UUID.class);
        UUID billingId = jdbc.queryForObject(
                "SELECT id FROM listing.billing_period WHERE code = 'NIGHTLY'", UUID.class);
        UUID propId = UUID.randomUUID();
        UUID unitId = UUID.randomUUID();

        jdbc.update(
                """
                INSERT INTO listing.property
                    (id, organization_id, accommodation_type_id, name, town, status, created_at, updated_at)
                VALUES (?, ?, ?, 'Escrow Test Suite', 'Takoradi', 'ACTIVE', now(), now())
                """,
                propId, orgId, typeId);
        jdbc.update(
                """
                INSERT INTO listing.listing
                    (id, property_id, name, description, town, accommodation_type_code, amenities, house_rules, from_price_pesewas, currency, owner_verified, status, published_at, updated_at)
                VALUES (?, ?, 'Escrow Test Suite', 'Bright suite for escrow tests.', 'Takoradi', 'SUITE', '["WIFI"]'::jsonb, 'Check-in 14:00.', ?, 'GHS', true, 'ACTIVE', now(), now())
                """,
                UUID.randomUUID(), propId, ratePesewas);
        jdbc.update(
                """
                INSERT INTO listing.unit
                    (id, property_id, name, max_guests, quantity, created_at, updated_at)
                VALUES (?, ?, 'Harbour Suite', 2, 1, now(), now())
                """,
                unitId, propId);
        jdbc.update(
                """
                INSERT INTO listing.rate_plan
                    (id, unit_id, billing_period_id, rate_pesewas, currency, created_at, updated_at)
                VALUES (?, ?, ?, ?, 'GHS', now(), now())
                """,
                UUID.randomUUID(), unitId, billingId, ratePesewas);
        return new UUID[]{propId, unitId};
    }
}
