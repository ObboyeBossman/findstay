package com.findstay.notification.internal;

import com.fasterxml.jackson.databind.JsonNode;

import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

/** Ghana SMS through the Arkesel v2 API ({@code FR-70}, {@code NFR-60}, {@code P-08}). */
class ArkeselSmsProviderAdapter implements NotificationAdapters.SmsProviderAdapter {

    static final URI DEFAULT_ENDPOINT = URI.create("https://sms.arkesel.com/api/v2/sms/send");
    private static final int MAX_SENDER_ID_LENGTH = 11;
    private static final Pattern SEPARATORS = Pattern.compile("[\\s()-]");
    private static final Pattern GHANA_NUMBER = Pattern.compile("(?:\\+233|233|0)([0-9]{9})");

    private final ProviderHttp http = new ProviderHttp();
    private final URI endpoint;
    private final String apiKey;
    private final String senderId;

    ArkeselSmsProviderAdapter(URI endpoint, String apiKey, String senderId) {
        if (apiKey == null || apiKey.isBlank() || senderId == null || senderId.isBlank()) {
            throw new IllegalStateException(
                    "SMS provider 'arkesel' needs ARKESEL_API_KEY and NOTIFICATION_SMS_SENDER_ID");
        }
        if (senderId.trim().length() > MAX_SENDER_ID_LENGTH) {
            throw new IllegalStateException("NOTIFICATION_SMS_SENDER_ID must be at most 11 characters");
        }
        this.endpoint = endpoint;
        this.apiKey = apiKey.trim();
        this.senderId = senderId.trim();
    }

    @Override
    public String providerName() {
        return "arkesel";
    }

    @Override
    public String sendSms(String toPhone, String body) {
        JsonNode response = http.postJson("Arkesel", endpoint, "api-key", apiKey,
                Map.of("sender", senderId, "message", body, "recipients", List.of(toRecipient(toPhone))));
        // A 2xx reply alone does not mean the message was accepted.
        if (!"success".equalsIgnoreCase(response.path("status").asText())) {
            throw new IllegalStateException(
                    "Arkesel rejected the SMS: " + ProviderHttp.abbreviate(response.toString()));
        }
        String id = response.path("data").path(0).path("id").asText("");
        return id.isEmpty() ? "arkesel-" + UUID.randomUUID() : id;
    }

    /** Accepts +233..., 233... or local 0... input and returns the 233XXXXXXXXX form Arkesel expects. */
    static String toRecipient(String phone) {
        var matcher = GHANA_NUMBER.matcher(phone == null ? "" : SEPARATORS.matcher(phone).replaceAll(""));
        if (!matcher.matches()) {
            throw new IllegalArgumentException("SMS provider requires a Ghana (+233) phone number");
        }
        return "233" + matcher.group(1);
    }
}
