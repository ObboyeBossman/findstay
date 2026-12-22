package com.findstay.verification.internal;

import com.findstay.verification.api.NiaCheckOutcome;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.Arrays;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Shared in-memory name matcher for NIA Ghana Card verification responses.
 * Never logs or persists either the account holder's name or the NIA-returned name.
 */
final class NiaNameMatcher {

    private NiaNameMatcher() {
    }

    static String extractFullName(Map<?, ?> fields) {
        if (fields == null || fields.isEmpty()) {
            return "";
        }
        String direct = firstNonBlank(fields, "full_name", "fullname", "name");
        if (!direct.isBlank()) {
            return direct;
        }
        String first = firstNonBlank(fields, "first_name", "firstname", "given_name");
        String middle = firstNonBlank(fields, "middle_name", "middlename", "other_names");
        String last = firstNonBlank(fields, "last_name", "lastname", "surname", "family_name");
        return String.join(" ", Arrays.stream(new String[] { first, middle, last })
                .filter(s -> !s.isBlank())
                .toList());
    }

    /**
     * Returns {@code true} when every token of {@code expectedFullName} appears in {@code niaFullName}
     * (case-insensitive), allowing middle-name differences and surname-first ordering.
     */
    static boolean matches(String expectedFullName, String niaFullName) {
        Set<String> expectedTokens = tokenize(expectedFullName);
        Set<String> niaTokens = tokenize(niaFullName);
        if (expectedTokens.isEmpty() || niaTokens.isEmpty()) {
            return true;
        }
        return niaTokens.containsAll(expectedTokens);
    }

    private static Set<String> tokenize(String raw) {
        if (raw == null || raw.isBlank()) {
            return Set.of();
        }
        return Arrays.stream(raw.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9\\s]", " ").trim().split("\\s+"))
                .filter(t -> !t.isBlank())
                .collect(Collectors.toSet());
    }

    private static String firstNonBlank(Map<?, ?> fields, String... keys) {
        for (String key : keys) {
            Object val = fields.get(key);
            if (val != null) {
                String str = String.valueOf(val).trim();
                if (!str.isBlank() && !"null".equalsIgnoreCase(str)) {
                    return str;
                }
            }
        }
        return "";
    }
}

/**
 * No-op / manual-only {@link GhanaCardVerificationClient} used in local/dev environments or
 * when automated NIA verification is disabled.
 */
final class NoopGhanaCardVerificationClient implements GhanaCardVerificationClient {

    static final String PROVIDER_NAME = "noop";

    @Override
    public GhanaCardVerificationResult verify(String normalizedGhanaCardNumber, String expectedFullName) {
        return new GhanaCardVerificationResult(
                NiaCheckOutcome.PROVIDER_DISABLED,
                PROVIDER_NAME,
                null,
                "Automated NIA verification disabled; manual admin review required."
        );
    }
}

/**
 * Dojah Ghana Card (NIA) verification adapter.
 *
 * <p>Never logs raw Ghana Card numbers, API keys, App IDs, or unmasked third-party payloads.
 */
final class DojahGhanaCardVerificationClient implements GhanaCardVerificationClient {

    static final String PROVIDER_NAME = "dojah";
    static final String DEFAULT_BASE_URL = "https://api.dojah.io";

    private static final Logger log = LoggerFactory.getLogger(DojahGhanaCardVerificationClient.class);

    private final RestClient restClient;
    private final String apiKey;
    private final String appId;

    DojahGhanaCardVerificationClient(
            RestClient.Builder restClientBuilder,
            GhanaCardVerificationProperties properties
    ) {
        String baseUrl = properties.getApiUrl().isBlank() ? DEFAULT_BASE_URL : properties.getApiUrl();
        this.apiKey = properties.getApiKey();
        this.appId = properties.getAppId();
        this.restClient = restClientBuilder.baseUrl(baseUrl).build();
    }

    @Override
    @SuppressWarnings("unchecked")
    public GhanaCardVerificationResult verify(String normalizedGhanaCardNumber, String expectedFullName) {
        if (apiKey.isBlank() || appId.isBlank()) {
            log.warn("Dojah Ghana Card verification credentials missing; falling back to manual review");
            return new GhanaCardVerificationResult(
                    NiaCheckOutcome.PROVIDER_DISABLED,
                    PROVIDER_NAME,
                    null,
                    "Dojah credentials not configured; manual admin review required."
            );
        }

        try {
            Map<String, Object> response = restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/api/v1/gh/kyc/id")
                            .queryParam("id", normalizedGhanaCardNumber)
                            .queryParam("type", "GHA")
                            .build())
                    .header("AppId", appId)
                    .header("Authorization", apiKey)
                    .retrieve()
                    .body(Map.class);

            if (response == null || response.isEmpty()) {
                return inconclusive(null, "Empty response from Dojah NIA check.");
            }

            Object entityObj = response.get("entity");
            if (entityObj instanceof Map<?, ?> entity && !entity.isEmpty()) {
                String referenceId = extractReferenceId(response, entity);
                Object validFlag = entity.get("valid");
                if (Boolean.FALSE.equals(validFlag)) {
                    return new GhanaCardVerificationResult(
                            NiaCheckOutcome.MISMATCH,
                            PROVIDER_NAME,
                            referenceId,
                            "Dojah NIA check reported an invalid or mismatched Ghana Card."
                    );
                }
                String niaName = NiaNameMatcher.extractFullName(entity);
                if (expectedFullName != null && !expectedFullName.isBlank()
                        && !niaName.isBlank() && !NiaNameMatcher.matches(expectedFullName, niaName)) {
                    return new GhanaCardVerificationResult(
                            NiaCheckOutcome.MISMATCH,
                            PROVIDER_NAME,
                            referenceId,
                            "Registered Ghana Card name does not match account holder."
                    );
                }
                return new GhanaCardVerificationResult(
                        NiaCheckOutcome.VERIFIED,
                        PROVIDER_NAME,
                        referenceId,
                        "Verified against NIA registry via Dojah."
                );
            }

            return inconclusive(extractReferenceId(response, Map.of()), "Dojah returned an inconclusive response.");
        } catch (HttpClientErrorException.NotFound ex) {
            log.info("Dojah NIA lookup returned 404 (not found); flagging mismatch for manual review");
            return new GhanaCardVerificationResult(
                    NiaCheckOutcome.MISMATCH,
                    PROVIDER_NAME,
                    null,
                    "Ghana Card record not found in NIA registry."
            );
        } catch (RestClientResponseException ex) {
            log.warn("Dojah NIA lookup failed with HTTP status={}; falling back to manual review",
                    ex.getStatusCode().value());
            return unavailable("Dojah NIA service returned HTTP " + ex.getStatusCode().value() + ".");
        } catch (RuntimeException ex) {
            log.warn("Dojah NIA lookup failed ({}); falling back to manual review", ex.getClass().getSimpleName());
            return unavailable("Dojah NIA service unreachable.");
        }
    }

    private static String extractReferenceId(Map<String, Object> response, Map<?, ?> entity) {
        Object ref = entity.get("reference_id");
        if (ref == null) {
            ref = response.get("reference_id");
        }
        return ref != null ? String.valueOf(ref) : null;
    }

    private static GhanaCardVerificationResult inconclusive(String referenceId, String summary) {
        return new GhanaCardVerificationResult(NiaCheckOutcome.INCONCLUSIVE, PROVIDER_NAME, referenceId, summary);
    }

    private static GhanaCardVerificationResult unavailable(String summary) {
        return new GhanaCardVerificationResult(NiaCheckOutcome.PROVIDER_UNAVAILABLE, PROVIDER_NAME, null, summary);
    }
}

/**
 * IdentityPass (Prembly) Ghana Card (NIA) verification adapter.
 *
 * <p>Never logs raw Ghana Card numbers, API keys, App IDs, or unmasked third-party payloads.
 */
final class IdentityPassGhanaCardVerificationClient implements GhanaCardVerificationClient {

    static final String PROVIDER_NAME = "identitypass";
    static final String DEFAULT_BASE_URL = "https://api.myidentitypass.com";

    private static final Logger log = LoggerFactory.getLogger(IdentityPassGhanaCardVerificationClient.class);

    private final RestClient restClient;
    private final String apiKey;
    private final String appId;

    IdentityPassGhanaCardVerificationClient(
            RestClient.Builder restClientBuilder,
            GhanaCardVerificationProperties properties
    ) {
        String baseUrl = properties.getApiUrl().isBlank() ? DEFAULT_BASE_URL : properties.getApiUrl();
        this.apiKey = properties.getApiKey();
        this.appId = properties.getAppId();
        this.restClient = restClientBuilder.baseUrl(baseUrl).build();
    }

    @Override
    @SuppressWarnings("unchecked")
    public GhanaCardVerificationResult verify(String normalizedGhanaCardNumber, String expectedFullName) {
        if (apiKey.isBlank()) {
            log.warn("IdentityPass Ghana Card verification API key missing; falling back to manual review");
            return new GhanaCardVerificationResult(
                    NiaCheckOutcome.PROVIDER_DISABLED,
                    PROVIDER_NAME,
                    null,
                    "IdentityPass credentials not configured; manual admin review required."
            );
        }

        try {
            RestClient.RequestBodySpec requestSpec = restClient.post()
                    .uri("/api/v2/biometrics/merchant/data/verification/gh/card")
                    .header("x-api-key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON);
            if (!appId.isBlank()) {
                requestSpec = requestSpec.header("app-id", appId);
            }

            Map<String, Object> response = requestSpec
                    .body(Map.of("number", normalizedGhanaCardNumber))
                    .retrieve()
                    .body(Map.class);

            if (response == null || response.isEmpty()) {
                return inconclusive(null, "Empty response from IdentityPass NIA check.");
            }

            String responseCode = response.get("response_code") != null
                    ? String.valueOf(response.get("response_code"))
                    : "";
            String referenceId = extractReferenceId(response);
            boolean statusOk = Boolean.TRUE.equals(response.get("status"));

            Object verificationObj = response.get("verification");
            String verificationStatus = verificationObj instanceof Map<?, ?> v && v.get("status") != null
                    ? String.valueOf(v.get("status"))
                    : "";

            if (statusOk && ("VERIFIED".equalsIgnoreCase(verificationStatus) || "00".equals(responseCode))) {
                Map<?, ?> dataFields = response.get("data") instanceof Map<?, ?> d
                        ? d
                        : (verificationObj instanceof Map<?, ?> v ? v : Map.of());
                String niaName = NiaNameMatcher.extractFullName(dataFields);
                if (expectedFullName != null && !expectedFullName.isBlank()
                        && !niaName.isBlank() && !NiaNameMatcher.matches(expectedFullName, niaName)) {
                    return new GhanaCardVerificationResult(
                            NiaCheckOutcome.MISMATCH,
                            PROVIDER_NAME,
                            referenceId,
                            "Registered Ghana Card name does not match account holder."
                    );
                }
                return new GhanaCardVerificationResult(
                        NiaCheckOutcome.VERIFIED,
                        PROVIDER_NAME,
                        referenceId,
                        "Verified against NIA registry via IdentityPass."
                );
            }

            if ("01".equals(responseCode) || "NOT_FOUND".equalsIgnoreCase(verificationStatus)) {
                return new GhanaCardVerificationResult(
                        NiaCheckOutcome.MISMATCH,
                        PROVIDER_NAME,
                        referenceId,
                        "Ghana Card record not found in NIA registry."
                );
            }

            return inconclusive(referenceId, "IdentityPass returned an inconclusive response.");
        } catch (HttpClientErrorException.NotFound ex) {
            log.info("IdentityPass NIA lookup returned 404 (not found); flagging mismatch for manual review");
            return new GhanaCardVerificationResult(
                    NiaCheckOutcome.MISMATCH,
                    PROVIDER_NAME,
                    null,
                    "Ghana Card record not found in NIA registry."
            );
        } catch (RestClientResponseException ex) {
            log.warn("IdentityPass NIA lookup failed with HTTP status={}; falling back to manual review",
                    ex.getStatusCode().value());
            return unavailable("IdentityPass NIA service returned HTTP " + ex.getStatusCode().value() + ".");
        } catch (RuntimeException ex) {
            log.warn("IdentityPass NIA lookup failed ({}); falling back to manual review",
                    ex.getClass().getSimpleName());
            return unavailable("IdentityPass NIA service unreachable.");
        }
    }

    private static String extractReferenceId(Map<String, Object> response) {
        if (response.get("verification") instanceof Map<?, ?> v && v.get("reference") != null) {
            return String.valueOf(v.get("reference"));
        }
        return response.get("reference_id") != null ? String.valueOf(response.get("reference_id")) : null;
    }

    private static GhanaCardVerificationResult inconclusive(String referenceId, String summary) {
        return new GhanaCardVerificationResult(NiaCheckOutcome.INCONCLUSIVE, PROVIDER_NAME, referenceId, summary);
    }

    private static GhanaCardVerificationResult unavailable(String summary) {
        return new GhanaCardVerificationResult(NiaCheckOutcome.PROVIDER_UNAVAILABLE, PROVIDER_NAME, null, summary);
    }
}
