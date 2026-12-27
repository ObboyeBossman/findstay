package com.findstay.payment.internal;

import com.findstay.payment.api.PaystackCredentialsProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Paystack Hosted Checkout gateway ({@code S2-09}).
 * Uses Mobile Money + Card hosted checkout so card data never touches FindStay servers.
 * Falls back to a deterministic stub when {@code findstay.paystack.secret-key} is unset and
 * {@code liveMode=false} (local dev / automated test environments).
 */
interface PaystackCheckoutGateway {

    boolean isLiveConfigured();

    InitResult initialize(String email, long amountPesewas, String reference, String callbackUrl, Map<String, Object> metadata);

    VerifyResult verify(String reference);

    void refund(String reference, long amountPesewas, String reason);

    record InitResult(String authorizationUrl, String channel, boolean stub) {
    }

    record VerifyResult(boolean succeeded, boolean failed, String channel, long amountPesewas, String failureReason) {
    }
}

@Component
class HttpPaystackCheckoutGateway implements PaystackCheckoutGateway {

    private static final Logger log = LoggerFactory.getLogger(HttpPaystackCheckoutGateway.class);

    private final PaystackCredentialsProvider credentialsProvider;
    private final RestClient restClient;

    HttpPaystackCheckoutGateway(PaystackCredentialsProvider credentialsProvider) {
        this.credentialsProvider = credentialsProvider;
        this.restClient = RestClient.builder()
                .baseUrl("https://api.paystack.co")
                .build();
    }

    @Override
    public boolean isLiveConfigured() {
        return credentialsProvider.isLiveConfigured();
    }

    @Override
    @SuppressWarnings("unchecked")
    public InitResult initialize(
            String email,
            long amountPesewas,
            String reference,
            String callbackUrl,
            Map<String, Object> metadata
    ) {
        String secretKey = credentialsProvider.getSecretKey();
        if (secretKey.isBlank()) {
            String separator = callbackUrl.contains("?") ? "&" : "?";
            String stubUrl = callbackUrl + separator + "reference=" + reference + "&stub=true";
            log.info("Paystack secret key not configured; returning local stub checkout URL for reference={}", reference);
            return new InitResult(stubUrl, "STUB", true);
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("email", email);
        body.put("amount", amountPesewas);
        body.put("currency", "GHS");
        body.put("reference", reference);
        body.put("callback_url", callbackUrl);
        body.put("channels", List.of("mobile_money", "card"));
        if (metadata != null && !metadata.isEmpty()) {
            body.put("metadata", metadata);
        }

        Map<String, Object> response = restClient.post()
                .uri("/transaction/initialize")
                .header("Authorization", "Bearer " + secretKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(Map.class);
        Map<String, Object> data = response != null && response.get("data") instanceof Map<?, ?> m
                ? (Map<String, Object>) m
                : Map.of();
        Object authUrl = data.get("authorization_url");
        if (authUrl == null || String.valueOf(authUrl).isBlank()) {
            throw new IllegalStateException("Paystack did not return an authorization_url");
        }
        return new InitResult(String.valueOf(authUrl), "HOSTED", false);
    }

    @Override
    @SuppressWarnings("unchecked")
    public VerifyResult verify(String reference) {
        String secretKey = credentialsProvider.getSecretKey();
        if (secretKey.isBlank()) {
            return new VerifyResult(true, false, "STUB", 0L, null);
        }
        Map<String, Object> response = restClient.get()
                .uri("/transaction/verify/{reference}", reference)
                .header("Authorization", "Bearer " + secretKey)
                .retrieve()
                .body(Map.class);
        Map<String, Object> data = response != null && response.get("data") instanceof Map<?, ?> m
                ? (Map<String, Object>) m
                : Map.of();
        String status = data.get("status") != null ? String.valueOf(data.get("status")).toLowerCase() : "pending";
        String channel = data.get("channel") != null ? String.valueOf(data.get("channel")).toUpperCase() : "HOSTED";
        long amount = data.get("amount") instanceof Number n ? n.longValue() : 0L;
        String gatewayResponse = data.get("gateway_response") != null ? String.valueOf(data.get("gateway_response")) : null;

        if ("success".equals(status)) {
            return new VerifyResult(true, false, channel, amount, null);
        }
        if ("failed".equals(status) || "abandoned".equals(status) || "reversed".equals(status)) {
            return new VerifyResult(false, true, channel, amount, gatewayResponse);
        }
        return new VerifyResult(false, false, channel, amount, null);
    }

    @Override
    public void refund(String reference, long amountPesewas, String reason) {
        String secretKey = credentialsProvider.getSecretKey();
        if (secretKey.isBlank() || reference == null || reference.isBlank()) {
            log.info("Paystack refund recorded locally (stub/no live key) for reference={}", reference);
            return;
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("transaction", reference);
        if (amountPesewas > 0) {
            body.put("amount", amountPesewas);
        }
        if (reason != null && !reason.isBlank()) {
            body.put("merchant_note", reason);
        }
        restClient.post()
                .uri("/refund")
                .header("Authorization", "Bearer " + secretKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .toBodilessEntity();
    }
}
