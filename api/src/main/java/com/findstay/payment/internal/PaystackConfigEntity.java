package com.findstay.payment.internal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "paystack_config", schema = "payment")
class PaystackConfigEntity {

    static final String DEFAULT_ID = "default";

    @Id
    @Column(name = "id", nullable = false, length = 32)
    private String id;

    @Column(name = "mode", nullable = false, length = 16)
    private String mode;

    @Column(name = "public_key", length = 160)
    private String publicKey;

    @Column(name = "secret_key_encrypted", columnDefinition = "bytea")
    private byte[] secretKeyEncrypted;

    @Column(name = "webhook_secret_encrypted", columnDefinition = "bytea")
    private byte[] webhookSecretEncrypted;

    @Column(name = "secret_key_hint", length = 32)
    private String secretKeyHint;

    @Column(name = "webhook_secret_hint", length = 32)
    private String webhookSecretHint;

    @Column(name = "updated_by_user_id")
    private UUID updatedByUserId;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected PaystackConfigEntity() {
    }

    PaystackConfigEntity(String id, String mode, Instant updatedAt) {
        this.id = id;
        this.mode = mode;
        this.updatedAt = updatedAt;
    }

    String getId() {
        return id;
    }

    String getMode() {
        return mode;
    }

    String getPublicKey() {
        return publicKey;
    }

    byte[] getSecretKeyEncrypted() {
        return secretKeyEncrypted == null ? null : secretKeyEncrypted.clone();
    }

    byte[] getWebhookSecretEncrypted() {
        return webhookSecretEncrypted == null ? null : webhookSecretEncrypted.clone();
    }

    String getSecretKeyHint() {
        return secretKeyHint;
    }

    String getWebhookSecretHint() {
        return webhookSecretHint;
    }

    UUID getUpdatedByUserId() {
        return updatedByUserId;
    }

    Instant getUpdatedAt() {
        return updatedAt;
    }

    void update(
            String mode,
            String publicKey,
            byte[] secretKeyEncrypted,
            String secretKeyHint,
            byte[] webhookSecretEncrypted,
            String webhookSecretHint,
            UUID updatedByUserId,
            Instant updatedAt
    ) {
        this.mode = mode;
        this.publicKey = publicKey;
        if (secretKeyEncrypted != null) {
            this.secretKeyEncrypted = secretKeyEncrypted.clone();
            this.secretKeyHint = secretKeyHint;
        }
        if (webhookSecretEncrypted != null) {
            this.webhookSecretEncrypted = webhookSecretEncrypted.clone();
            this.webhookSecretHint = webhookSecretHint;
        }
        this.updatedByUserId = updatedByUserId;
        this.updatedAt = updatedAt;
    }
}
