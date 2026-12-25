package com.findstay.listing.internal;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.findstay.listing.api.CatalogQuery;
import com.findstay.listing.api.ListingModerationApi;
import com.findstay.listing.api.PublicListingProjection;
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

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Verifies the temporary owner-verification bypass ({@code findstay.verification.require-owner-approval=false}):
 * unverified owners can submit complete listings, submitted properties still wait for admin approval
 * ({@code PENDING_REVIEW}), public listings never falsely report {@code ownerVerified=true}, and
 * unverified owners can pause/resume their approved listings.
 */
@Req("BR-02")
@AutoConfigureMockMvc
@TestPropertySource(properties = "findstay.verification.require-owner-approval=false")
class ListingOwnerVerificationBypassIntegrationTest extends AbstractIntegrationTest {

    private static final UUID BEACH_ROAD_AREA_ID = UUID.fromString("01a1e6cd-a818-7001-bf00-000000000001");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ListingModerationApi listingModerationApi;

    @Autowired
    private CatalogQuery catalogQuery;

    @Test
    void unverifiedOwnerCanSubmitForAdminReviewPauseAndResumeWithoutFakeVerifiedBadge() throws Exception {
        UUID ownerId = UUID.randomUUID();
        UUID orgId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();

        seedUser(ownerId, "bypass-owner-" + ownerId + "@findstay.gh", "OWNER");
        seedUser(adminId, "bypass-admin-" + adminId + "@findstay.gh", "ADMIN");
        seedUnverifiedOrg(orgId, ownerId);

        // 1. Create DRAFT property
        MvcResult createRes = mockMvc.perform(post("/api/v1/owner/properties")
                        .with(jwt().jwt(j -> j.subject(ownerId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Bypass Test Residence",
                                  "accommodationTypeCode": "SUITE",
                                  "town": "Takoradi"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andReturn();
        UUID propertyId = UUID.fromString(
                objectMapper.readTree(createRes.getResponse().getContentAsString()).get("id").asText()
        );

        // 2. Complete details, unit, and photo
        mockMvc.perform(patch("/api/v1/owner/properties/{propertyId}", propertyId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "areaId": "%s",
                                  "address": "10 Beach Road",
                                  "description": "Quiet suite for bypass flow verification.",
                                  "houseRules": "Check-in 14:00, check-out 11:00.",
                                  "amenityCodes": ["WIFI"]
                                }
                                """.formatted(BEACH_ROAD_AREA_ID)))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/owner/properties/{propertyId}/units", propertyId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Standard Suite",
                                  "category": "Suite",
                                  "maxGuests": 2,
                                  "quantity": 1,
                                  "nightlyRatePesewas": 35000
                                }
                                """))
                .andExpect(status().isCreated());

        MvcResult presignRes = mockMvc.perform(post("/api/v1/owner/media/presign")
                        .with(jwt().jwt(j -> j.subject(ownerId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "ownerType": "PROPERTY_PHOTO",
                                  "ownerId": "%s",
                                  "filename": "front.webp",
                                  "contentType": "image/webp",
                                  "sizeBytes": 120000
                                }
                                """.formatted(propertyId)))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode photoJson = objectMapper.readTree(presignRes.getResponse().getContentAsString());
        UUID assetId = UUID.fromString(photoJson.get("assetId").asText());
        UUID documentId = UUID.fromString(photoJson.get("documentId").asText());

        mockMvc.perform(post("/api/v1/owner/media/{assetId}/confirm", assetId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString()))))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/owner/media/{assetId}/promote-webp", assetId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString()))))
                .andExpect(status().isOk());
        mockMvc.perform(put("/api/v1/owner/properties/{propertyId}/photos", propertyId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "photos": [
                                    {"documentId": "%s", "position": 0, "isCover": true}
                                  ]
                                }
                                """.formatted(documentId)))
                .andExpect(status().isOk());

        // 3. Submit succeeds WITHOUT owner verification, and still awaits admin review (PENDING_REVIEW)
        mockMvc.perform(post("/api/v1/owner/properties/{propertyId}/submit", propertyId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING_REVIEW"));

        assertThat(catalogQuery.findActiveListingByPropertyId(propertyId)).isEmpty();

        // 4. Admin approves -> ACTIVE, yet ownerVerified stays honestly false
        listingModerationApi.approveAndPublish(propertyId, adminId, "Approved during bypass test");
        PublicListingProjection published = catalogQuery.findActiveListingByPropertyId(propertyId).orElseThrow();
        assertThat(published.ownerVerified()).isFalse();

        // 5. Unverified owner can pause and resume the published listing
        mockMvc.perform(post("/api/v1/owner/properties/{propertyId}/pause", propertyId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PAUSED"));

        mockMvc.perform(post("/api/v1/owner/properties/{propertyId}/resume", propertyId)
                        .with(jwt().jwt(j -> j.subject(ownerId.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));
    }

    private void seedUser(UUID userId, String email, String roleCode) {
        UUID roleId = jdbc.queryForObject(
                "SELECT id FROM identity.role WHERE code = ?",
                UUID.class,
                roleCode
        );
        jdbc.update(
                """
                INSERT INTO identity.user_account (id, email, role_id, status, created_at, updated_at)
                VALUES (?, ?, ?, 'ACTIVE', now(), now())
                """,
                userId, email, roleId
        );
        jdbc.update(
                """
                INSERT INTO identity.user_profile (user_id, full_name, updated_at)
                VALUES (?, ?, now())
                """,
                userId, "Test " + roleCode
        );
    }

    private void seedUnverifiedOrg(UUID orgId, UUID ownerUserId) {
        jdbc.update(
                """
                INSERT INTO organization.organization
                    (id, name, display_name, contact_email, verification_status, created_at, updated_at)
                VALUES (?, 'Unverified Bypass Org', 'Unverified Bypass Org', ?, 'NOT_SUBMITTED', now(), now())
                """,
                orgId, "bypass-" + orgId + "@findstay.gh"
        );
        jdbc.update(
                """
                INSERT INTO organization.membership
                    (id, organization_id, user_id, role, is_primary_owner, joined_at)
                VALUES (?, ?, ?, 'OWNER', true, now())
                """,
                UUID.randomUUID(), orgId, ownerUserId
        );
    }
}
