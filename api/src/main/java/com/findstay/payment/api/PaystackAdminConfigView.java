package com.findstay.payment.api;

import java.time.Instant;

/**
 * Safe admin view of the Paystack integration configuration.
 * Never exposes raw secret keys or webhook secrets.
 */
public record PaystackAdminConfigView(
        String mode,
        boolean liveConfigured,
        String source,
        String publicKey,
        boolean secretKeyConfigured,
        String secretKeyHint,
        boolean webhookSecretConfigured,
        String webhookSecretHint,
        Instant updatedAt
) {
}
