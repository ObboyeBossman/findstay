package com.findstay.payout.internal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/**
 * Idempotency log for Paystack transfer webhook events ({@code S3-02}).
 */
@Entity
@Table(name = "paystack_transfer_event", schema = "payout")
class PaystackTransferEvent {

    @Id
    private UUID id;

    @Column(name = "transfer_code", length = 120)
    private String transferCode;

    @Column(name = "transfer_reference", length = 120)
    private String transferReference;

    @Column(name = "event_key", nullable = false, unique = true, length = 200)
    private String eventKey;

    @Column(name = "event_type", nullable = false, length = 64)
    private String eventType;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "payload_json", columnDefinition = "jsonb")
    private Map<String, Object> payloadJson;

    @Column(name = "processed_at", nullable = false)
    private Instant processedAt;

    protected PaystackTransferEvent() {
    }

    PaystackTransferEvent(
            UUID id,
            String transferCode,
            String transferReference,
            String eventKey,
            String eventType,
            Map<String, Object> payloadJson,
            Instant processedAt) {
        this.id = id;
        this.transferCode = transferCode;
        this.transferReference = transferReference;
        this.eventKey = eventKey;
        this.eventType = eventType;
        this.payloadJson = payloadJson;
        this.processedAt = processedAt;
    }

    UUID getId() { return id; }
    String getEventKey() { return eventKey; }
    String getEventType() { return eventType; }
}
