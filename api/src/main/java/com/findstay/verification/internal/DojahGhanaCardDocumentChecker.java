package com.findstay.verification.internal;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Base64;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Dojah Document Analysis adapter. It rejects only on clear evidence; anything uncertain, including
 * every provider error, goes to manual review. Response bodies are never logged.
 */
final class DojahGhanaCardDocumentChecker implements GhanaCardDocumentChecker {

    private static final Logger log = LoggerFactory.getLogger(DojahGhanaCardDocumentChecker.class);
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Pattern PIN = Pattern.compile("GHA-?([0-9]{9})-?([0-9])");

    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final URI endpoint;
    private final String apiKey;
    private final String appId;

    DojahGhanaCardDocumentChecker(URI endpoint, String apiKey, String appId) {
        if (apiKey == null || apiKey.isBlank() || appId == null || appId.isBlank()) {
            throw new IllegalStateException(
                    "Document check 'dojah' needs GHANA_CARD_VERIFY_API_KEY and GHANA_CARD_VERIFY_APP_ID");
        }
        this.endpoint = endpoint;
        this.apiKey = apiKey;
        this.appId = appId;
    }

    @Override
    public String providerName() {
        return "dojah";
    }

    @Override
    public Verdict check(byte[] front, byte[] back, String normalizedPin, String expectedFullName) {
        try {
            String body = JSON.writeValueAsString(Map.of(
                    "input_type", "base64",
                    "imagefrontside", Base64.getEncoder().encodeToString(front),
                    "imagebackside", Base64.getEncoder().encodeToString(back)));
            HttpRequest request = HttpRequest.newBuilder(endpoint)
                    .timeout(Duration.ofSeconds(30))
                    .header("Content-Type", "application/json")
                    .header("Authorization", apiKey)
                    .header("AppId", appId)
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() / 100 != 2) {
                log.warn("Ghana Card document check returned HTTP {}; using manual review", response.statusCode());
                return Verdict.UNAVAILABLE;
            }
            return evaluate(JSON.readTree(response.body()).path("entity"), normalizedPin, expectedFullName);
        } catch (IOException ex) {
            log.warn("Ghana Card document check failed ({}); using manual review", ex.getClass().getSimpleName());
            return Verdict.UNAVAILABLE;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return Verdict.UNAVAILABLE;
        }
    }

    static Verdict evaluate(JsonNode entity, String normalizedPin, String expectedFullName) {
        if (!entity.has("status")) {
            return Verdict.INCONCLUSIVE;
        }
        String country = entity.path("document_type").path("document_country_code").asText("")
                .toUpperCase(Locale.ROOT);
        String documentName = entity.path("document_type").path("document_name").asText("");

        Map<String, String> fields = new HashMap<>();
        for (JsonNode field : entity.path("text_data")) {
            String value = field.path("value").asText("").trim();
            if (field.path("status").asInt() == 1 && !value.isEmpty()) {
                fields.put(field.path("field_key").asText("").toLowerCase(Locale.ROOT), value);
            }
        }

        // Nothing recognised and nothing read: not an identity document at all.
        if (documentName.isBlank() && fields.isEmpty()) {
            return Verdict.NOT_GHANA_CARD;
        }
        if (!country.isBlank() && !country.equals("GH") && !country.equals("GHA")) {
            return Verdict.NOT_GHANA_CARD;
        }

        String readPin = null;
        for (String value : fields.values()) {
            var matcher = PIN.matcher(value.toUpperCase(Locale.ROOT).replace(" ", ""));
            if (matcher.matches()) {
                readPin = "GHA-" + matcher.group(1) + "-" + matcher.group(2);
                if (readPin.equals(normalizedPin)) {
                    break;
                }
            }
        }
        if (readPin == null) {
            return Verdict.INCONCLUSIVE;
        }
        if (!readPin.equals(normalizedPin)) {
            return Verdict.PIN_MISMATCH;
        }
        String cardName = NiaNameMatcher.extractFullName(fields);
        return NiaNameMatcher.matches(expectedFullName, cardName) ? Verdict.MATCHED : Verdict.NAME_MISMATCH;
    }
}
