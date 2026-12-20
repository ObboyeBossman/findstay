-- =====================================================================
-- FindStay V1_40 — Sprint 3 owner payouts & Paystack settlement (S3-02)
-- =====================================================================

CREATE SCHEMA IF NOT EXISTS payout;

CREATE TABLE IF NOT EXISTS payout.payout (
    id                      UUID PRIMARY KEY,
    booking_id              UUID NOT NULL UNIQUE,
    organization_id         UUID NOT NULL,
    property_id             UUID NOT NULL,
    property_name           VARCHAR(200) NOT NULL,
    owner_user_id           UUID,
    gross_amount_pesewas    BIGINT NOT NULL CHECK (gross_amount_pesewas >= 0),
    platform_fee_pesewas    BIGINT NOT NULL DEFAULT 0 CHECK (platform_fee_pesewas >= 0),
    net_amount_pesewas      BIGINT NOT NULL CHECK (net_amount_pesewas >= 0),
    currency                VARCHAR(8) NOT NULL DEFAULT 'GHS',
    status                  VARCHAR(32) NOT NULL,
    paystack_recipient_code VARCHAR(120),
    paystack_transfer_code  VARCHAR(120),
    transfer_reference      VARCHAR(120) UNIQUE,
    attempts                INTEGER NOT NULL DEFAULT 0,
    next_retry_at           TIMESTAMPTZ,
    failure_reason          VARCHAR(500),
    scheduled_for           TIMESTAMPTZ NOT NULL,
    settled_at              TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL,
    updated_at              TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_payout_org_created
    ON payout.payout (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payout_status_schedule
    ON payout.payout (status, scheduled_for);

CREATE INDEX IF NOT EXISTS idx_payout_status_retry
    ON payout.payout (status, next_retry_at);

CREATE TABLE IF NOT EXISTS payout.paystack_transfer_event (
    id                 UUID PRIMARY KEY,
    transfer_code      VARCHAR(120),
    transfer_reference VARCHAR(120),
    event_key          VARCHAR(200) NOT NULL UNIQUE,
    event_type         VARCHAR(64) NOT NULL,
    payload_json       JSONB,
    processed_at       TIMESTAMPTZ NOT NULL
);

GRANT USAGE ON SCHEMA payout TO findstay_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA payout TO findstay_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA payout
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO findstay_app;
