-- Additive NIA Ghana Card API check metadata on verification cases (NFR-28, Ghana Act 843)
-- Never stores raw Ghana Card numbers or unmasked third-party payloads.
ALTER TABLE verification.verification_case
    ADD COLUMN IF NOT EXISTS nia_check_outcome VARCHAR(32),
    ADD COLUMN IF NOT EXISTS nia_check_provider VARCHAR(32),
    ADD COLUMN IF NOT EXISTS nia_check_reference VARCHAR(128),
    ADD COLUMN IF NOT EXISTS nia_checked_at TIMESTAMPTZ;
