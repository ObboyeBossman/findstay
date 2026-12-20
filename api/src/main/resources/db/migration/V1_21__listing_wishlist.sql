-- =====================================================================
-- FindStay V1_21 — persistent user wishlists (saved stays)
-- Adds listing.wishlist_item keyed by (user_id, property_id) so saved
-- stays persist across refreshes, devices, and logout/re-login.
-- =====================================================================

CREATE TABLE IF NOT EXISTS listing.wishlist_item (
    user_id     uuid        NOT NULL,
    property_id uuid        NOT NULL,
    created_at  timestamptz NOT NULL,
    CONSTRAINT wishlist_item_pkey PRIMARY KEY (user_id, property_id),
    CONSTRAINT wishlist_item_property_id_fkey
        FOREIGN KEY (property_id) REFERENCES listing.property (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS wishlist_item_user_created_idx
    ON listing.wishlist_item (user_id, created_at DESC);

GRANT SELECT, INSERT, DELETE ON listing.wishlist_item TO findstay_app;
