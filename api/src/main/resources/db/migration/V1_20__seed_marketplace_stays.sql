-- =====================================================================
-- FindStay V1_20 — Seed curated Ghana marketplace stays
--
-- Replaces the temporary frontend mock stays (formerly in demoStays.ts)
-- with real database records across Takoradi, Accra, Kumasi, Cape Coast,
-- Tema, and Aburi so /api/v1/properties serves 100% database-backed data.
--
-- Additive and idempotent: deterministic UUIDv7 IDs and ON CONFLICT DO NOTHING.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Verified curated owner organisation for seeded stays
-- ---------------------------------------------------------------------
INSERT INTO organization.organization (
    id, name, display_name, contact_email, contact_phone,
    verification_status, created_at, updated_at
) VALUES (
    '01a1e6cd-a820-7000-bf00-000000000001',
    'FindStay Curated Stays Ltd',
    'FindStay Curated Stays',
    'curated@findstay.gh',
    '+233302000100',
    'APPROVED',
    '2026-12-01T10:00:00Z',
    '2026-12-01T10:00:00Z'
) ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------
-- 2. Areas across Accra, Kumasi, Cape Coast, Tema, Aburi & Takoradi
-- ---------------------------------------------------------------------
INSERT INTO listing.area (id, name, is_active) VALUES
    ('01a1e6cd-a820-7001-bf00-000000000001', 'Cantonments', true),
    ('01a1e6cd-a820-7001-bf00-000000000002', 'Osu', true),
    ('01a1e6cd-a820-7001-bf00-000000000003', 'Airport Hills', true),
    ('01a1e6cd-a820-7001-bf00-000000000004', 'East Legon', true),
    ('01a1e6cd-a820-7001-bf00-000000000005', 'Labone', true),
    ('01a1e6cd-a820-7001-bf00-000000000006', 'Ridge', true),
    ('01a1e6cd-a820-7001-bf00-000000000007', 'Roman Ridge', true),
    ('01a1e6cd-a820-7001-bf00-000000000008', 'Ahodwo', true),
    ('01a1e6cd-a820-7001-bf00-000000000009', 'Nhyiaeso', true),
    ('01a1e6cd-a820-7001-bf00-00000000000a', 'Ayeduase', true),
    ('01a1e6cd-a820-7001-bf00-00000000000b', 'Bomso', true),
    ('01a1e6cd-a820-7001-bf00-00000000000c', 'Danyame', true),
    ('01a1e6cd-a820-7001-bf00-00000000000d', 'Santasi', true),
    ('01a1e6cd-a820-7001-bf00-00000000000e', 'Elmina Coast', true),
    ('01a1e6cd-a820-7001-bf00-00000000000f', 'Bakaano', true),
    ('01a1e6cd-a820-7001-bf00-000000000010', 'Amamoma', true),
    ('01a1e6cd-a820-7001-bf00-000000000011', 'Pedu', true),
    ('01a1e6cd-a820-7001-bf00-000000000012', 'Abura', true),
    ('01a1e6cd-a820-7001-bf00-000000000013', 'Victoria Park', true),
    ('01a1e6cd-a820-7001-bf00-000000000014', 'Community 11', true),
    ('01a1e6cd-a820-7001-bf00-000000000015', 'Community 2', true),
    ('01a1e6cd-a820-7001-bf00-000000000016', 'Sakumono', true),
    ('01a1e6cd-a820-7001-bf00-000000000017', 'Community 6', true),
    ('01a1e6cd-a820-7001-bf00-000000000018', 'Community 25', true),
    ('01a1e6cd-a820-7001-bf00-000000000019', 'Community 1', true),
    ('01a1e6cd-a820-7001-bf00-00000000001a', 'Botanical Gardens Ridge', true),
    ('01a1e6cd-a820-7001-bf00-00000000001b', 'Peduase', true),
    ('01a1e6cd-a820-7001-bf00-00000000001c', 'Aburi Central', true),
    ('01a1e6cd-a820-7001-bf00-00000000001d', 'Kitase', true),
    ('01a1e6cd-a820-7001-bf00-00000000001e', 'Tutu', true)
ON CONFLICT (name) DO NOTHING;

-- ---------------------------------------------------------------------
-- 3. Shared public image media assets (unique by storage_key)
-- ---------------------------------------------------------------------
INSERT INTO media.media_asset (
    id, organization_id, bucket, storage_key, content_type,
    size_bytes, status, created_at, uploaded_at
) VALUES
    ('01a1e6cd-a820-7002-bf00-000000000001', '01a1e6cd-a820-7000-bf00-000000000001', 'PUBLIC_IMAGES', 'https://i.pinimg.com/736x/ea/fa/b0/eafab0acd3285548c2dc26bcf9689450.jpg', 'image/jpeg', 250000, 'READY', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z'),
    ('01a1e6cd-a820-7002-bf00-000000000002', '01a1e6cd-a820-7000-bf00-000000000001', 'PUBLIC_IMAGES', 'https://i.pinimg.com/736x/35/ee/bd/35eebd93988852766cb1cdb70bca584c.jpg', 'image/jpeg', 250000, 'READY', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z'),
    ('01a1e6cd-a820-7002-bf00-000000000003', '01a1e6cd-a820-7000-bf00-000000000001', 'PUBLIC_IMAGES', 'https://i.pinimg.com/736x/68/cd/c6/68cdc6deaba3d9f166fbaa31014ade64.jpg', 'image/jpeg', 250000, 'READY', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z'),
    ('01a1e6cd-a820-7002-bf00-000000000004', '01a1e6cd-a820-7000-bf00-000000000001', 'PUBLIC_IMAGES', 'https://i.pinimg.com/736x/f1/94/c3/f194c3171e50afeb8c94345ae4df8250.jpg', 'image/jpeg', 250000, 'READY', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z'),
    ('01a1e6cd-a820-7002-bf00-000000000005', '01a1e6cd-a820-7000-bf00-000000000001', 'PUBLIC_IMAGES', 'https://i.pinimg.com/736x/4d/8e/b3/4d8eb3b4aae0dc17ce4aa335ebe9cb8d.jpg', 'image/jpeg', 250000, 'READY', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z'),
    ('01a1e6cd-a820-7002-bf00-000000000006', '01a1e6cd-a820-7000-bf00-000000000001', 'PUBLIC_IMAGES', 'https://i.pinimg.com/736x/1a/65/96/1a65966faf515b2e8c62e32e054cd9fe.jpg', 'image/jpeg', 250000, 'READY', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z'),
    ('01a1e6cd-a820-7002-bf00-000000000007', '01a1e6cd-a820-7000-bf00-000000000001', 'PUBLIC_IMAGES', 'https://i.pinimg.com/736x/7c/95/43/7c954368950ed6972e9cfb3faec179ef.jpg', 'image/jpeg', 250000, 'READY', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z'),
    ('01a1e6cd-a820-7002-bf00-000000000008', '01a1e6cd-a820-7000-bf00-000000000001', 'PUBLIC_IMAGES', 'https://i.pinimg.com/736x/b7/e4/d5/b7e4d5da7e8bcc101100223cac08bcd4.jpg', 'image/jpeg', 250000, 'READY', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z'),
    ('01a1e6cd-a820-7002-bf00-000000000009', '01a1e6cd-a820-7000-bf00-000000000001', 'PUBLIC_IMAGES', 'https://i.pinimg.com/736x/f4/51/7d/f4517d57e12c5ca0bacd2add7c04433c.jpg', 'image/jpeg', 250000, 'READY', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z'),
    ('01a1e6cd-a820-7002-bf00-00000000000a', '01a1e6cd-a820-7000-bf00-000000000001', 'PUBLIC_IMAGES', 'https://i.pinimg.com/736x/89/2e/a0/892ea0095c64f9ca3e5578bfc77faf3c.jpg', 'image/jpeg', 250000, 'READY', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z'),
    ('01a1e6cd-a820-7002-bf00-00000000000b', '01a1e6cd-a820-7000-bf00-000000000001', 'PUBLIC_IMAGES', 'https://i.pinimg.com/736x/d4/78/fa/d478fa679cf10ed30a5acdfaea6d93e8.jpg', 'image/jpeg', 250000, 'READY', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z'),
    ('01a1e6cd-a820-7002-bf00-00000000000c', '01a1e6cd-a820-7000-bf00-000000000001', 'PUBLIC_IMAGES', 'https://i.pinimg.com/736x/0b/3f/dc/0b3fdc7b97689e569ed46c28f42e207a.jpg', 'image/jpeg', 250000, 'READY', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z'),
    ('01a1e6cd-a820-7002-bf00-00000000000d', '01a1e6cd-a820-7000-bf00-000000000001', 'PUBLIC_IMAGES', 'https://i.pinimg.com/736x/16/84/0d/16840de8cc90a826be0370cf83e4376c.jpg', 'image/jpeg', 250000, 'READY', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z'),
    ('01a1e6cd-a820-7002-bf00-00000000000e', '01a1e6cd-a820-7000-bf00-000000000001', 'PUBLIC_IMAGES', 'https://i.pinimg.com/736x/20/0a/c9/200ac9bea0adecf677f367f2a33dcdb6.jpg', 'image/jpeg', 250000, 'READY', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z'),
    ('01a1e6cd-a820-7002-bf00-00000000000f', '01a1e6cd-a820-7000-bf00-000000000001', 'PUBLIC_IMAGES', 'https://i.pinimg.com/736x/f2/53/80/f25380b6e08b9d8ab43eb68b0cc2dfb7.jpg', 'image/jpeg', 250000, 'READY', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z')
ON CONFLICT (storage_key) DO NOTHING;

-- ---------------------------------------------------------------------
-- 4. Seed 35 stays into property, property_amenity, document,
--    property_photo, unit, rate_plan, and listing
-- ---------------------------------------------------------------------
CREATE TEMP TABLE _v1_20_seed_stays (
    idx            integer      PRIMARY KEY,
    property_id    uuid         NOT NULL,
    unit_id        uuid         NOT NULL,
    rate_plan_id   uuid         NOT NULL,
    listing_id     uuid         NOT NULL,
    name           varchar      NOT NULL,
    town           varchar      NOT NULL,
    area_name      varchar      NOT NULL,
    address        varchar      NOT NULL,
    type_code      varchar      NOT NULL,
    price_pesewas  bigint       NOT NULL,
    cover_url      text         NOT NULL,
    gallery_urls   text[]       NOT NULL,
    amenities      text[]       NOT NULL,
    description    text         NOT NULL,
    published_at   timestamptz  NOT NULL
);

INSERT INTO _v1_20_seed_stays VALUES
    -- Takoradi (4 stays)
    (1, '01a1e6cd-a820-7100-bf00-000000000001', '01a1e6cd-a820-7300-bf00-000000000001', '01a1e6cd-a820-7400-bf00-000000000001', '01a1e6cd-a820-7500-bf00-000000000001',
     'Windy Ridge Glass House', 'Takoradi', 'Windy Ridge', '12 Windy Ridge Crescent', 'ENTIRE_HOUSE', 68000,
     'https://i.pinimg.com/736x/ea/fa/b0/eafab0acd3285548c2dc26bcf9689450.jpg',
     ARRAY['https://i.pinimg.com/736x/ea/fa/b0/eafab0acd3285548c2dc26bcf9689450.jpg','https://i.pinimg.com/736x/89/2e/a0/892ea0095c64f9ca3e5578bfc77faf3c.jpg','https://i.pinimg.com/736x/b7/e4/d5/b7e4d5da7e8bcc101100223cac08bcd4.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER','FREE_PARKING'],
     'Sunlit timber and glass residence with quiet landscaped gardens and fast fibre.',
     '2026-12-14T10:00:00Z'),
    (2, '01a1e6cd-a820-7100-bf00-000000000002', '01a1e6cd-a820-7300-bf00-000000000002', '01a1e6cd-a820-7400-bf00-000000000002', '01a1e6cd-a820-7500-bf00-000000000002',
     'Fijai Minimalist Studio', 'Takoradi', 'Fijai', '45 Fijai Hills Road', 'STUDIO', 24000,
     'https://i.pinimg.com/736x/7c/95/43/7c954368950ed6972e9cfb3faec179ef.jpg',
     ARRAY['https://i.pinimg.com/736x/7c/95/43/7c954368950ed6972e9cfb3faec179ef.jpg','https://i.pinimg.com/736x/4d/8e/b3/4d8eb3b4aae0dc17ce4aa335ebe9cb8d.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','KITCHENETTE'],
     'Clean contemporary studio ideal for solo business trips near town centre.',
     '2026-12-13T10:00:00Z'),
    (3, '01a1e6cd-a820-7100-bf00-000000000003', '01a1e6cd-a820-7300-bf00-000000000003', '01a1e6cd-a820-7400-bf00-000000000003', '01a1e6cd-a820-7500-bf00-000000000003',
     'Sekondi Cliffside Retreat', 'Takoradi', 'Sekondi', '9 Coastal Ridge Lane', 'SUITE', 59000,
     'https://i.pinimg.com/736x/16/84/0d/16840de8cc90a826be0370cf83e4376c.jpg',
     ARRAY['https://i.pinimg.com/736x/16/84/0d/16840de8cc90a826be0370cf83e4376c.jpg','https://i.pinimg.com/736x/20/0a/c9/200ac9bea0adecf677f367f2a33dcdb6.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER','BEACH_ACCESS'],
     'Elevated ocean-facing terrace suite overlooking Sekondi harbour breeze.',
     '2026-12-12T10:00:00Z'),
    (4, '01a1e6cd-a820-7100-bf00-000000000004', '01a1e6cd-a820-7300-bf00-000000000004', '01a1e6cd-a820-7400-bf00-000000000004', '01a1e6cd-a820-7500-bf00-000000000004',
     'Tadisco Courtyard Hostel', 'Takoradi', 'Effiakuma', '18 College View Drive', 'DOUBLE_ROOM', 18000,
     'https://i.pinimg.com/736x/f4/51/7d/f4517d57e12c5ca0bacd2add7c04433c.jpg',
     ARRAY['https://i.pinimg.com/736x/f4/51/7d/f4517d57e12c5ca0bacd2add7c04433c.jpg','https://i.pinimg.com/736x/7c/95/43/7c954368950ed6972e9cfb3faec179ef.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','SECURITY_24_7'],
     'Bright twin-share rooms with private balcony and 24/7 campus security.',
     '2026-12-11T10:00:00Z'),

    -- Accra (7 stays)
    (5, '01a1e6cd-a820-7100-bf00-000000000005', '01a1e6cd-a820-7300-bf00-000000000005', '01a1e6cd-a820-7400-bf00-000000000005', '01a1e6cd-a820-7500-bf00-000000000005',
     'Cantonments Skyline Loft', 'Accra', 'Cantonments', '22 Fifth Circular Road', 'TWO_BEDROOM_APARTMENT', 85000,
     'https://i.pinimg.com/736x/1a/65/96/1a65966faf515b2e8c62e32e054cd9fe.jpg',
     ARRAY['https://i.pinimg.com/736x/1a/65/96/1a65966faf515b2e8c62e32e054cd9fe.jpg','https://i.pinimg.com/736x/f1/94/c3/f194c3171e50afeb8c94345ae4df8250.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER','SWIMMING_POOL'],
     'Floor-to-ceiling city views with double lounge and rooftop lap pool.',
     '2026-12-10T10:00:00Z'),
    (6, '01a1e6cd-a820-7100-bf00-000000000006', '01a1e6cd-a820-7300-bf00-000000000006', '01a1e6cd-a820-7400-bf00-000000000006', '01a1e6cd-a820-7500-bf00-000000000006',
     'Osu Warm Lounge Flat', 'Accra', 'Osu', '11 Cantonments Crescent, Osu', 'ONE_BEDROOM_APARTMENT', 42000,
     'https://i.pinimg.com/736x/4d/8e/b3/4d8eb3b4aae0dc17ce4aa335ebe9cb8d.jpg',
     ARRAY['https://i.pinimg.com/736x/4d/8e/b3/4d8eb3b4aae0dc17ce4aa335ebe9cb8d.jpg','https://i.pinimg.com/736x/7c/95/43/7c954368950ed6972e9cfb3faec179ef.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','KITCHENETTE'],
     'Walkable designer apartment steps from Oxford Street cafes and galleries.',
     '2026-12-09T10:00:00Z'),
    (7, '01a1e6cd-a820-7100-bf00-000000000007', '01a1e6cd-a820-7300-bf00-000000000007', '01a1e6cd-a820-7400-bf00-000000000007', '01a1e6cd-a820-7500-bf00-000000000007',
     'Airport Hills Cantilever Villa', 'Accra', 'Airport Hills', '7 Silk Cotton Street', 'ENTIRE_HOUSE', 120000,
     'https://i.pinimg.com/736x/35/ee/bd/35eebd93988852766cb1cdb70bca584c.jpg',
     ARRAY['https://i.pinimg.com/736x/35/ee/bd/35eebd93988852766cb1cdb70bca584c.jpg','https://i.pinimg.com/736x/ea/fa/b0/eafab0acd3285548c2dc26bcf9689450.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER','SECURITY_24_7'],
     'Architectural 4-bed lawn villa minutes from Kotoka International Airport.',
     '2026-12-08T10:00:00Z'),
    (8, '01a1e6cd-a820-7100-bf00-000000000008', '01a1e6cd-a820-7300-bf00-000000000008', '01a1e6cd-a820-7400-bf00-000000000008', '01a1e6cd-a820-7500-bf00-000000000008',
     'East Legon Atrium Suite', 'Accra', 'East Legon', '30 Boundary Road', 'SUITE', 56000,
     'https://i.pinimg.com/736x/89/2e/a0/892ea0095c64f9ca3e5578bfc77faf3c.jpg',
     ARRAY['https://i.pinimg.com/736x/89/2e/a0/892ea0095c64f9ca3e5578bfc77faf3c.jpg','https://i.pinimg.com/736x/d4/78/fa/d478fa679cf10ed30a5acdfaea6d93e8.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER'],
     'Open-plan boutique suite with private work nook and courtyard café access.',
     '2026-12-07T10:00:00Z'),
    (9, '01a1e6cd-a820-7100-bf00-000000000009', '01a1e6cd-a820-7300-bf00-000000000009', '01a1e6cd-a820-7400-bf00-000000000009', '01a1e6cd-a820-7500-bf00-000000000009',
     'Labone Wood-Slat Room', 'Accra', 'Labone', '15 Labone Link', 'STUDIO', 34000,
     'https://i.pinimg.com/736x/b7/e4/d5/b7e4d5da7e8bcc101100223cac08bcd4.jpg',
     ARRAY['https://i.pinimg.com/736x/b7/e4/d5/b7e4d5da7e8bcc101100223cac08bcd4.jpg','https://i.pinimg.com/736x/0b/3f/dc/0b3fdc7b97689e569ed46c28f42e207a.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING'],
     'Calm natural timber studio tucked inside leafy Labone residential lane.',
     '2026-12-06T10:00:00Z'),
    (10, '01a1e6cd-a820-7100-bf00-00000000000a', '01a1e6cd-a820-7300-bf00-00000000000a', '01a1e6cd-a820-7400-bf00-00000000000a', '01a1e6cd-a820-7500-bf00-00000000000a',
     'Ridge Panoramic Residence', 'Accra', 'Ridge', '4 Ambassador Drive', 'SUITE', 78000,
     'https://i.pinimg.com/736x/d4/78/fa/d478fa679cf10ed30a5acdfaea6d93e8.jpg',
     ARRAY['https://i.pinimg.com/736x/d4/78/fa/d478fa679cf10ed30a5acdfaea6d93e8.jpg','https://i.pinimg.com/736x/1a/65/96/1a65966faf515b2e8c62e32e054cd9fe.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER','FREE_PARKING'],
     'Executive high-floor suite tailored for diplomatic and consulting stays.',
     '2026-12-05T10:00:00Z'),
    (11, '01a1e6cd-a820-7100-bf00-00000000000b', '01a1e6cd-a820-7300-bf00-00000000000b', '01a1e6cd-a820-7400-bf00-00000000000b', '01a1e6cd-a820-7500-bf00-00000000000b',
     'Roman Ridge Double Loft', 'Accra', 'Roman Ridge', '16 Onyx Close', 'TWO_BEDROOM_APARTMENT', 69000,
     'https://i.pinimg.com/736x/f1/94/c3/f194c3171e50afeb8c94345ae4df8250.jpg',
     ARRAY['https://i.pinimg.com/736x/f1/94/c3/f194c3171e50afeb8c94345ae4df8250.jpg','https://i.pinimg.com/736x/4d/8e/b3/4d8eb3b4aae0dc17ce4aa335ebe9cb8d.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER'],
     'Airy mezzanine living room with two en-suite bedrooms and gated parking.',
     '2026-12-04T10:00:00Z'),

    -- Kumasi (6 stays)
    (12, '01a1e6cd-a820-7100-bf00-00000000000c', '01a1e6cd-a820-7300-bf00-00000000000c', '01a1e6cd-a820-7400-bf00-00000000000c', '01a1e6cd-a820-7500-bf00-00000000000c',
     'Ahodwo Stone House', 'Kumasi', 'Ahodwo', '21 Royal Palm Avenue', 'ENTIRE_HOUSE', 52000,
     'https://i.pinimg.com/736x/68/cd/c6/68cdc6deaba3d9f166fbaa31014ade64.jpg',
     ARRAY['https://i.pinimg.com/736x/68/cd/c6/68cdc6deaba3d9f166fbaa31014ade64.jpg','https://i.pinimg.com/736x/ea/fa/b0/eafab0acd3285548c2dc26bcf9689450.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER','FREE_PARKING'],
     'Warm stone and teak family residence in quiet Ahodwo estates.',
     '2026-12-14T09:00:00Z'),
    (13, '01a1e6cd-a820-7100-bf00-00000000000d', '01a1e6cd-a820-7300-bf00-00000000000d', '01a1e6cd-a820-7400-bf00-00000000000d', '01a1e6cd-a820-7500-bf00-00000000000d',
     'Nhyiaeso Boutique Suite', 'Kumasi', 'Nhyiaeso', '8 Heritage Drive', 'SUITE', 38000,
     'https://i.pinimg.com/736x/0b/3f/dc/0b3fdc7b97689e569ed46c28f42e207a.jpg',
     ARRAY['https://i.pinimg.com/736x/0b/3f/dc/0b3fdc7b97689e569ed46c28f42e207a.jpg','https://i.pinimg.com/736x/7c/95/43/7c954368950ed6972e9cfb3faec179ef.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER'],
     'Refined king suite near Rattray Park with reliable power and fibre internet.',
     '2026-12-13T09:00:00Z'),
    (14, '01a1e6cd-a820-7100-bf00-00000000000e', '01a1e6cd-a820-7300-bf00-00000000000e', '01a1e6cd-a820-7400-bf00-00000000000e', '01a1e6cd-a820-7500-bf00-00000000000e',
     'Ayeduase Campus Suites', 'Kumasi', 'Ayeduase', '3 KNUST South Gate', 'DOUBLE_ROOM', 16000,
     'https://i.pinimg.com/736x/7c/95/43/7c954368950ed6972e9cfb3faec179ef.jpg',
     ARRAY['https://i.pinimg.com/736x/7c/95/43/7c954368950ed6972e9cfb3faec179ef.jpg','https://i.pinimg.com/736x/f4/51/7d/f4517d57e12c5ca0bacd2add7c04433c.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','SECURITY_24_7'],
     'Bright student-friendly private double rooms minutes from KNUST.',
     '2026-12-12T09:00:00Z'),
    (15, '01a1e6cd-a820-7100-bf00-00000000000f', '01a1e6cd-a820-7300-bf00-00000000000f', '01a1e6cd-a820-7400-bf00-00000000000f', '01a1e6cd-a820-7500-bf00-00000000000f',
     'Bomso Sunlit Apartment', 'Kumasi', 'Bomso', '14 Cedar Close', 'ONE_BEDROOM_APARTMENT', 29000,
     'https://i.pinimg.com/736x/4d/8e/b3/4d8eb3b4aae0dc17ce4aa335ebe9cb8d.jpg',
     ARRAY['https://i.pinimg.com/736x/4d/8e/b3/4d8eb3b4aae0dc17ce4aa335ebe9cb8d.jpg','https://i.pinimg.com/736x/b7/e4/d5/b7e4d5da7e8bcc101100223cac08bcd4.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING'],
     'Modern 1-bedroom apartment with full kitchen and peaceful shaded balcony.',
     '2026-12-11T09:00:00Z'),
    (16, '01a1e6cd-a820-7100-bf00-000000000010', '01a1e6cd-a820-7300-bf00-000000000010', '01a1e6cd-a820-7400-bf00-000000000010', '01a1e6cd-a820-7500-bf00-000000000010',
     'Danyame Garden Loft', 'Kumasi', 'Danyame', '19 Golf Course Way', 'TWO_BEDROOM_APARTMENT', 47000,
     'https://i.pinimg.com/736x/f1/94/c3/f194c3171e50afeb8c94345ae4df8250.jpg',
     ARRAY['https://i.pinimg.com/736x/f1/94/c3/f194c3171e50afeb8c94345ae4df8250.jpg','https://i.pinimg.com/736x/1a/65/96/1a65966faf515b2e8c62e32e054cd9fe.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER'],
     'Spacious two-level condo beside Kumasi Royal Golf Club greenery.',
     '2026-12-10T09:00:00Z'),
    (17, '01a1e6cd-a820-7100-bf00-000000000011', '01a1e6cd-a820-7300-bf00-000000000011', '01a1e6cd-a820-7400-bf00-000000000011', '01a1e6cd-a820-7500-bf00-000000000011',
     'Santasi Pine Studio', 'Kumasi', 'Santasi', '6 Pine Terrace', 'STUDIO', 22000,
     'https://i.pinimg.com/736x/b7/e4/d5/b7e4d5da7e8bcc101100223cac08bcd4.jpg',
     ARRAY['https://i.pinimg.com/736x/b7/e4/d5/b7e4d5da7e8bcc101100223cac08bcd4.jpg','https://i.pinimg.com/736x/7c/95/43/7c954368950ed6972e9cfb3faec179ef.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING'],
     'Compact boutique studio with crisp linens and dedicated desk space.',
     '2026-12-09T09:00:00Z'),

    -- Cape Coast (6 stays)
    (18, '01a1e6cd-a820-7100-bf00-000000000012', '01a1e6cd-a820-7300-bf00-000000000012', '01a1e6cd-a820-7400-bf00-000000000012', '01a1e6cd-a820-7500-bf00-000000000012',
     'Elmina Pool Horizon Villa', 'Cape Coast', 'Elmina Coast', '5 Atlantic Crest Road', 'ENTIRE_HOUSE', 72000,
     'https://i.pinimg.com/736x/20/0a/c9/200ac9bea0adecf677f367f2a33dcdb6.jpg',
     ARRAY['https://i.pinimg.com/736x/20/0a/c9/200ac9bea0adecf677f367f2a33dcdb6.jpg','https://i.pinimg.com/736x/16/84/0d/16840de8cc90a826be0370cf83e4376c.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER','BEACH_ACCESS'],
     'Oceanfront infinity pool villa overlooking historic coastal bays.',
     '2026-12-14T08:00:00Z'),
    (19, '01a1e6cd-a820-7100-bf00-000000000013', '01a1e6cd-a820-7300-bf00-000000000013', '01a1e6cd-a820-7400-bf00-000000000013', '01a1e6cd-a820-7500-bf00-000000000013',
     'Bakaano Seaside Villa', 'Cape Coast', 'Bakaano', '18 Lagoon Promenade', 'ENTIRE_HOUSE', 61000,
     'https://i.pinimg.com/736x/f2/53/80/f25380b6e08b9d8ab43eb68b0cc2dfb7.jpg',
     ARRAY['https://i.pinimg.com/736x/f2/53/80/f25380b6e08b9d8ab43eb68b0cc2dfb7.jpg','https://i.pinimg.com/736x/20/0a/c9/200ac9bea0adecf677f367f2a33dcdb6.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BEACH_ACCESS'],
     'Glass-walled sunset sanctuary along Bakaano shoreline.',
     '2026-12-13T08:00:00Z'),
    (20, '01a1e6cd-a820-7100-bf00-000000000014', '01a1e6cd-a820-7300-bf00-000000000014', '01a1e6cd-a820-7400-bf00-000000000014', '01a1e6cd-a820-7500-bf00-000000000014',
     'UCC Terrace Hostel', 'Cape Coast', 'Amamoma', '27 Science Road', 'DOUBLE_ROOM', 15000,
     'https://i.pinimg.com/736x/f4/51/7d/f4517d57e12c5ca0bacd2add7c04433c.jpg',
     ARRAY['https://i.pinimg.com/736x/f4/51/7d/f4517d57e12c5ca0bacd2add7c04433c.jpg','https://i.pinimg.com/736x/7c/95/43/7c954368950ed6972e9cfb3faec179ef.jpg'],
     ARRAY['WIFI','SECURITY_24_7'],
     'Ventilated coastal hostel rooms close to University of Cape Coast.',
     '2026-12-12T08:00:00Z'),
    (21, '01a1e6cd-a820-7100-bf00-000000000015', '01a1e6cd-a820-7300-bf00-000000000015', '01a1e6cd-a820-7400-bf00-000000000015', '01a1e6cd-a820-7500-bf00-000000000015',
     'Pedu Ridge Studio', 'Cape Coast', 'Pedu', '10 Hilltop Lane', 'STUDIO', 26000,
     'https://i.pinimg.com/736x/7c/95/43/7c954368950ed6972e9cfb3faec179ef.jpg',
     ARRAY['https://i.pinimg.com/736x/7c/95/43/7c954368950ed6972e9cfb3faec179ef.jpg','https://i.pinimg.com/736x/4d/8e/b3/4d8eb3b4aae0dc17ce4aa335ebe9cb8d.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING'],
     'Crisp hilltop studio with ocean breeze and fast Wi-Fi.',
     '2026-12-11T08:00:00Z'),
    (22, '01a1e6cd-a820-7100-bf00-000000000016', '01a1e6cd-a820-7300-bf00-000000000016', '01a1e6cd-a820-7400-bf00-000000000016', '01a1e6cd-a820-7500-bf00-000000000016',
     'Abura Palms Apartment', 'Cape Coast', 'Abura', '33 Palm Drive', 'ONE_BEDROOM_APARTMENT', 31000,
     'https://i.pinimg.com/736x/4d/8e/b3/4d8eb3b4aae0dc17ce4aa335ebe9cb8d.jpg',
     ARRAY['https://i.pinimg.com/736x/4d/8e/b3/4d8eb3b4aae0dc17ce4aa335ebe9cb8d.jpg','https://i.pinimg.com/736x/0b/3f/dc/0b3fdc7b97689e569ed46c28f42e207a.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER'],
     'Modern serviced flat with private lounge and parking courtyard.',
     '2026-12-10T08:00:00Z'),
    (23, '01a1e6cd-a820-7100-bf00-000000000017', '01a1e6cd-a820-7300-bf00-000000000017', '01a1e6cd-a820-7400-bf00-000000000017', '01a1e6cd-a820-7500-bf00-000000000017',
     'Castle View Cliff Suite', 'Cape Coast', 'Victoria Park', '2 Lighthouse Terrace', 'SUITE', 49000,
     'https://i.pinimg.com/736x/16/84/0d/16840de8cc90a826be0370cf83e4376c.jpg',
     ARRAY['https://i.pinimg.com/736x/16/84/0d/16840de8cc90a826be0370cf83e4376c.jpg','https://i.pinimg.com/736x/f2/53/80/f25380b6e08b9d8ab43eb68b0cc2dfb7.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER'],
     'Panoramic Atlantic views minutes from Cape Coast Castle.',
     '2026-12-09T08:00:00Z'),

    -- Tema (6 stays)
    (24, '01a1e6cd-a820-7100-bf00-000000000018', '01a1e6cd-a820-7300-bf00-000000000018', '01a1e6cd-a820-7400-bf00-000000000018', '01a1e6cd-a820-7500-bf00-000000000018',
     'Community 11 Courtyard Home', 'Tema', 'Community 11', '14 Acacia Crescent', 'TWO_BEDROOM_APARTMENT', 44000,
     'https://i.pinimg.com/736x/ea/fa/b0/eafab0acd3285548c2dc26bcf9689450.jpg',
     ARRAY['https://i.pinimg.com/736x/ea/fa/b0/eafab0acd3285548c2dc26bcf9689450.jpg','https://i.pinimg.com/736x/4d/8e/b3/4d8eb3b4aae0dc17ce4aa335ebe9cb8d.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER'],
     'Modern two-bedroom family flat near Community 11 shops.',
     '2026-12-14T07:00:00Z'),
    (25, '01a1e6cd-a820-7100-bf00-000000000019', '01a1e6cd-a820-7300-bf00-000000000019', '01a1e6cd-a820-7400-bf00-000000000019', '01a1e6cd-a820-7500-bf00-000000000019',
     'Harbour View Executive', 'Tema', 'Community 2', '8 Meridian Avenue', 'SUITE', 48000,
     'https://i.pinimg.com/736x/d4/78/fa/d478fa679cf10ed30a5acdfaea6d93e8.jpg',
     ARRAY['https://i.pinimg.com/736x/d4/78/fa/d478fa679cf10ed30a5acdfaea6d93e8.jpg','https://i.pinimg.com/736x/89/2e/a0/892ea0095c64f9ca3e5578bfc77faf3c.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER'],
     'Executive suite built for maritime and corporate travellers.',
     '2026-12-13T07:00:00Z'),
    (26, '01a1e6cd-a820-7100-bf00-00000000001a', '01a1e6cd-a820-7300-bf00-00000000001a', '01a1e6cd-a820-7400-bf00-00000000001a', '01a1e6cd-a820-7500-bf00-00000000001a',
     'Sakumono Beach Villa', 'Tema', 'Sakumono', '3 Coastline Drive', 'ENTIRE_HOUSE', 64000,
     'https://i.pinimg.com/736x/f2/53/80/f25380b6e08b9d8ab43eb68b0cc2dfb7.jpg',
     ARRAY['https://i.pinimg.com/736x/f2/53/80/f25380b6e08b9d8ab43eb68b0cc2dfb7.jpg','https://i.pinimg.com/736x/20/0a/c9/200ac9bea0adecf677f367f2a33dcdb6.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BEACH_ACCESS','BACKUP_POWER'],
     'Breezy beachfront residence overlooking Sakumono coast.',
     '2026-12-12T07:00:00Z'),
    (27, '01a1e6cd-a820-7100-bf00-00000000001b', '01a1e6cd-a820-7300-bf00-00000000001b', '01a1e6cd-a820-7400-bf00-00000000001b', '01a1e6cd-a820-7500-bf00-00000000001b',
     'Community 6 Minimal Flat', 'Tema', 'Community 6', '20 Hospital Road', 'ONE_BEDROOM_APARTMENT', 33000,
     'https://i.pinimg.com/736x/1a/65/96/1a65966faf515b2e8c62e32e054cd9fe.jpg',
     ARRAY['https://i.pinimg.com/736x/1a/65/96/1a65966faf515b2e8c62e32e054cd9fe.jpg','https://i.pinimg.com/736x/7c/95/43/7c954368950ed6972e9cfb3faec179ef.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING'],
     'Bright 1-bed apartment close to Tema Central.',
     '2026-12-11T07:00:00Z'),
    (28, '01a1e6cd-a820-7100-bf00-00000000001c', '01a1e6cd-a820-7300-bf00-00000000001c', '01a1e6cd-a820-7400-bf00-00000000001c', '01a1e6cd-a820-7500-bf00-00000000001c',
     'Community 25 Twin Villa', 'Tema', 'Community 25', '19 Savannah Close', 'TWO_BEDROOM_APARTMENT', 39000,
     'https://i.pinimg.com/736x/35/ee/bd/35eebd93988852766cb1cdb70bca584c.jpg',
     ARRAY['https://i.pinimg.com/736x/35/ee/bd/35eebd93988852766cb1cdb70bca584c.jpg','https://i.pinimg.com/736x/68/cd/c6/68cdc6deaba3d9f166fbaa31014ade64.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','FREE_PARKING'],
     'Spacious gated residence ideal for families along Aflao highway.',
     '2026-12-10T07:00:00Z'),
    (29, '01a1e6cd-a820-7100-bf00-00000000001d', '01a1e6cd-a820-7300-bf00-00000000001d', '01a1e6cd-a820-7400-bf00-00000000001d', '01a1e6cd-a820-7500-bf00-00000000001d',
     'Greenwich Rock Studio', 'Tema', 'Community 1', '5 Harbour Link', 'STUDIO', 25000,
     'https://i.pinimg.com/736x/b7/e4/d5/b7e4d5da7e8bcc101100223cac08bcd4.jpg',
     ARRAY['https://i.pinimg.com/736x/b7/e4/d5/b7e4d5da7e8bcc101100223cac08bcd4.jpg','https://i.pinimg.com/736x/7c/95/43/7c954368950ed6972e9cfb3faec179ef.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING'],
     'Quiet minimalist studio steps from Tema Port corridor.',
     '2026-12-09T07:00:00Z'),

    -- Aburi (6 stays)
    (30, '01a1e6cd-a820-7100-bf00-00000000001e', '01a1e6cd-a820-7300-bf00-00000000001e', '01a1e6cd-a820-7400-bf00-00000000001e', '01a1e6cd-a820-7500-bf00-00000000001e',
     'Akuapem Ridge Glass Cabin', 'Aburi', 'Botanical Gardens Ridge', '4 Ridge Mist Lane', 'ENTIRE_HOUSE', 58000,
     'https://i.pinimg.com/736x/68/cd/c6/68cdc6deaba3d9f166fbaa31014ade64.jpg',
     ARRAY['https://i.pinimg.com/736x/68/cd/c6/68cdc6deaba3d9f166fbaa31014ade64.jpg','https://i.pinimg.com/736x/ea/fa/b0/eafab0acd3285548c2dc26bcf9689450.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER'],
     'Crisp mountain air cabin surrounded by lush Akuapem hills.',
     '2026-12-14T06:00:00Z'),
    (31, '01a1e6cd-a820-7100-bf00-00000000001f', '01a1e6cd-a820-7300-bf00-00000000001f', '01a1e6cd-a820-7400-bf00-00000000001f', '01a1e6cd-a820-7500-bf00-00000000001f',
     'Mampong Valley Terrace', 'Aburi', 'Peduase', '17 Valley Overlook', 'SUITE', 51000,
     'https://i.pinimg.com/736x/89/2e/a0/892ea0095c64f9ca3e5578bfc77faf3c.jpg',
     ARRAY['https://i.pinimg.com/736x/89/2e/a0/892ea0095c64f9ca3e5578bfc77faf3c.jpg','https://i.pinimg.com/736x/0b/3f/dc/0b3fdc7b97689e569ed46c28f42e207a.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER'],
     'Open-plan hillside suite with sweeping views over Accra plain.',
     '2026-12-13T06:00:00Z'),
    (32, '01a1e6cd-a820-7100-bf00-000000000020', '01a1e6cd-a820-7300-bf00-000000000020', '01a1e6cd-a820-7400-bf00-000000000020', '01a1e6cd-a820-7500-bf00-000000000020',
     'Peduase Canopy House', 'Aburi', 'Peduase', '29 Summit Road', 'ENTIRE_HOUSE', 74000,
     'https://i.pinimg.com/736x/35/ee/bd/35eebd93988852766cb1cdb70bca584c.jpg',
     ARRAY['https://i.pinimg.com/736x/35/ee/bd/35eebd93988852766cb1cdb70bca584c.jpg','https://i.pinimg.com/736x/16/84/0d/16840de8cc90a826be0370cf83e4376c.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER','FREE_PARKING'],
     'Modern cantilevered retreat suspended above morning mist.',
     '2026-12-12T06:00:00Z'),
    (33, '01a1e6cd-a820-7100-bf00-000000000021', '01a1e6cd-a820-7300-bf00-000000000021', '01a1e6cd-a820-7400-bf00-000000000021', '01a1e6cd-a820-7500-bf00-000000000021',
     'Aburi Gardens Wood Studio', 'Aburi', 'Aburi Central', '12 Botanical Drive', 'STUDIO', 28000,
     'https://i.pinimg.com/736x/b7/e4/d5/b7e4d5da7e8bcc101100223cac08bcd4.jpg',
     ARRAY['https://i.pinimg.com/736x/b7/e4/d5/b7e4d5da7e8bcc101100223cac08bcd4.jpg','https://i.pinimg.com/736x/7c/95/43/7c954368950ed6972e9cfb3faec179ef.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING'],
     'Serene timber escape a five-minute walk from Aburi Botanical Gardens.',
     '2026-12-11T06:00:00Z'),
    (34, '01a1e6cd-a820-7100-bf00-000000000022', '01a1e6cd-a820-7300-bf00-000000000022', '01a1e6cd-a820-7400-bf00-000000000022', '01a1e6cd-a820-7500-bf00-000000000022',
     'Kitase Horizon Loft', 'Aburi', 'Kitase', '6 Hillside Avenue', 'TWO_BEDROOM_APARTMENT', 46000,
     'https://i.pinimg.com/736x/f4/51/7d/f4517d57e12c5ca0bacd2add7c04433c.jpg',
     ARRAY['https://i.pinimg.com/736x/f4/51/7d/f4517d57e12c5ca0bacd2add7c04433c.jpg','https://i.pinimg.com/736x/f1/94/c3/f194c3171e50afeb8c94345ae4df8250.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING','BACKUP_POWER'],
     'Cool breezy two-bedroom mountain apartment with panoramic terrace.',
     '2026-12-10T06:00:00Z'),
    (35, '01a1e6cd-a820-7100-bf00-000000000023', '01a1e6cd-a820-7300-bf00-000000000023', '01a1e6cd-a820-7400-bf00-000000000023', '01a1e6cd-a820-7500-bf00-000000000023',
     'Tutu Pines Boutique Suite', 'Aburi', 'Tutu', '15 Pine Crest Close', 'ONE_BEDROOM_APARTMENT', 35000,
     'https://i.pinimg.com/736x/0b/3f/dc/0b3fdc7b97689e569ed46c28f42e207a.jpg',
     ARRAY['https://i.pinimg.com/736x/0b/3f/dc/0b3fdc7b97689e569ed46c28f42e207a.jpg','https://i.pinimg.com/736x/4d/8e/b3/4d8eb3b4aae0dc17ce4aa335ebe9cb8d.jpg'],
     ARRAY['WIFI','AIR_CONDITIONING'],
     'Quiet weekend getaway apartment framed by mature pines.',
     '2026-12-09T06:00:00Z');

-- 4a. listing.property
INSERT INTO listing.property (
    id, organization_id, name, description, accommodation_type_id,
    town, area_id, address, latitude, longitude, house_rules,
    status, created_at, updated_at
)
SELECT
    s.property_id,
    '01a1e6cd-a820-7000-bf00-000000000001'::uuid,
    s.name,
    s.description,
    at.id,
    s.town,
    ar.id,
    s.address,
    NULL,
    NULL,
    'Check-in from 14:00, check-out by 11:00. Quiet hours after 22:00.',
    'ACTIVE',
    s.published_at,
    s.published_at
FROM _v1_20_seed_stays s
JOIN listing.accommodation_type at ON at.code = s.type_code
LEFT JOIN listing.area ar ON ar.name = s.area_name
ON CONFLICT (id) DO NOTHING;

-- 4b. listing.property_amenity
INSERT INTO listing.property_amenity (property_id, amenity_id)
SELECT
    s.property_id,
    am.id
FROM _v1_20_seed_stays s
CROSS JOIN LATERAL unnest(s.amenities) AS code_val
JOIN listing.amenity am ON am.code = code_val
ON CONFLICT (property_id, amenity_id) DO NOTHING;

-- 4c. media.document (links each property to its gallery media_assets)
INSERT INTO media.document (
    id, owner_type, owner_id, media_asset_id, storage_key, created_at
)
SELECT
    ('01a1e6cd-a820-7200-bf00-' || lpad(to_hex(s.idx), 6, '0') || lpad(to_hex(g.ord::integer), 6, '0'))::uuid,
    'PROPERTY_PHOTO',
    s.property_id,
    ma.id,
    ma.storage_key,
    s.published_at
FROM _v1_20_seed_stays s
CROSS JOIN LATERAL unnest(s.gallery_urls) WITH ORDINALITY AS g(url, ord)
JOIN media.media_asset ma ON ma.storage_key = g.url
ON CONFLICT DO NOTHING;

-- 4d. listing.property_photo (display order and cover photo flag)
INSERT INTO listing.property_photo (
    property_id, document_id, position, is_cover, created_at
)
SELECT
    s.property_id,
    d.id,
    (g.ord - 1)::integer,
    (g.ord = 1),
    s.published_at
FROM _v1_20_seed_stays s
CROSS JOIN LATERAL unnest(s.gallery_urls) WITH ORDINALITY AS g(url, ord)
JOIN media.document d
  ON d.owner_type = 'PROPERTY_PHOTO'
 AND d.owner_id = s.property_id
 AND d.storage_key = g.url
ON CONFLICT DO NOTHING;

-- 4e. listing.unit (one standard unit per property)
INSERT INTO listing.unit (
    id, property_id, name, category, max_guests, quantity, created_at, updated_at
)
SELECT
    s.unit_id,
    s.property_id,
    'Standard ' || at.name,
    at.name,
    CASE WHEN s.type_code IN ('TWO_BEDROOM_APARTMENT', 'ENTIRE_HOUSE') THEN 4 ELSE 2 END,
    2,
    s.published_at,
    s.published_at
FROM _v1_20_seed_stays s
JOIN listing.accommodation_type at ON at.code = s.type_code
ON CONFLICT (id) DO NOTHING;

-- 4f. listing.rate_plan (nightly rate in GHS pesewas)
INSERT INTO listing.rate_plan (
    id, unit_id, billing_period_id, rate_pesewas, currency, created_at, updated_at
)
SELECT
    s.rate_plan_id,
    s.unit_id,
    bp.id,
    s.price_pesewas,
    'GHS',
    s.published_at,
    s.published_at
FROM _v1_20_seed_stays s
JOIN listing.billing_period bp ON bp.code = 'NIGHTLY'
ON CONFLICT (unit_id, billing_period_id) DO NOTHING;

-- 4g. listing.listing (published public search projection)
INSERT INTO listing.listing (
    id, property_id, name, description, town, area_name, address,
    latitude, longitude, accommodation_type_code, amenities, house_rules,
    cover_photo_url, from_price_pesewas, currency, owner_verified,
    status, published_at, updated_at
)
SELECT
    s.listing_id,
    s.property_id,
    s.name,
    s.description,
    s.town,
    s.area_name,
    s.address,
    NULL,
    NULL,
    s.type_code,
    to_jsonb(s.amenities),
    'Check-in from 14:00, check-out by 11:00. Quiet hours after 22:00.',
    s.cover_url,
    s.price_pesewas,
    'GHS',
    true,
    'ACTIVE',
    s.published_at,
    s.published_at
FROM _v1_20_seed_stays s
ON CONFLICT (property_id) DO NOTHING;

DROP TABLE _v1_20_seed_stays;
