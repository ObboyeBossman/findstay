-- Additive migration: support separate Ghana Card front & back verification
-- documents while preserving legacy document_type values for existing rows.

ALTER TABLE verification.verification_document
    DROP CONSTRAINT IF EXISTS verification_document_document_type_check;

ALTER TABLE verification.verification_document
    ADD CONSTRAINT verification_document_document_type_check
        CHECK (document_type IN (
            'GHANA_CARD_FRONT',
            'GHANA_CARD_BACK',
            'GHANA_CARD',
            'OWNERSHIP_PROOF',
            'GTA_LICENCE'
        ));
