package com.findstay.payment.api;

/**
 * Runtime Paystack credentials resolver consumed by {@code payment} and {@code payout}.
 * Reads admin-configured encrypted keys from the database first, falling back to
 * {@code findstay.paystack.*} environment properties.
 */
public interface PaystackCredentialsProvider {

    String getSecretKey();

    String getWebhookSecret();

    String getPublicKey();

    boolean isLiveConfigured();
}
