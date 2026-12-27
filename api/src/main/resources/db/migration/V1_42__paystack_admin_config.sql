-- Additive Paystack admin configuration table (encrypted secret keys at rest via AES-256-GCM)
CREATE TABLE IF NOT EXISTS payment.paystack_config (
    id                       VARCHAR(32)  PRIMARY KEY,
    mode                     VARCHAR(16)  NOT NULL DEFAULT 'TEST',
    public_key               VARCHAR(160),
    secret_key_encrypted     BYTEA,
    webhook_secret_encrypted BYTEA,
    secret_key_hint          VARCHAR(32),
    webhook_secret_hint      VARCHAR(32),
    updated_by_user_id       UUID,
    updated_at               TIMESTAMPTZ  NOT NULL,
    CONSTRAINT paystack_config_mode_check CHECK (mode IN ('TEST', 'LIVE'))
);

GRANT SELECT, INSERT, UPDATE, DELETE ON payment.paystack_config TO findstay_app;
