package com.findstay.payment.internal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/**
 * Decoupled payment charge ({@code S2-10}). Uses logical {@code source_type} + {@code source_id}
 * so Sprint 4 rent/fee charges can reuse this table without modifying booking internals.
 */
@Entity
@Table(name = "charge", schema = "payment")
class Charge {

    static final String SOURCE_BOOKING = "BOOKING";
    static final String STATUS_OPEN = "OPEN";
    static final String STATUS_PAID = "PAID";
    static final String STATUS_CANCELLED = "CANCELLED";
    static final String STATUS_REFUNDED = "REFUNDED";

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "organization_id", nullable = false, updatable = false)
    private UUID organizationId;

    @Column(name = "property_id", updatable = false)
    private UUID propertyId;

    @Column(name = "source_type", nullable = false, updatable = false, length = 32)
    private String sourceType;

    @Column(name = "source_id", nullable = false, updatable = false)
    private UUID sourceId;

    @Column(name = "payer_user_id", nullable = false, updatable = false)
    private UUID payerUserId;

    @Column(name = "subtotal_pesewas", nullable = false)
    private long subtotalPesewas;

    @Column(name = "convenience_fee_pesewas", nullable = false)
    private long convenienceFeePesewas;

    @Column(name = "commission_pesewas", nullable = false)
    private long commissionPesewas;

    @Column(name = "total_pesewas", nullable = false)
    private long totalPesewas;

    @Column(name = "currency", nullable = false, length = 3)
    private String currency;

    @Column(name = "status", nullable = false, length = 32)
    private String status;

    @Column(name = "settled_at")
    private Instant settledAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Charge() {
    }

    Charge(
            UUID id,
            UUID organizationId,
            UUID propertyId,
            String sourceType,
            UUID sourceId,
            UUID payerUserId,
            long subtotalPesewas,
            long convenienceFeePesewas,
            long commissionPesewas,
            long totalPesewas,
            Instant now
    ) {
        this.id = id;
        this.organizationId = organizationId;
        this.propertyId = propertyId;
        this.sourceType = sourceType;
        this.sourceId = sourceId;
        this.payerUserId = payerUserId;
        this.subtotalPesewas = Math.max(0L, subtotalPesewas);
        this.convenienceFeePesewas = Math.max(0L, convenienceFeePesewas);
        this.commissionPesewas = Math.max(0L, commissionPesewas);
        this.totalPesewas = Math.max(0L, totalPesewas);
        this.currency = "GHS";
        this.status = STATUS_OPEN;
        this.createdAt = now;
        this.updatedAt = now;
    }

    void markPaid(Instant now) {
        this.status = STATUS_PAID;
        this.settledAt = now;
        this.updatedAt = now;
    }

    void markCancelled(Instant now) {
        this.status = STATUS_CANCELLED;
        this.updatedAt = now;
    }

    void markRefunded(Instant now) {
        this.status = STATUS_REFUNDED;
        this.updatedAt = now;
    }

    long netOwnerPayoutPesewas() {
        return Math.max(0L, subtotalPesewas - commissionPesewas);
    }

    UUID getId() { return id; }
    UUID getOrganizationId() { return organizationId; }
    UUID getPropertyId() { return propertyId; }
    String getSourceType() { return sourceType; }
    UUID getSourceId() { return sourceId; }
    UUID getPayerUserId() { return payerUserId; }
    long getSubtotalPesewas() { return subtotalPesewas; }
    long getConvenienceFeePesewas() { return convenienceFeePesewas; }
    long getCommissionPesewas() { return commissionPesewas; }
    long getTotalPesewas() { return totalPesewas; }
    String getCurrency() { return currency; }
    String getStatus() { return status; }
    Instant getSettledAt() { return settledAt; }
    Instant getCreatedAt() { return createdAt; }
    Instant getUpdatedAt() { return updatedAt; }
}
