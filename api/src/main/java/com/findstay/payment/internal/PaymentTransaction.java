package com.findstay.payment.internal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/** Hosted checkout transaction attempt (zero card PAN/CVV/PIN ever persisted). */
@Entity
@Table(name = "payment_transaction", schema = "payment")
class PaymentTransaction {

    static final String PROVIDER_PAYSTACK = "PAYSTACK";
    static final String STATUS_INITIALIZED = "INITIALIZED";
    static final String STATUS_SUCCEEDED = "SUCCEEDED";
    static final String STATUS_FAILED = "FAILED";

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "charge_id", nullable = false, updatable = false)
    private UUID chargeId;

    @Column(name = "provider", nullable = false, length = 32)
    private String provider;

    @Column(name = "provider_reference", nullable = false, unique = true, length = 120)
    private String providerReference;

    @Column(name = "channel", nullable = false, length = 32)
    private String channel;

    @Column(name = "authorization_url")
    private String authorizationUrl;

    @Column(name = "amount_pesewas", nullable = false)
    private long amountPesewas;

    @Column(name = "currency", nullable = false, length = 3)
    private String currency;

    @Column(name = "status", nullable = false, length = 32)
    private String status;

    @Column(name = "failure_reason", length = 500)
    private String failureReason;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected PaymentTransaction() {
    }

    PaymentTransaction(
            UUID id,
            UUID chargeId,
            String providerReference,
            String channel,
            String authorizationUrl,
            long amountPesewas,
            Instant now
    ) {
        this.id = id;
        this.chargeId = chargeId;
        this.provider = PROVIDER_PAYSTACK;
        this.providerReference = providerReference;
        this.channel = channel;
        this.authorizationUrl = authorizationUrl;
        this.amountPesewas = amountPesewas;
        this.currency = "GHS";
        this.status = STATUS_INITIALIZED;
        this.createdAt = now;
        this.updatedAt = now;
    }

    void markSucceeded(String channel, Instant now) {
        this.status = STATUS_SUCCEEDED;
        if (channel != null && !channel.isBlank()) {
            this.channel = channel;
        }
        this.failureReason = null;
        this.verifiedAt = now;
        this.updatedAt = now;
    }

    void markFailed(String reason, Instant now) {
        this.status = STATUS_FAILED;
        this.failureReason = reason != null && reason.length() > 500 ? reason.substring(0, 500) : reason;
        this.verifiedAt = now;
        this.updatedAt = now;
    }

    UUID getId() { return id; }
    UUID getChargeId() { return chargeId; }
    String getProvider() { return provider; }
    String getProviderReference() { return providerReference; }
    String getChannel() { return channel; }
    String getAuthorizationUrl() { return authorizationUrl; }
    long getAmountPesewas() { return amountPesewas; }
    String getCurrency() { return currency; }
    String getStatus() { return status; }
    String getFailureReason() { return failureReason; }
    Instant getVerifiedAt() { return verifiedAt; }
    Instant getCreatedAt() { return createdAt; }
    Instant getUpdatedAt() { return updatedAt; }
}
