-- Additive: outcome of the Ghana Card image check. Stores no card numbers, names or images.
ALTER TABLE verification.verification_case
    ADD COLUMN IF NOT EXISTS document_check_outcome VARCHAR(32),
    ADD COLUMN IF NOT EXISTS document_check_provider VARCHAR(32);
