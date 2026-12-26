-- =====================================================================
-- FindStay V1_24 — Sprint 2 booking lifecycle, status history & holds
-- Stories: S2-05, S2-06, S2-07, S2-08 (Sprint 2 reserved range V1_20..V1_39)
-- Additive-only (C1, C2):
--   1. Widens availability.availability_block reason CHECK to add HOLD & BOOKING
--      (Extension Seam 1 — keeps GiST overlap exclusion unchanged).
--   2. Creates booking.booking and booking.booking_status_history.
--   3. Seeds booking.* permissions and platform settings idempotently.
-- =====================================================================

-- 1. Widen Extension Seam 1 reason CHECK additively
ALTER TABLE availability.availability_block
    DROP CONSTRAINT IF EXISTS availability_block_reason_check;

ALTER TABLE availability.availability_block
    ADD CONSTRAINT availability_block_reason_check
        CHECK (reason IN ('OWNER_BLOCK', 'HOLD', 'BOOKING'));

-- 2. Booking schema & tables
CREATE SCHEMA IF NOT EXISTS booking;

CREATE TABLE IF NOT EXISTS booking.booking (
    id                       UUID          NOT NULL,
    organization_id          UUID          NOT NULL,
    property_id              UUID          NOT NULL,
    property_name            VARCHAR(200)  NOT NULL,
    property_town            VARCHAR(120),
    unit_id                  UUID          NOT NULL,
    unit_name                VARCHAR(160)  NOT NULL,
    guest_user_id            UUID          NOT NULL,
    guest_email              VARCHAR(320),
    guest_phone              VARCHAR(40),
    owner_user_id            UUID,
    check_in_date            DATE          NOT NULL,
    check_out_date           DATE          NOT NULL,
    nights                   INTEGER       NOT NULL,
    guests_count             INTEGER       NOT NULL,
    nightly_rate_pesewas     BIGINT        NOT NULL,
    subtotal_pesewas         BIGINT        NOT NULL,
    convenience_fee_pesewas  BIGINT        NOT NULL DEFAULT 0,
    total_pesewas            BIGINT        NOT NULL,
    currency                 VARCHAR(8)    NOT NULL DEFAULT 'GHS',
    status                   VARCHAR(32)   NOT NULL,
    payment_status           VARCHAR(32)   NOT NULL DEFAULT 'UNPAID',
    availability_block_id    UUID,
    payment_expires_at       TIMESTAMPTZ,
    guest_note               VARCHAR(1000),
    decision_reason          VARCHAR(500),
    cancelled_by_role        VARCHAR(32),
    checked_in_at            TIMESTAMPTZ,
    checked_out_at           TIMESTAMPTZ,
    completed_at             TIMESTAMPTZ,
    created_at               TIMESTAMPTZ   NOT NULL,
    updated_at               TIMESTAMPTZ   NOT NULL,
    CONSTRAINT booking_pkey PRIMARY KEY (id),
    CONSTRAINT booking_date_range_check CHECK (check_out_date > check_in_date),
    CONSTRAINT booking_nights_check CHECK (nights > 0),
    CONSTRAINT booking_guests_check CHECK (guests_count > 0),
    CONSTRAINT booking_rate_check CHECK (nightly_rate_pesewas >= 0),
    CONSTRAINT booking_subtotal_check CHECK (subtotal_pesewas >= 0),
    CONSTRAINT booking_fee_check CHECK (convenience_fee_pesewas >= 0),
    CONSTRAINT booking_total_check CHECK (total_pesewas >= 0),
    CONSTRAINT booking_status_check CHECK (
        status IN (
            'PENDING',
            'AWAITING_PAYMENT',
            'CONFIRMED',
            'CHECKED_IN',
            'CHECKED_OUT',
            'COMPLETED',
            'DECLINED',
            'CANCELLED',
            'EXPIRED'
        )
    ),
    CONSTRAINT booking_payment_status_check CHECK (
        payment_status IN ('UNPAID', 'PENDING', 'PAID', 'FAILED', 'REFUNDED')
    )
);

CREATE INDEX IF NOT EXISTS idx_booking_guest_created
    ON booking.booking (guest_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_booking_org_created
    ON booking.booking (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_booking_unit_status_dates
    ON booking.booking (unit_id, status, check_in_date, check_out_date);

CREATE INDEX IF NOT EXISTS idx_booking_status_expiry
    ON booking.booking (status, payment_expires_at)
    WHERE status = 'AWAITING_PAYMENT';

CREATE TABLE IF NOT EXISTS booking.booking_status_history (
    id             UUID         NOT NULL,
    booking_id     UUID         NOT NULL,
    from_status    VARCHAR(32),
    to_status      VARCHAR(32)  NOT NULL,
    actor_user_id  UUID,
    actor_role     VARCHAR(32),
    reason         VARCHAR(500),
    created_at     TIMESTAMPTZ  NOT NULL,
    CONSTRAINT booking_status_history_pkey PRIMARY KEY (id),
    CONSTRAINT booking_status_history_booking_fkey
        FOREIGN KEY (booking_id) REFERENCES booking.booking (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_booking_status_history_booking
    ON booking.booking_status_history (booking_id, created_at ASC);

-- 3. Seed booking.* permissions (Extension Seam 6)
INSERT INTO identity.permission (id, code, description) VALUES
    ('01a26024-0000-7001-8000-000000000001', 'booking.request', 'Submit a booking request for a stay'),
    ('01a26024-0000-7002-8000-000000000002', 'booking.read',    'Read bookings within authorised scope'),
    ('01a26024-0000-7003-8000-000000000003', 'booking.decide',  'Accept or decline booking requests'),
    ('01a26024-0000-7004-8000-000000000004', 'booking.cancel',  'Cancel bookings within authorised scope')
ON CONFLICT (code) DO NOTHING;

INSERT INTO identity.role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM (VALUES
    ('GUEST', 'booking.request'),
    ('GUEST', 'booking.read'),
    ('GUEST', 'booking.cancel'),
    ('OWNER', 'booking.request'),
    ('OWNER', 'booking.read'),
    ('OWNER', 'booking.decide'),
    ('OWNER', 'booking.cancel'),
    ('STAFF', 'booking.request'),
    ('STAFF', 'booking.read'),
    ('STAFF', 'booking.decide'),
    ('STAFF', 'booking.cancel'),
    ('ADMIN', 'booking.read'),
    ('ADMIN', 'booking.cancel')
) AS m (role_code, permission_code)
JOIN identity.role r ON r.code = m.role_code
JOIN identity.permission p ON p.code = m.permission_code
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 4. Seed booking platform settings (Extension Seam 7)
INSERT INTO admin.platform_setting (key, value, description, is_feature_flag, updated_by_user_id, updated_at) VALUES
    ('booking.cancel_confirmed_enabled', 'false', 'Enables cancelling CONFIRMED bookings (dark until Sprint 3 policy/refunds).', true, NULL, now()),
    ('booking.payment_window_minutes', '30', 'Minutes a guest has to pay once an owner accepts a booking request (P-03).', false, NULL, now())
ON CONFLICT (key) DO NOTHING;

-- 5. Least-privilege grants for findstay_app
GRANT USAGE ON SCHEMA booking TO findstay_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA booking TO findstay_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA booking
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO findstay_app;
