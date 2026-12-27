-- Unique manager check-in QR token per property organisation for escrow release on check-in
ALTER TABLE organization.organization
    ADD COLUMN IF NOT EXISTS checkin_qr_token VARCHAR(64);

UPDATE organization.organization
SET checkin_qr_token = 'FS-CHK-' || upper(substr(md5(id::text || clock_timestamp()::text || random()::text), 1, 12))
WHERE checkin_qr_token IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_organization_checkin_qr_token
    ON organization.organization (checkin_qr_token)
    WHERE checkin_qr_token IS NOT NULL;
