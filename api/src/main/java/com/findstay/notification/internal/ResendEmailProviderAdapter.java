package com.findstay.notification.internal;

import com.fasterxml.jackson.databind.JsonNode;

import java.net.URI;
import java.util.List;
import java.util.Map;

/** Transactional email through the Resend API ({@code FR-69}, {@code NFR-60}). */
class ResendEmailProviderAdapter implements NotificationAdapters.EmailProviderAdapter {

    static final URI DEFAULT_ENDPOINT = URI.create("https://api.resend.com/emails");

    private final ProviderHttp http = new ProviderHttp();
    private final URI endpoint;
    private final String apiKey;
    private final String from;

    ResendEmailProviderAdapter(URI endpoint, String apiKey, String from) {
        if (apiKey == null || apiKey.isBlank() || from == null || from.isBlank()) {
            throw new IllegalStateException(
                    "Email provider 'resend' needs RESEND_API_KEY and NOTIFICATION_EMAIL_FROM");
        }
        this.endpoint = endpoint;
        this.apiKey = apiKey.trim();
        this.from = from.trim();
    }

    @Override
    public String providerName() {
        return "resend";
    }

    @Override
    public String sendEmail(String toEmail, String subject, String body) {
        JsonNode response = http.postJson("Resend", endpoint, "Authorization", "Bearer " + apiKey,
                Map.of("from", from, "to", List.of(toEmail), "subject", subject, "text", body));
        String id = response.path("id").asText("");
        if (id.isEmpty()) {
            throw new IllegalStateException("Resend response had no message id");
        }
        return id;
    }
}
