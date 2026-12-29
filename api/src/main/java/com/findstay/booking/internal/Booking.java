package com.findstay.booking.internal;

import com.findstay.booking.api.BookingStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "booking", schema = "booking")
class Booking {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "organization_id", nullable = false, updatable = false)
    private UUID organizationId;

    @Column(name = "property_id", nullable = false, updatable = false)
    private UUID propertyId;

    @Column(name = "property_name", nullable = false, length = 200)
    private String propertyName;

    @Column(name = "property_town", length = 120)
    private String propertyTown;

    @Column(name = "unit_id", nullable = false, updatable = false)
    private UUID unitId;

    @Column(name = "unit_name", nullable = false, length = 160)
    private String unitName;

    @Column(name = "guest_user_id", nullable = false, updatable = false)
    private UUID guestUserId;

    @Column(name = "guest_email", length = 320)
    private String guestEmail;

    @Column(name = "guest_phone", length = 40)
    private String guestPhone;

    @Column(name = "owner_user_id")
    private UUID ownerUserId;

    @Column(name = "check_in_date", nullable = false)
    private LocalDate checkInDate;

    @Column(name = "check_out_date", nullable = false)
    private LocalDate checkOutDate;

    @Column(name = "nights", nullable = false)
    private int nights;

    @Column(name = "guests_count", nullable = false)
    private int guestsCount;

    @Column(name = "nightly_rate_pesewas", nullable = false)
    private long nightlyRatePesewas;

    @Column(name = "subtotal_pesewas", nullable = false)
    private long subtotalPesewas;

    @Column(name = "convenience_fee_pesewas", nullable = false)
    private long convenienceFeePesewas;

    @Column(name = "total_pesewas", nullable = false)
    private long totalPesewas;

    @Column(name = "currency", nullable = false, length = 8)
    private String currency;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 32)
    private BookingStatus status;

    @Column(name = "payment_status", nullable = false, length = 32)
    private String paymentStatus;

    @Column(name = "availability_block_id")
    private UUID availabilityBlockId;

    @Column(name = "payment_expires_at")
    private Instant paymentExpiresAt;

    @Column(name = "guest_note", length = 1000)
    private String guestNote;

    @Column(name = "decision_reason", length = 500)
    private String decisionReason;

    @Column(name = "cancelled_by_role", length = 32)
    private String cancelledByRole;

    @Column(name = "checked_in_at")
    private Instant checkedInAt;

    @Column(name = "checkin_code_hash", length = 128)
    private String checkinCodeHash;

    @Column(name = "checkin_code_expires_at")
    private Instant checkinCodeExpiresAt;

    @Column(name = "checkin_code_attempts", nullable = false)
    private int checkinCodeAttempts;

    @Column(name = "checkin_code_locked", nullable = false)
    private boolean checkinCodeLocked;

    @Column(name = "checkin_code_used_at")
    private Instant checkinCodeUsedAt;

    @Column(name = "checked_out_at")
    private Instant checkedOutAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Booking() {
    }

    Booking(
            UUID id,
            UUID organizationId,
            UUID propertyId,
            String propertyName,
            String propertyTown,
            UUID unitId,
            String unitName,
            UUID guestUserId,
            String guestEmail,
            String guestPhone,
            UUID ownerUserId,
            LocalDate checkInDate,
            LocalDate checkOutDate,
            int nights,
            int guestsCount,
            long nightlyRatePesewas,
            long subtotalPesewas,
            long convenienceFeePesewas,
            long totalPesewas,
            String currency,
            String guestNote,
            Instant now
    ) {
        this.id = id;
        this.organizationId = organizationId;
        this.propertyId = propertyId;
        this.propertyName = propertyName;
        this.propertyTown = propertyTown;
        this.unitId = unitId;
        this.unitName = unitName;
        this.guestUserId = guestUserId;
        this.guestEmail = guestEmail;
        this.guestPhone = guestPhone;
        this.ownerUserId = ownerUserId;
        this.checkInDate = checkInDate;
        this.checkOutDate = checkOutDate;
        this.nights = nights;
        this.guestsCount = guestsCount;
        this.nightlyRatePesewas = nightlyRatePesewas;
        this.subtotalPesewas = subtotalPesewas;
        this.convenienceFeePesewas = convenienceFeePesewas;
        this.totalPesewas = totalPesewas;
        this.currency = currency;
        this.status = BookingStatus.PENDING;
        this.paymentStatus = "UNPAID";
        this.guestNote = guestNote;
        this.createdAt = now;
        this.updatedAt = now;
    }

    void transitionToAwaitingPayment(UUID holdBlockId, Instant expiresAt, String reason, Instant now) {
        this.status = BookingStatus.AWAITING_PAYMENT;
        this.paymentStatus = "PENDING";
        this.availabilityBlockId = holdBlockId;
        this.paymentExpiresAt = expiresAt;
        this.decisionReason = reason;
        this.updatedAt = now;
    }

    void transitionToConfirmed(Instant now) {
        this.status = BookingStatus.CONFIRMED;
        this.paymentStatus = "PAID";
        this.paymentExpiresAt = null;
        this.updatedAt = now;
    }

    void transitionToDeclined(String reason, Instant now) {
        this.status = BookingStatus.DECLINED;
        this.decisionReason = reason;
        this.availabilityBlockId = null;
        this.paymentExpiresAt = null;
        this.updatedAt = now;
    }

    void transitionToCancelled(String actorRole, String reason, Instant now) {
        this.status = BookingStatus.CANCELLED;
        this.cancelledByRole = actorRole;
        this.decisionReason = reason;
        this.availabilityBlockId = null;
        this.paymentExpiresAt = null;
        this.updatedAt = now;
    }

    void transitionToExpired(Instant now) {
        this.status = BookingStatus.EXPIRED;
        this.paymentStatus = "UNPAID";
        this.availabilityBlockId = null;
        this.paymentExpiresAt = null;
        this.updatedAt = now;
    }

    void transitionToCheckedIn(Instant now) {
        this.status = BookingStatus.CHECKED_IN;
        this.checkedInAt = now;
        this.updatedAt = now;
    }

    void issueCheckinCode(String codeHash, Instant expiresAt, Instant now) {
        this.checkinCodeHash = codeHash;
        this.checkinCodeExpiresAt = expiresAt;
        this.checkinCodeAttempts = 0;
        this.checkinCodeLocked = false;
        this.checkinCodeUsedAt = null;
        this.updatedAt = now;
    }

    void recordFailedCheckinCodeAttempt(int maxAttempts, Instant now) {
        this.checkinCodeAttempts += 1;
        if (this.checkinCodeAttempts >= maxAttempts) {
            this.checkinCodeLocked = true;
        }
        this.updatedAt = now;
    }

    void markCheckinCodeUsedAndCheckIn(Instant now) {
        transitionToCheckedIn(now);
        this.checkinCodeUsedAt = now;
        this.checkinCodeHash = null;
        this.checkinCodeExpiresAt = null;
        this.checkinCodeLocked = false;
    }

    void markRefundedOnInspection(String reason, Instant now) {
        this.status = BookingStatus.CANCELLED;
        this.paymentStatus = "REFUNDED";
        this.cancelledByRole = "GUEST_INSPECTION_REFUND";
        this.decisionReason = reason;
        this.availabilityBlockId = null;
        this.paymentExpiresAt = null;
        this.updatedAt = now;
    }

    UUID getId() { return id; }
    UUID getOrganizationId() { return organizationId; }
    UUID getPropertyId() { return propertyId; }
    String getPropertyName() { return propertyName; }
    String getPropertyTown() { return propertyTown; }
    UUID getUnitId() { return unitId; }
    String getUnitName() { return unitName; }
    UUID getGuestUserId() { return guestUserId; }
    String getGuestEmail() { return guestEmail; }
    String getGuestPhone() { return guestPhone; }
    UUID getOwnerUserId() { return ownerUserId; }
    LocalDate getCheckInDate() { return checkInDate; }
    LocalDate getCheckOutDate() { return checkOutDate; }
    int getNights() { return nights; }
    int getGuestsCount() { return guestsCount; }
    long getNightlyRatePesewas() { return nightlyRatePesewas; }
    long getSubtotalPesewas() { return subtotalPesewas; }
    long getConvenienceFeePesewas() { return convenienceFeePesewas; }
    long getTotalPesewas() { return totalPesewas; }
    String getCurrency() { return currency; }
    BookingStatus getStatus() { return status; }
    String getPaymentStatus() { return paymentStatus; }
    UUID getAvailabilityBlockId() { return availabilityBlockId; }
    Instant getPaymentExpiresAt() { return paymentExpiresAt; }
    String getGuestNote() { return guestNote; }
    String getDecisionReason() { return decisionReason; }
    String getCancelledByRole() { return cancelledByRole; }
    Instant getCheckedInAt() { return checkedInAt; }
    String getCheckinCodeHash() { return checkinCodeHash; }
    Instant getCheckinCodeExpiresAt() { return checkinCodeExpiresAt; }
    int getCheckinCodeAttempts() { return checkinCodeAttempts; }
    boolean isCheckinCodeLocked() { return checkinCodeLocked; }
    Instant getCheckinCodeUsedAt() { return checkinCodeUsedAt; }
    Instant getCheckedOutAt() { return checkedOutAt; }
    Instant getCompletedAt() { return completedAt; }
    Instant getCreatedAt() { return createdAt; }
    Instant getUpdatedAt() { return updatedAt; }
}
