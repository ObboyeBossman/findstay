package com.findstay.payout.internal;

import com.findstay.payment.api.PaystackCredentialsProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.Map;

/**
 * Paystack Transfers API gateway ({@code S3-02}).
 * Falls back to a deterministic stub transfer code when {@code findstay.paystack.secret-key}
 * is not configured in local dev/test environments.
 */
interface PaystackTransferGateway {

    TransferResult initiateTransfer(
            long amountPesewas,
            String recipientCode,
            String reference,
            String reason);

    record TransferResult(String transferCode, String status) {
    }
}

@Component
class HttpPaystackTransferGateway implements PaystackTransferGateway {

    private static final Logger log = LoggerFactory.getLogger(HttpPaystackTransferGateway.class);

    private final PaystackCredentialsProvider credentialsProvider;
    private final RestClient restClient;

    HttpPaystackTransferGateway(PaystackCredentialsProvider credentialsProvider) {
        this.credentialsProvider = credentialsProvider;
        this.restClient = RestClient.builder()
                .baseUrl("https://api.paystack.co")
                .build();
    }

    @Override
    @SuppressWarnings("unchecked")
    public TransferResult initiateTransfer(
            long amountPesewas,
            String recipientCode,
            String reference,
            String reason) {
        String secretKey = credentialsProvider.getSecretKey();
        if (secretKey.isBlank()) {
            log.info("Paystack secret key not configured; recording stub transfer for reference={}", reference);
            return new TransferResult("TRF_stub_" + reference, "success");
        }
        String effectiveRecipient = (recipientCode == null || recipientCode.isBlank())
                ? "RCP_UNCONFIGURED"
                : recipientCode;
        Map<String, Object> body = Map.of(
                "source", "balance",
                "amount", amountPesewas,
                "recipient", effectiveRecipient,
                "reference", reference,
                "currency", "GHS",
                "reason", reason == null ? "FindStay stay settlement" : reason);
        Map<String, Object> response = restClient.post()
                .uri("/transfer")
                .header("Authorization", "Bearer " + secretKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(Map.class);
        Map<String, Object> data = response != null && response.get("data") instanceof Map<?, ?> m
                ? (Map<String, Object>) m
                : Map.of();
        String code = data.get("transfer_code") != null ? String.valueOf(data.get("transfer_code")) : null;
        String status = data.get("status") != null ? String.valueOf(data.get("status")) : "pending";
        return new TransferResult(code, status);
    }
}
