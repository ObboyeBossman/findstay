package com.findstay.payout.internal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/**
 * Owner settlement payout record for a completed stay ({@code S3-02}, {@code J-03}).
 * All monetary values are stored in integer GHS pesewas.
 */
@Entity
@Table(name = "payout", schema = "payout")
class Payout {

    static final String STATUS_SCHEDULED = "SCHEDULED";
    static final String STATUS_PROCESSING = "PROCESSING";
    static final String STATUS_PAID = "PAID";
    static final String STATUS_FAILED = "FAILED";

    @Id
    private UUID id;

    @Column(name = "booking_id", nullable = false, unique = true)
    private UUID bookingId;

    @Column(name = "organization_id", nullable = false)
    private UUID organizationId;

    @Column(name = "property_id", nullable = false)
    private UUID propertyId;

    @Column(name = "property_name", nullable = false, length = 200)
    private String propertyName;

    @Column(name = "owner_user_id")
    private UUID ownerUserId;

    @Column(name = "gross_amount_pesewas", nullable = false)
    private long grossAmountPesewas;

    @Column(name = "platform_fee_pesewas", nullable = false)
    private long platformFeePesewas;

    @Column(name = "net_amount_pesewas", nullable = false)
    private long netAmountPesewas;

    @Column(name = "currency", nullable = false, length = 8)
    private String currency;

    @Column(name = "status", nullable = false, length = 32)
    private String status;

    @Column(name = "paystack_recipient_code", length = 120)
    private String paystackRecipientCode;

    @Column(name = "paystack_transfer_code", length = 120)
    private String paystackTransferCode;

    @Column(name = "transfer_reference", unique = true, length = 120)
    private String transferReference;

    @Column(name = "attempts", nullable = false)
    private int attempts;

    @Column(name = "next_retry_at")
    private Instant nextRetryAt;

    @Column(name = "failure_reason", length = 500)
    private String failureReason;

    @Column(name = "scheduled_for", nullable = false)
    private Instant scheduledFor;

    @Column(name = "settled_at")
    private Instant settledAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Payout() {
    }

    Payout(
            UUID id,
            UUID bookingId,
            UUID organizationId,
            UUID propertyId,
            String propertyName,
            UUID ownerUserId,
            long grossAmountPesewas,
            long platformFeePesewas,
            String paystackRecipientCode,
            Instant scheduledFor,
            Instant now) {
        this.id = id;
        this.bookingId = bookingId;
        this.organizationId = organizationId;
        this.propertyId = propertyId;
        this.propertyName = propertyName == null || propertyName.isBlank() ? "FindStay Property" : propertyName;
        this.ownerUserId = ownerUserId;
        this.grossAmountPesewas = Math.max(0L, grossAmountPesewas);
        this.platformFeePesewas = Math.max(0L, Math.min(platformFeePesewas, this.grossAmountPesewas));
        this.netAmountPesewas = this.grossAmountPesewas - this.platformFeePesewas;
        this.currency = "GHS";
        this.status = STATUS_SCHEDULED;
        this.paystackRecipientCode = paystackRecipientCode;
        this.attempts = 0;
        this.scheduledFor = scheduledFor;
        this.createdAt = now;
        this.updatedAt = now;
    }

    void markProcessing(String transferReference, String transferCode, Instant now) {
        this.status = STATUS_PROCESSING;
        this.transferReference = transferReference;
        this.paystackTransferCode = transferCode;
        this.attempts += 1;
        this.nextRetryAt = null;
        this.failureReason = null;
        this.updatedAt = now;
    }

    void markPaid(String transferCode, Instant now) {
        this.status = STATUS_PAID;
        if (transferCode != null && !transferCode.isBlank()) {
            this.paystackTransferCode = transferCode;
        }
        this.nextRetryAt = null;
        this.failureReason = null;
        this.settledAt = now;
        this.updatedAt = now;
    }

    void markFailed(String reason, Instant nextRetryAt, boolean incrementAttempt, Instant now) {
        this.status = STATUS_FAILED;
        this.failureReason = reason != null && reason.length() > 500 ? reason.substring(0, 500) : reason;
        if (incrementAttempt) {
            this.attempts += 1;
        }
        this.nextRetryAt = nextRetryAt;
        this.updatedAt = now;
    }

    UUID getId() { return id; }
    UUID getBookingId() { return bookingId; }
    UUID getOrganizationId() { return organizationId; }
    UUID getPropertyId() { return propertyId; }
    String getPropertyName() { return propertyName; }
    UUID getOwnerUserId() { return ownerUserId; }
    long getGrossAmountPesewas() { return grossAmountPesewas; }
    long getPlatformFeePesewas() { return platformFeePesewas; }
    long getNetAmountPesewas() { return netAmountPesewas; }
    String getCurrency() { return currency; }
    String getStatus() { return status; }
    String getPaystackRecipientCode() { return paystackRecipientCode; }
    String getPaystackTransferCode() { return paystackTransferCode; }
    String getTransferReference() { return transferReference; }
    int getAttempts() { return attempts; }
    Instant getNextRetryAt() { return nextRetryAt; }
    String getFailureReason() { return failureReason; }
    Instant getScheduledFor() { return scheduledFor; }
    Instant getSettledAt() { return settledAt; }
    Instant getCreatedAt() { return createdAt; }
    Instant getUpdatedAt() { return updatedAt; }
}
