package com.findstay.payment.internal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/** Append-only escrow ledger entry ({@code S2-10}). Never updated or deleted. */
@Entity
@Table(name = "ledger_entry", schema = "payment")
class LedgerEntry {

    static final String TYPE_GUEST_PAYMENT_HELD = "GUEST_PAYMENT_HELD";
    static final String TYPE_PLATFORM_COMMISSION = "PLATFORM_COMMISSION";
    static final String TYPE_CONVENIENCE_FEE = "CONVENIENCE_FEE";
    static final String TYPE_ESCROW_RELEASE_PAYOUT = "ESCROW_RELEASE_PAYOUT";
    static final String TYPE_REFUND_REVERSAL = "REFUND_REVERSAL";

    static final String DIR_CREDIT = "CREDIT";
    static final String DIR_DEBIT = "DEBIT";

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "charge_id", nullable = false, updatable = false)
    private UUID chargeId;

    @Column(name = "organization_id", nullable = false, updatable = false)
    private UUID organizationId;

    @Column(name = "property_id", updatable = false)
    private UUID propertyId;

    @Column(name = "booking_id", updatable = false)
    private UUID bookingId;

    @Column(name = "entry_type", nullable = false, updatable = false, length = 40)
    private String entryType;

    @Column(name = "direction", nullable = false, updatable = false, length = 16)
    private String direction;

    @Column(name = "amount_pesewas", nullable = false, updatable = false)
    private long amountPesewas;

    @Column(name = "currency", nullable = false, updatable = false, length = 3)
    private String currency;

    @Column(name = "reference", nullable = false, updatable = false, length = 160)
    private String reference;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected LedgerEntry() {
    }

    LedgerEntry(
            UUID id,
            UUID chargeId,
            UUID organizationId,
            UUID propertyId,
            UUID bookingId,
            String entryType,
            String direction,
            long amountPesewas,
            String reference,
            Instant createdAt
    ) {
        this.id = id;
        this.chargeId = chargeId;
        this.organizationId = organizationId;
        this.propertyId = propertyId;
        this.bookingId = bookingId;
        this.entryType = entryType;
        this.direction = direction;
        this.amountPesewas = amountPesewas;
        this.currency = "GHS";
        this.reference = reference;
        this.createdAt = createdAt;
    }

    UUID getId() { return id; }
    UUID getChargeId() { return chargeId; }
    UUID getOrganizationId() { return organizationId; }
    UUID getPropertyId() { return propertyId; }
    UUID getBookingId() { return bookingId; }
    String getEntryType() { return entryType; }
    String getDirection() { return direction; }
    long getAmountPesewas() { return amountPesewas; }
    String getCurrency() { return currency; }
    String getReference() { return reference; }
    Instant getCreatedAt() { return createdAt; }
}
