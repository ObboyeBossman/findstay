package com.findstay.listing.internal;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "wishlist_item", schema = "listing")
class WishlistItem {

    @EmbeddedId
    private WishlistItemId id;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected WishlistItem() {
    }

    WishlistItem(UUID userId, UUID propertyId, Instant createdAt) {
        this.id = new WishlistItemId(userId, propertyId);
        this.createdAt = createdAt;
    }

    UUID getUserId() {
        return id.getUserId();
    }

    UUID getPropertyId() {
        return id.getPropertyId();
    }

    Instant getCreatedAt() {
        return createdAt;
    }

    @Embeddable
    static class WishlistItemId implements Serializable {
        @Column(name = "user_id", nullable = false)
        private UUID userId;

        @Column(name = "property_id", nullable = false)
        private UUID propertyId;

        protected WishlistItemId() {
        }

        WishlistItemId(UUID userId, UUID propertyId) {
            this.userId = userId;
            this.propertyId = propertyId;
        }

        UUID getUserId() {
            return userId;
        }

        UUID getPropertyId() {
            return propertyId;
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof WishlistItemId that)) return false;
            return Objects.equals(userId, that.userId) && Objects.equals(propertyId, that.propertyId);
        }

        @Override
        public int hashCode() {
            return Objects.hash(userId, propertyId);
        }
    }
}
