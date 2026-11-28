package com.findstay.testing;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * End-to-end Sprint 1 Acceptance Walkthrough and Release {@code R1} regression gate
 * ({@code S1-17-T1} &amp; {@code S1-17-T3}) exercising all 10 Spring Modulith modules
 * across a real PostgreSQL 16 database built from scratch by Flyway {@code V1_01}–{@code V1_18}.
 */
@Req("S1-17")
@AutoConfigureMockMvc
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class Sprint1AcceptanceWalkthroughIntegrationTest extends AbstractIntegrationTest {

    private static final UUID BEACH_ROAD_AREA_ID = UUID.fromString("01a1e6cd-a818-7001-bf00-000000000001");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private TransactionTemplate txTemplate;

    @Test
    @Req("S1-17-T1")
    void fullSevenStepSprint1AcceptanceWalkthroughSucceedsEndToEnd() throws Exception {
        UUID adminId = UUID.randomUUID();
        String adminEmail = "r1-admin-" + adminId + "@findstay.test";
        seedAdmin(adminId, adminEmail, "Nana Release Admin");

        // =====================================================================
        // Step 1 — Owner 1 registers, reads Act 843 notice, and records consent
        // =====================================================================
        mockMvc.perform(get("/api/v1/privacy-notice"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.policyVersion").value("1"))
                .andExpect(jsonPath("$.governingLaw").value("Data Protection Act, 2012 (Act 843), Republic of Ghana"));

        UUID owner1Id = UUID.randomUUID();
        String owner1Email = "owner1.demo." + owner1Id + "@findstay.test";
        provisionUser(owner1Id, owner1Email, "Ama Pilot Owner", "+233244100200", "OWNER");

        mockMvc.perform(get("/api/v1/consents/latest")
                        .with(jwt().jwt(j -> j.subject(owner1Id.toString()).claim("email", owner1Email))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.policyVersion").value("1"))
                .andExpect(jsonPath("$.requiresConsent").value(true));

        mockMvc.perform(post("/api/v1/me/consents")
                        .header("X-Forwarded-For", "41.215.160.44")
                        .with(jwt().jwt(j -> j.subject(owner1Id.toString()).claim("email", owner1Email)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"accepted": true, "policyVersion": "1"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.policyVersion").value("1"))
                .andExpect(jsonPath("$.ipAddress").value("41.215.160.44"));

        mockMvc.perform(get("/api/v1/consents/latest")
                        .with(jwt().jwt(j -> j.subject(owner1Id.toString()).claim("email", owner1Email))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requiresConsent").value(false));

        // =====================================================================
        // Step 2 — Owner 1 updates company space & invites Staff 1
        // =====================================================================
        mockMvc.perform(patch("/api/v1/owner/org")
                        .with(jwt().jwt(j -> j.subject(owner1Id.toString()).claim("email", owner1Email)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Demo Apartments Ltd",
                                  "displayName": "Demo Apartments Ltd",
                                  "contactEmail": "private-demo-owner@findstay.test",
                                  "contactPhone": "+233244100200"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Demo Apartments Ltd"))
                .andExpect(jsonPath("$.verificationStatus").value("NOT_SUBMITTED"));

        UUID staff1Id = UUID.randomUUID();
        String staff1Email = "staff1.demo." + staff1Id + "@findstay.test";
        provisionUser(staff1Id, staff1Email, "Kwame Pilot Staff", "+233244100201", "GUEST");

        MvcResult inviteRes = mockMvc.perform(post("/api/v1/owner/invitations")
                        .with(jwt().jwt(j -> j.subject(owner1Id.toString()).claim("email", owner1Email)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email": "%s", "propertyIds": []}
                                """.formatted(staff1Email)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.acceptToken").isNotEmpty())
                .andReturn();

        String acceptToken = objectMapper.readTree(inviteRes.getResponse().getContentAsString())
                .get("acceptToken").asText();

        mockMvc.perform(get("/api/v1/invitations/{token}", acceptToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.organizationDisplayName").value("Demo Apartments Ltd"));

        mockMvc.perform(post("/api/v1/invitations/{token}/accept", acceptToken)
                        .with(jwt().jwt(j -> j.subject(staff1Id.toString()).claim("email", staff1Email))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("STAFF"));

        mockMvc.perform(get("/api/v1/me")
                        .with(jwt().jwt(j -> j.subject(staff1Id.toString()).claim("email", staff1Email))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("STAFF"))
                .andExpect(jsonPath("$.memberships[0].role").value("STAFF"));

        // =====================================================================
        // Step 3 — Verification uploads (encrypted Ghana Card) & Admin approval
        // =====================================================================
        String rawGhanaCard = "GHA-987654321-0";
        PresignedSlot ghanaCardDoc = presignVerificationDoc(owner1Id, "GHANA_CARD", "ghana-card.pdf", "application/pdf", 280_000);
        PresignedSlot ownershipDoc = presignVerificationDoc(owner1Id, "OWNERSHIP_PROOF", "indenture.pdf", "application/pdf", 350_000);
        PresignedSlot gtaDoc = presignVerificationDoc(owner1Id, "GTA_LICENCE", "gta-licence.pdf", "application/pdf", 190_000);

        MvcResult verSubmitRes = mockMvc.perform(post("/api/v1/owner/verification/submit")
                        .with(jwt().jwt(j -> j.subject(owner1Id.toString()).claim("email", owner1Email)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "ghanaCardNumber": "%s",
                                  "documents": [
                                    {"documentType": "GHANA_CARD", "documentId": "%s", "assetId": "%s"},
                                    {"documentType": "OWNERSHIP_PROOF", "documentId": "%s", "assetId": "%s"},
                                    {"documentType": "GTA_LICENCE", "documentId": "%s", "assetId": "%s"}
                                  ]
                                }
                                """.formatted(
                                rawGhanaCard,
                                ghanaCardDoc.documentId(), ghanaCardDoc.assetId(),
                                ownershipDoc.documentId(), ownershipDoc.assetId(),
                                gtaDoc.documentId(), gtaDoc.assetId())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.maskedGhanaCardNumber").value("GHA-******321-0"))
                .andReturn();

        String verSubmitJson = verSubmitRes.getResponse().getContentAsString();
        assertThat(verSubmitJson).doesNotContain(rawGhanaCard);
        UUID verificationCaseId = UUID.fromString(objectMapper.readTree(verSubmitJson).get("id").asText());

        byte[] rawCiphertext = jdbc.queryForObject(
                "SELECT ghana_card_number_encrypted FROM verification.verification_case WHERE id = ?",
                byte[].class,
                verificationCaseId
        );
        assertThat(rawCiphertext).isNotNull();
        assertThat(new String(rawCiphertext, StandardCharsets.UTF_8)).doesNotContain(rawGhanaCard);

        // Staff must NEVER access private owner verification documents (403)
        mockMvc.perform(get("/api/v1/owner/verification/documents/{assetId}/signed-url", ghanaCardDoc.assetId())
                        .with(jwt().jwt(j -> j.subject(staff1Id.toString()).claim("email", staff1Email))))
                .andExpect(status().isForbidden());

        // Admin reviews and approves verification case
        mockMvc.perform(get("/api/v1/admin/reviews")
                        .param("kind", "VERIFICATION")
                        .param("status", "PENDING")
                        .with(jwt().jwt(j -> j.subject(adminId.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id=='" + verificationCaseId + "')].status").value("PENDING"));

        mockMvc.perform(post("/api/v1/admin/reviews/VERIFICATION/{caseId}/decision", verificationCaseId)
                        .with(jwt().jwt(j -> j.subject(adminId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"decision": "APPROVE", "reason": "All three Takoradi verification documents confirmed"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));

        // =====================================================================
        // Step 4 — Build listing (2 units in pesewas, WebP photos, calendar block)
        // =====================================================================
        mockMvc.perform(get("/api/v1/catalog/reference"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accommodationTypes.length()").value(7))
                .andExpect(jsonPath("$.areas.length()").value(12))
                .andExpect(jsonPath("$.amenities.length()").value(13))
                .andExpect(jsonPath("$.billingPeriods.length()").value(1))
                .andExpect(jsonPath("$.billingPeriods[0].code").value("NIGHTLY"));

        MvcResult propRes = mockMvc.perform(post("/api/v1/owner/properties")
                        .with(jwt().jwt(j -> j.subject(owner1Id.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Demo Apartment",
                                  "accommodationTypeCode": "ONE_BEDROOM_APARTMENT",
                                  "town": "Takoradi"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andReturn();
        UUID propertyId = UUID.fromString(objectMapper.readTree(propRes.getResponse().getContentAsString()).get("id").asText());

        mockMvc.perform(patch("/api/v1/owner/properties/{propertyId}", propertyId)
                        .with(jwt().jwt(j -> j.subject(owner1Id.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "areaId": "%s",
                                  "address": "22 Beach Road, Takoradi",
                                  "latitude": 4.888420,
                                  "longitude": -1.755360,
                                  "description": "Verified Takoradi apartment with backup power and fibre internet.",
                                  "houseRules": "Check-in 14:00, check-out 11:00. Quiet hours after 22:00.",
                                  "amenityCodes": ["WIFI", "AIR_CONDITIONING", "BACKUP_POWER"]
                                }
                                """.formatted(BEACH_ROAD_AREA_ID)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.areaName").value("Beach Road"));

        MvcResult unit1Res = mockMvc.perform(post("/api/v1/owner/properties/{propertyId}/units", propertyId)
                        .with(jwt().jwt(j -> j.subject(owner1Id.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Single Room",
                                  "category": "Standard",
                                  "maxGuests": 1,
                                  "quantity": 2,
                                  "nightlyRatePesewas": 25000
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.nightlyRatePesewas").value(25000))
                .andReturn();
        UUID unit1Id = UUID.fromString(objectMapper.readTree(unit1Res.getResponse().getContentAsString()).get("id").asText());

        mockMvc.perform(post("/api/v1/owner/properties/{propertyId}/units", propertyId)
                        .with(jwt().jwt(j -> j.subject(owner1Id.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Double Room",
                                  "category": "Deluxe",
                                  "maxGuests": 2,
                                  "quantity": 2,
                                  "nightlyRatePesewas": 40000
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.nightlyRatePesewas").value(40000));

        Long unit1Rate = jdbc.queryForObject(
                "SELECT rate_pesewas FROM listing.rate_plan WHERE unit_id = ?",
                Long.class,
                unit1Id
        );
        assertThat(unit1Rate).isEqualTo(25000L);

        UUID photo1DocId = uploadAndPromotePhoto(owner1Id, propertyId, "living-room.webp");
        UUID photo2DocId = uploadAndPromotePhoto(owner1Id, propertyId, "bedroom.webp");

        mockMvc.perform(put("/api/v1/owner/properties/{propertyId}/photos", propertyId)
                        .with(jwt().jwt(j -> j.subject(owner1Id.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "photos": [
                                    {"documentId": "%s", "position": 0, "isCover": true},
                                    {"documentId": "%s", "position": 1, "isCover": false}
                                  ]
                                }
                                """.formatted(photo1DocId, photo2DocId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));

        // Block dates on Unit 1 & prove overlapping block is rejected (409) by btree_gist
        mockMvc.perform(post("/api/v1/owner/units/{unitId}/blocks", unit1Id)
                        .with(jwt().jwt(j -> j.subject(owner1Id.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"startDate": "2026-12-15", "endDate": "2026-12-20", "reason": "OWNER_BLOCK"}
                                """))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/v1/owner/units/{unitId}/blocks", unit1Id)
                        .with(jwt().jwt(j -> j.subject(owner1Id.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"startDate": "2026-12-18", "endDate": "2026-12-22", "reason": "OWNER_BLOCK"}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));

        // Submit listing -> PENDING_REVIEW (still hidden from anonymous public endpoint)
        mockMvc.perform(post("/api/v1/owner/properties/{propertyId}/submit", propertyId)
                        .with(jwt().jwt(j -> j.subject(owner1Id.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING_REVIEW"));

        mockMvc.perform(get("/api/v1/properties/{propertyId}", propertyId))
                .andExpect(status().isNotFound());

        // =====================================================================
        // Step 5 — Admin approves listing -> goes live + owner notified
        // =====================================================================
        mockMvc.perform(post("/api/v1/admin/reviews/LISTING/{propertyId}/decision", propertyId)
                        .with(jwt().jwt(j -> j.subject(adminId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"decision": "APPROVE", "reason": "Photos, Takoradi address, and pesewa pricing verified"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));

        MvcResult publicListingRes = mockMvc.perform(get("/api/v1/properties/{propertyId}", propertyId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Demo Apartment"))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.ownerVerified").value(true))
                .andExpect(jsonPath("$.fromPricePesewas").value(25000))
                .andReturn();

        String publicJson = publicListingRes.getResponse().getContentAsString();
        assertThat(publicJson)
                .doesNotContain(rawGhanaCard)
                .doesNotContain("private-demo-owner@findstay.test")
                .doesNotContain("+233244100200");

        mockMvc.perform(get("/api/v1/me/notifications")
                        .with(jwt().jwt(j -> j.subject(owner1Id.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].eventType", hasItem("VERIFICATION_APPROVED")))
                .andExpect(jsonPath("$.items[*].eventType", hasItem("LISTING_APPROVED")));

        // =====================================================================
        // Step 6 — Admin suspends & restores Staff 1 + immutable audit trail
        // =====================================================================
        mockMvc.perform(post("/api/v1/admin/users/{userId}/suspend", staff1Id)
                        .with(jwt().jwt(j -> j.subject(adminId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"reason": "Walkthrough security check on staff account"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUSPENDED"));

        mockMvc.perform(get("/api/v1/me/notifications")
                        .with(jwt().jwt(j -> j.subject(staff1Id.toString()))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/admin/users/{userId}/restore", staff1Id)
                        .with(jwt().jwt(j -> j.subject(adminId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"note": "Walkthrough security check completed"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));

        mockMvc.perform(get("/api/v1/me/notifications")
                        .with(jwt().jwt(j -> j.subject(staff1Id.toString()))))
                .andExpect(status().isOk());

        MvcResult auditRes = mockMvc.perform(get("/api/v1/admin/audit-logs")
                        .param("actorId", adminId.toString())
                        .param("size", "20")
                        .with(jwt().jwt(j -> j.subject(adminId.toString()))))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode auditItems = objectMapper.readTree(auditRes.getResponse().getContentAsString()).get("items");
        List<String> recordedActions = new ArrayList<>();
        auditItems.forEach(item -> recordedActions.add(item.get("action").asText()));
        assertThat(recordedActions).contains(
                "verification.approved",
                "listing.approved",
                "user.suspended",
                "user.restored"
        );

        // Verify PostgreSQL role-level append-only immutability (SQLSTATE 42501)
        assertThatThrownBy(() -> txTemplate.executeWithoutResult(status -> {
            jdbc.execute("SET LOCAL ROLE findstay_app");
            jdbc.update("UPDATE audit.audit_log SET action = 'tampered' WHERE actor_id = ?", adminId);
        })).satisfies(ex -> assertThat(findSqlState(ex)).isEqualTo("42501"));

        assertThatThrownBy(() -> txTemplate.executeWithoutResult(status -> {
            jdbc.execute("SET LOCAL ROLE findstay_app");
            jdbc.update("DELETE FROM audit.audit_log WHERE actor_id = ?", adminId);
        })).satisfies(ex -> assertThat(findSqlState(ex)).isEqualTo("42501"));

        // =====================================================================
        // Step 7 — Second owner sees zero data belonging to Owner 1 (S1-17-T3)
        // =====================================================================
        UUID owner2Id = UUID.randomUUID();
        String owner2Email = "owner2.demo." + owner2Id + "@findstay.test";
        provisionUser(owner2Id, owner2Email, "Kojo Second Owner", "+233244200300", "OWNER");

        mockMvc.perform(patch("/api/v1/owner/org")
                        .with(jwt().jwt(j -> j.subject(owner2Id.toString()).claim("email", owner2Email)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name": "Anaji Bay Villas", "displayName": "Anaji Bay Villas"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Anaji Bay Villas"));

        // Owner 2 cannot see Owner 1's properties, calendar, media, or verification docs
        mockMvc.perform(get("/api/v1/owner/properties")
                        .with(jwt().jwt(j -> j.subject(owner2Id.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        mockMvc.perform(get("/api/v1/owner/properties/{propertyId}", propertyId)
                        .with(jwt().jwt(j -> j.subject(owner2Id.toString()))))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/v1/owner/units/{unitId}/availability", unit1Id)
                        .param("month", "2026-12")
                        .with(jwt().jwt(j -> j.subject(owner2Id.toString()))))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/v1/owner/units/{unitId}/blocks", unit1Id)
                        .with(jwt().jwt(j -> j.subject(owner2Id.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"startDate": "2026-12-25", "endDate": "2026-12-27"}
                                """))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/v1/owner/verification/documents/{assetId}/signed-url", ghanaCardDoc.assetId())
                        .with(jwt().jwt(j -> j.subject(owner2Id.toString()))))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/v1/media/{assetId}/signed-url", ghanaCardDoc.assetId())
                        .with(jwt().jwt(j -> j.subject(owner2Id.toString()))))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/v1/owner/media")
                        .param("ownerType", "PROPERTY_PHOTO")
                        .param("ownerId", propertyId.toString())
                        .with(jwt().jwt(j -> j.subject(owner2Id.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    @Req("S1-17-T3")
    void allSprint1FlywayMigrationsV101ThroughV118ApplyCleanlyFromScratch() {
        List<Map<String, Object>> history = jdbc.queryForList(
                "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank"
        );
        assertThat(history).hasSizeGreaterThanOrEqualTo(18);
        assertThat(history).allSatisfy(row -> assertThat(row.get("success")).isEqualTo(Boolean.TRUE));

        List<String> versions = history.stream()
                .map(row -> String.valueOf(row.get("version")))
                .toList();
        assertThat(versions).contains(
                "1.01", "1.02", "1.03", "1.04", "1.05", "1.06",
                "1.07", "1.08", "1.09", "1.10", "1.11", "1.12",
                "1.13", "1.14", "1.15", "1.16", "1.17", "1.18"
        );

        List<String> schemas = jdbc.queryForList(
                """
                SELECT schema_name
                FROM information_schema.schemata
                WHERE schema_name IN (
                    'identity', 'organization', 'media', 'verification',
                    'listing', 'availability', 'audit', 'notification', 'admin'
                )
                """,
                String.class
        );
        assertThat(schemas).containsExactlyInAnyOrder(
                "identity", "organization", "media", "verification",
                "listing", "availability", "audit", "notification", "admin"
        );

        assertThat(jdbc.queryForObject("SELECT count(*) FROM listing.accommodation_type WHERE is_active", Integer.class))
                .isEqualTo(7);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM listing.billing_period WHERE is_active", Integer.class))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM listing.area WHERE is_active", Integer.class))
                .isEqualTo(12);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM listing.amenity WHERE is_active", Integer.class))
                .isEqualTo(13);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM notification.notification_template WHERE is_active", Integer.class))
                .isEqualTo(24);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM identity.permission", Integer.class))
                .isGreaterThanOrEqualTo(20);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM admin.platform_setting", Integer.class))
                .isGreaterThanOrEqualTo(3);
    }

    private void provisionUser(UUID userId, String email, String fullName, String phone, String role) throws Exception {
        mockMvc.perform(post("/api/v1/auth/provision")
                        .with(jwt().jwt(b -> b
                                .subject(userId.toString())
                                .claim("email", email)
                                .claim("user_metadata", Map.of(
                                        "full_name", fullName,
                                        "phone", phone,
                                        "role", role)))))
                .andExpect(status().isOk());
    }

    private void seedAdmin(UUID adminId, String email, String displayName) {
        UUID roleId = jdbc.queryForObject(
                "SELECT id FROM identity.role WHERE code = 'ADMIN'",
                UUID.class
        );
        jdbc.update(
                """
                INSERT INTO identity.user_account (id, email, role_id, status, created_at, updated_at)
                VALUES (?, ?, ?, 'ACTIVE', now(), now())
                """,
                adminId, email, roleId
        );
        jdbc.update(
                """
                INSERT INTO identity.user_profile (user_id, full_name, updated_at)
                VALUES (?, ?, now())
                """,
                adminId, displayName
        );
    }

    private PresignedSlot presignVerificationDoc(
            UUID userId,
            String docType,
            String filename,
            String contentType,
            long sizeBytes
    ) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/owner/verification/presign")
                        .with(jwt().jwt(j -> j.subject(userId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "documentType": "%s",
                                  "filename": "%s",
                                  "contentType": "%s",
                                  "sizeBytes": %d
                                }
                                """.formatted(docType, filename, contentType, sizeBytes)))
                .andExpect(status().isCreated())
                .andReturn();

        JsonNode json = objectMapper.readTree(res.getResponse().getContentAsString());
        return new PresignedSlot(
                UUID.fromString(json.get("documentId").asText()),
                UUID.fromString(json.get("upload").get("assetId").asText())
        );
    }

    private UUID uploadAndPromotePhoto(UUID ownerUserId, UUID propertyId, String filename) throws Exception {
        MvcResult presignRes = mockMvc.perform(post("/api/v1/owner/media/presign")
                        .with(jwt().jwt(j -> j.subject(ownerUserId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "ownerType": "PROPERTY_PHOTO",
                                  "ownerId": "%s",
                                  "filename": "%s",
                                  "contentType": "image/webp",
                                  "sizeBytes": 165000
                                }
                                """.formatted(propertyId, filename)))
                .andExpect(status().isCreated())
                .andReturn();

        JsonNode json = objectMapper.readTree(presignRes.getResponse().getContentAsString());
        UUID assetId = UUID.fromString(json.get("assetId").asText());
        UUID documentId = UUID.fromString(json.get("documentId").asText());

        mockMvc.perform(post("/api/v1/owner/media/{assetId}/confirm", assetId)
                        .with(jwt().jwt(j -> j.subject(ownerUserId.toString()))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/owner/media/{assetId}/promote-webp", assetId)
                        .with(jwt().jwt(j -> j.subject(ownerUserId.toString()))))
                .andExpect(status().isOk());

        return documentId;
    }

    private static String findSqlState(Throwable ex) {
        Throwable cursor = ex;
        while (cursor != null) {
            if (cursor instanceof SQLException sqlEx && sqlEx.getSQLState() != null) {
                return sqlEx.getSQLState();
            }
            cursor = cursor.getCause();
        }
        return null;
    }

    private record PresignedSlot(UUID documentId, UUID assetId) {
    }
}
