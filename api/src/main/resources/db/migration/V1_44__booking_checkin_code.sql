-- Replace permanent organization-wide QR check-in with per-booking 6-digit check-in codes
ALTER TABLE booking.booking
    ADD COLUMN IF NOT EXISTS checkin_code_hash       VARCHAR(128),
    ADD COLUMN IF NOT EXISTS checkin_code_expires_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS checkin_code_attempts   INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS checkin_code_locked     BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS checkin_code_used_at    TIMESTAMPTZ;
