-- =====================================================================
-- FindStay V1_25 — Sprint 2 escrow payments, charges & append-only ledger
-- Stories: S2-09, S2-10, S2-11 (Sprint 2 reserved range V1_20..V1_39)
-- Additive-only (C1, C2):
--   1. Creates payment.charge (decoupled via source_type + source_id).
--   2. Creates payment.payment_transaction (hosted checkout; no card PAN/CVV).
--   3. Creates payment.ledger_entry (append-only escrow ledger; no UPDATE/DELETE for findstay_app).
--   4. Creates payment.webhook_event (unique provider_event_id for idempotency).
--   5. Seeds payment.* permissions and fee/live-mode platform settings idempotently.
-- =====================================================================

CREATE SCHEMA IF NOT EXISTS payment;

CREATE TABLE IF NOT EXISTS payment.charge (
    id                       UUID         NOT NULL,
    organization_id          UUID         NOT NULL,
    property_id              UUID,
    source_type              VARCHAR(32)  NOT NULL,
    source_id                UUID         NOT NULL,
    payer_user_id            UUID         NOT NULL,
    subtotal_pesewas         BIGINT       NOT NULL,
    convenience_fee_pesewas  BIGINT       NOT NULL DEFAULT 0,
    commission_pesewas       BIGINT       NOT NULL DEFAULT 0,
    total_pesewas            BIGINT       NOT NULL,
    currency                 VARCHAR(3)   NOT NULL DEFAULT 'GHS',
    status                   VARCHAR(32)  NOT NULL,
    settled_at               TIMESTAMPTZ,
    created_at               TIMESTAMPTZ  NOT NULL,
    updated_at               TIMESTAMPTZ  NOT NULL,
    CONSTRAINT charge_pkey PRIMARY KEY (id),
    CONSTRAINT charge_source_key UNIQUE (source_type, source_id),
    CONSTRAINT charge_currency_check CHECK (currency = 'GHS'),
    CONSTRAINT charge_subtotal_check CHECK (subtotal_pesewas >= 0),
    CONSTRAINT charge_convenience_check CHECK (convenience_fee_pesewas >= 0),
    CONSTRAINT charge_commission_check CHECK (commission_pesewas >= 0),
    CONSTRAINT charge_total_check CHECK (total_pesewas >= 0),
    CONSTRAINT charge_status_check CHECK (status IN ('OPEN', 'PAID', 'CANCELLED', 'REFUNDED'))
);

CREATE INDEX IF NOT EXISTS idx_charge_org_created
    ON payment.charge (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_charge_payer_created
    ON payment.charge (payer_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment.payment_transaction (
    id                 UUID          NOT NULL,
    charge_id          UUID          NOT NULL,
    provider           VARCHAR(32)   NOT NULL,
    provider_reference VARCHAR(120)  NOT NULL,
    channel            VARCHAR(32)   NOT NULL,
    authorization_url  TEXT,
    amount_pesewas     BIGINT        NOT NULL,
    currency           VARCHAR(3)    NOT NULL DEFAULT 'GHS',
    status             VARCHAR(32)   NOT NULL,
    failure_reason     VARCHAR(500),
    verified_at        TIMESTAMPTZ,
    created_at         TIMESTAMPTZ   NOT NULL,
    updated_at         TIMESTAMPTZ   NOT NULL,
    CONSTRAINT payment_transaction_pkey PRIMARY KEY (id),
    CONSTRAINT payment_transaction_charge_fkey
        FOREIGN KEY (charge_id) REFERENCES payment.charge (id),
    CONSTRAINT payment_transaction_reference_key UNIQUE (provider_reference),
    CONSTRAINT payment_transaction_amount_check CHECK (amount_pesewas >= 0),
    CONSTRAINT payment_transaction_currency_check CHECK (currency = 'GHS'),
    CONSTRAINT payment_transaction_status_check CHECK (
        status IN ('INITIALIZED', 'SUCCEEDED', 'FAILED', 'ABANDONED')
    )
);

CREATE INDEX IF NOT EXISTS idx_payment_tx_charge_created
    ON payment.payment_transaction (charge_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment.ledger_entry (
    id               UUID          NOT NULL,
    charge_id        UUID          NOT NULL,
    organization_id  UUID          NOT NULL,
    property_id      UUID,
    booking_id       UUID,
    entry_type       VARCHAR(40)   NOT NULL,
    direction        VARCHAR(16)   NOT NULL,
    amount_pesewas   BIGINT        NOT NULL,
    currency         VARCHAR(3)    NOT NULL DEFAULT 'GHS',
    reference        VARCHAR(160)  NOT NULL,
    created_at       TIMESTAMPTZ   NOT NULL,
    CONSTRAINT ledger_entry_pkey PRIMARY KEY (id),
    CONSTRAINT ledger_entry_charge_fkey
        FOREIGN KEY (charge_id) REFERENCES payment.charge (id),
    CONSTRAINT ledger_entry_ref_type_key UNIQUE (reference, entry_type),
    CONSTRAINT ledger_entry_amount_check CHECK (amount_pesewas >= 0),
    CONSTRAINT ledger_entry_currency_check CHECK (currency = 'GHS'),
    CONSTRAINT ledger_entry_direction_check CHECK (direction IN ('CREDIT', 'DEBIT')),
    CONSTRAINT ledger_entry_type_check CHECK (
        entry_type IN (
            'GUEST_PAYMENT_HELD',
            'PLATFORM_COMMISSION',
            'CONVENIENCE_FEE',
            'ESCROW_RELEASE_PAYOUT',
            'REFUND_REVERSAL'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_ledger_entry_charge_created
    ON payment.ledger_entry (charge_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_ledger_entry_booking
    ON payment.ledger_entry (booking_id)
    WHERE booking_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS payment.webhook_event (
    id                 UUID          NOT NULL,
    provider           VARCHAR(32)   NOT NULL,
    provider_event_id  VARCHAR(200)  NOT NULL,
    event_type         VARCHAR(64)   NOT NULL,
    signature_valid    BOOLEAN       NOT NULL,
    payload_json       JSONB,
    processed_at       TIMESTAMPTZ   NOT NULL,
    CONSTRAINT webhook_event_pkey PRIMARY KEY (id),
    CONSTRAINT webhook_event_provider_event_key UNIQUE (provider, provider_event_id)
);

-- Seed payment.* permissions (Extension Seam 6)
INSERT INTO identity.permission (id, code, description) VALUES
    ('01a26025-0000-7001-8000-000000000001', 'payment.checkout', 'Initiate checkout and verify own payments'),
    ('01a26025-0000-7002-8000-000000000002', 'payment.read',     'Read payment charges and escrow status within scope')
ON CONFLICT (code) DO NOTHING;

INSERT INTO identity.role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM (VALUES
    ('GUEST', 'payment.checkout'),
    ('GUEST', 'payment.read'),
    ('OWNER', 'payment.checkout'),
    ('OWNER', 'payment.read'),
    ('STAFF', 'payment.read'),
    ('ADMIN', 'payment.read')
) AS m (role_code, permission_code)
JOIN identity.role r ON r.code = m.role_code
JOIN identity.permission p ON p.code = m.permission_code
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Seed payment settings (Extension Seam 7 — J-03 default 0% fees and live mode off)
INSERT INTO admin.platform_setting (key, value, description, is_feature_flag, updated_by_user_id, updated_at) VALUES
    ('payment.commission_bps', '0', 'Host commission in basis points (100 bps = 1%). J-03 default 0 until decided.', false, NULL, now()),
    ('payment.convenience_fee_bps', '0', 'Guest convenience fee in basis points (100 bps = 1%). J-03 default 0 until decided.', false, NULL, now()),
    ('payments.live_mode', 'false', 'Gates live Paystack real-money charges; keep false until owner verification is active.', true, NULL, now())
ON CONFLICT (key) DO NOTHING;

-- Least-privilege grants: payment.ledger_entry is strictly APPEND-ONLY (no UPDATE/DELETE)
GRANT USAGE ON SCHEMA payment TO findstay_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON payment.charge, payment.payment_transaction, payment.webhook_event TO findstay_app;
GRANT SELECT, INSERT ON payment.ledger_entry TO findstay_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA payment
    GRANT SELECT, INSERT ON TABLES TO findstay_app;
