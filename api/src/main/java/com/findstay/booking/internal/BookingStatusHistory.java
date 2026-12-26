package com.findstay.booking.internal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "booking_status_history", schema = "booking")
class BookingStatusHistory {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "booking_id", nullable = false, updatable = false)
    private UUID bookingId;

    @Column(name = "from_status", length = 32)
    private String fromStatus;

    @Column(name = "to_status", nullable = false, length = 32)
    private String toStatus;

    @Column(name = "actor_user_id")
    private UUID actorUserId;

    @Column(name = "actor_role", length = 32)
    private String actorRole;

    @Column(name = "reason", length = 500)
    private String reason;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected BookingStatusHistory() {
    }

    BookingStatusHistory(
            UUID id,
            UUID bookingId,
            String fromStatus,
            String toStatus,
            UUID actorUserId,
            String actorRole,
            String reason,
            Instant createdAt
    ) {
        this.id = id;
        this.bookingId = bookingId;
        this.fromStatus = fromStatus;
        this.toStatus = toStatus;
        this.actorUserId = actorUserId;
        this.actorRole = actorRole;
        this.reason = reason;
        this.createdAt = createdAt;
    }

    UUID getId() { return id; }
    UUID getBookingId() { return bookingId; }
    String getFromStatus() { return fromStatus; }
    String getToStatus() { return toStatus; }
    UUID getActorUserId() { return actorUserId; }
    String getActorRole() { return actorRole; }
    String getReason() { return reason; }
    Instant getCreatedAt() { return createdAt; }
}
