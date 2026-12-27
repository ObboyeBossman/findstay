package com.findstay.payout.internal;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.findstay.notification.api.NotificationRequest;
import com.findstay.notification.api.NotificationSender;
import com.findstay.organization.api.OrganizationAccessApi;
import com.findstay.payment.api.PaymentQueryApi;
import com.findstay.payment.api.PaystackCredentialsProvider;
import com.findstay.payment.api.SettledBookingPayment;
import com.findstay.shared.error.AppException;
import com.findstay.shared.event.BookingCheckedIn;
import com.findstay.shared.event.BookingCompleted;
import com.findstay.shared.id.IdGenerator;
import com.findstay.shared.job.BackgroundJobs;
import com.findstay.shared.money.Money;
import com.findstay.shared.security.OrgMembership;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Owner payout scheduler, Paystack transfer processor, and idempotent webhook handler ({@code S3-02}, {@code J-03}).
 * Payouts are scheduled exclusively upon stay completion ({@link BookingCompleted}).
 */
@Service
class PayoutService {

    private static final Logger log = LoggerFactory.getLogger(PayoutService.class);
    static final int MAX_ATTEMPTS = 3;
    private static final List<Duration> RETRY_BACKOFFS = List.of(
            Duration.ofMinutes(5),
            Duration.ofMinutes(15),
            Duration.ofMinutes(60));

    private final PayoutRepository payouts;
    private final PaystackTransferEventRepository transferEvents;
    private final PaystackTransferGateway gateway;
    private final OrganizationAccessApi organizationAccessApi;
    private final PaymentQueryApi paymentQueryApi;
    private final NotificationSender notificationSender;
    private final BackgroundJobs backgroundJobs;
    private final ObjectMapper objectMapper;
    private final IdGenerator idGenerator;
    private final Clock clock;
    private final String webhookSecret;
    private final PaystackCredentialsProvider credentialsProvider;
    private final boolean schedulerEnabled;

    @Autowired
    PayoutService(
            PayoutRepository payouts,
            PaystackTransferEventRepository transferEvents,
            PaystackTransferGateway gateway,
            OrganizationAccessApi organizationAccessApi,
            PaymentQueryApi paymentQueryApi,
            PaystackCredentialsProvider credentialsProvider,
            NotificationSender notificationSender,
            BackgroundJobs backgroundJobs,
            ObjectMapper objectMapper,
            IdGenerator idGenerator,
            Clock clock,
            @Value("${findstay.paystack.payout-scheduler-enabled:false}") boolean schedulerEnabled) {
        this.payouts = payouts;
        this.transferEvents = transferEvents;
        this.gateway = gateway;
        this.organizationAccessApi = organizationAccessApi;
        this.paymentQueryApi = paymentQueryApi;
        this.credentialsProvider = credentialsProvider;
        this.notificationSender = notificationSender;
        this.backgroundJobs = backgroundJobs;
        this.objectMapper = objectMapper;
        this.idGenerator = idGenerator;
        this.clock = clock;
        this.webhookSecret = "";
        this.schedulerEnabled = schedulerEnabled;
    }

    PayoutService(
            PayoutRepository payouts,
            PaystackTransferEventRepository transferEvents,
            PaystackTransferGateway gateway,
            OrganizationAccessApi organizationAccessApi,
            PaymentQueryApi paymentQueryApi,
            NotificationSender notificationSender,
            BackgroundJobs backgroundJobs,
            ObjectMapper objectMapper,
            IdGenerator idGenerator,
            Clock clock,
            String webhookSecret,
            boolean schedulerEnabled) {
        this.payouts = payouts;
        this.transferEvents = transferEvents;
        this.gateway = gateway;
        this.organizationAccessApi = organizationAccessApi;
        this.paymentQueryApi = paymentQueryApi;
        this.credentialsProvider = null;
        this.notificationSender = notificationSender;
        this.backgroundJobs = backgroundJobs;
        this.objectMapper = objectMapper;
        this.idGenerator = idGenerator;
        this.clock = clock;
        this.webhookSecret = webhookSecret == null ? "" : webhookSecret.trim();
        this.schedulerEnabled = schedulerEnabled;
    }

    @PostConstruct
    void startScheduler() {
        if (schedulerEnabled) {
            backgroundJobs.runEvery("owner-payout-settlement", Duration.ofMinutes(5), this::processDuePayouts);
        }
    }

    /**
     * Hold escrow until check-in is confirmed (manager QR scan), then schedule owner payout.
     */
    @EventListener
    @Transactional
    public void onBookingCheckedIn(BookingCheckedIn event) {
        schedulePayoutForBooking(event.bookingId(), event.propertyId(), event.propertyName(), event.ownerUserId());
    }

    /**
     * Idempotent fallback: schedule owner payout after stay completion if not already scheduled at check-in.
     */
    @EventListener
    @Transactional
    public void onBookingCompleted(BookingCompleted event) {
        schedulePayoutForBooking(event.bookingId(), event.propertyId(), event.propertyName(), event.ownerUserId());
    }

    private void schedulePayoutForBooking(
            UUID bookingId,
            UUID propertyId,
            String propertyName,
            UUID ownerUserId
    ) {
        UUID orgId = resolveOrganizationId(ownerUserId);
        Optional<SettledBookingPayment> settlement = paymentQueryApi != null
                ? paymentQueryApi.findPaidBookingSettlement(bookingId)
                : Optional.empty();
        long grossPesewas = settlement.map(SettledBookingPayment::grossAmountPesewas).orElse(0L);
        long feePesewas = settlement.map(SettledBookingPayment::commissionPesewas).orElse(0L);
        UUID resolvedOrgId = settlement.map(SettledBookingPayment::organizationId).orElse(orgId);
        if (resolvedOrgId == null) {
            log.warn("Skipping payout schedule for booking {}: owner org not found", bookingId);
            return;
        }
        scheduleForCompletedStay(
                bookingId,
                resolvedOrgId,
                propertyId,
                propertyName,
                ownerUserId,
                grossPesewas,
                feePesewas,
                null);
    }

    @Transactional
    Payout scheduleForCompletedStay(
            UUID bookingId,
            UUID organizationId,
            UUID propertyId,
            String propertyName,
            UUID ownerUserId,
            long grossAmountPesewas,
            long platformFeePesewas,
            String paystackRecipientCode) {
        Optional<Payout> existing = payouts.findByBookingId(bookingId);
        if (existing.isPresent()) {
            return existing.get();
        }
        Instant now = clock.instant();
        Payout payout = new Payout(
                idGenerator.newId(),
                bookingId,
                organizationId,
                propertyId,
                propertyName,
                ownerUserId,
                grossAmountPesewas,
                platformFeePesewas,
                paystackRecipientCode,
                now,
                now);
        return payouts.saveAndFlush(payout);
    }

    @Transactional
    int processDuePayouts() {
        Instant now = clock.instant();
        int processed = 0;

        List<Payout> dueScheduled = payouts
                .findByStatusAndScheduledForLessThanEqualOrderByScheduledForAsc(Payout.STATUS_SCHEDULED, now);
        for (Payout payout : dueScheduled) {
            executeTransfer(payout, now);
            processed++;
        }

        List<Payout> dueRetries = payouts
                .findByStatusAndAttemptsLessThanAndNextRetryAtLessThanEqualOrderByNextRetryAtAsc(
                        Payout.STATUS_FAILED, MAX_ATTEMPTS, now);
        for (Payout payout : dueRetries) {
            executeTransfer(payout, now);
            processed++;
        }

        return processed;
    }

    @Transactional
    boolean handlePaystackTransferWebhook(String rawBody, String signatureHeader) {
        verifySignatureIfConfigured(rawBody, signatureHeader);

        Map<String, Object> payload;
        try {
            payload = objectMapper.readValue(rawBody, new TypeReference<>() {});
        } catch (Exception ex) {
            throw AppException.validation("Malformed Paystack webhook payload", List.of());
        }

        String eventType = asString(payload.get("event"));
        if (eventType == null || !eventType.startsWith("transfer.")) {
            return false;
        }

        Map<String, Object> data = payload.get("data") instanceof Map<?, ?> m
                ? castStringMap(m)
                : Map.of();
        String reference = asString(data.get("reference"));
        String transferCode = asString(data.get("transfer_code"));
        String eventKey = eventType + ":" + (reference != null ? reference : transferCode);

        if (eventKey.endsWith(":null") || transferEvents.existsByEventKey(eventKey)) {
            return false;
        }

        Instant now = clock.instant();
        transferEvents.saveAndFlush(new PaystackTransferEvent(
                idGenerator.newId(),
                transferCode,
                reference,
                eventKey,
                eventType,
                payload,
                now));

        Optional<Payout> payoutOpt = reference != null
                ? payouts.findByTransferReference(reference)
                : Optional.empty();
        if (payoutOpt.isEmpty() && transferCode != null) {
            payoutOpt = payouts.findByPaystackTransferCode(transferCode);
        }
        if (payoutOpt.isEmpty()) {
            return true;
        }

        Payout payout = payoutOpt.get();
        if ("transfer.success".equals(eventType)) {
            payout.markPaid(transferCode, now);
            payouts.saveAndFlush(payout);
            if (paymentQueryApi != null) {
                paymentQueryApi.recordEscrowRelease(
                        payout.getBookingId(),
                        payout.getNetAmountPesewas(),
                        payout.getTransferReference() != null
                                ? payout.getTransferReference()
                                : "FS-PAYOUT-" + payout.getId());
            }
            notifyOwner(payout, "PAYOUT_PAID",
                    "Payout settled (" + Money.ofPesewas(payout.getNetAmountPesewas()).display() + ")",
                    "Your payout for " + payout.getPropertyName() + " has been settled.");
        } else if ("transfer.failed".equals(eventType) || "transfer.reversed".equals(eventType)) {
            String reason = asString(data.get("reason"));
            Instant nextRetry = payout.getAttempts() < MAX_ATTEMPTS
                    ? now.plus(RETRY_BACKOFFS.get(Math.min(payout.getAttempts(), RETRY_BACKOFFS.size() - 1)))
                    : null;
            payout.markFailed(reason == null ? eventType : reason, nextRetry, false, now);
            payouts.saveAndFlush(payout);
            notifyOwner(payout, "PAYOUT_FAILED",
                    "Payout transfer needs attention",
                    "Your payout for " + payout.getPropertyName() + " failed and is queued for retry.");
        }
        return true;
    }

    @Transactional(readOnly = true)
    List<OwnerPayoutResponse> listOwnerPayouts(UUID organizationId) {
        return payouts.findByOrganizationIdOrderByCreatedAtDesc(organizationId).stream()
                .map(PayoutService::toResponse)
                .toList();
    }

    private void executeTransfer(Payout payout, Instant now) {
        String reference = payout.getTransferReference() != null
                ? payout.getTransferReference()
                : "FS-PAYOUT-" + payout.getId();
        try {
            PaystackTransferGateway.TransferResult result = gateway.initiateTransfer(
                    payout.getNetAmountPesewas(),
                    payout.getPaystackRecipientCode(),
                    reference,
                    "FindStay settlement for " + payout.getPropertyName());
            payout.markProcessing(reference, result.transferCode(), now);
            if ("success".equalsIgnoreCase(result.status())) {
                payout.markPaid(result.transferCode(), now);
                if (paymentQueryApi != null) {
                    paymentQueryApi.recordEscrowRelease(
                            payout.getBookingId(),
                            payout.getNetAmountPesewas(),
                            reference);
                }
            }
            payouts.saveAndFlush(payout);
        } catch (Exception ex) {
            int attemptIndex = payout.getAttempts();
            Instant nextRetry = (attemptIndex + 1 < MAX_ATTEMPTS)
                    ? now.plus(RETRY_BACKOFFS.get(Math.min(attemptIndex, RETRY_BACKOFFS.size() - 1)))
                    : null;
            String msg = ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage();
            log.warn("Paystack payout transfer failed [payoutId={}, attempt={}, error={}]",
                    payout.getId(), attemptIndex + 1, msg);
            payout.markFailed(msg, nextRetry, true, now);
            payouts.saveAndFlush(payout);
        }
    }

    private void verifySignatureIfConfigured(String rawBody, String signatureHeader) {
        String activeSecret = credentialsProvider != null
                ? credentialsProvider.getWebhookSecret()
                : webhookSecret;
        if (activeSecret == null || activeSecret.isBlank()) {
            return;
        }
        if (signatureHeader == null || signatureHeader.isBlank()) {
            throw AppException.unauthenticated("Missing Paystack webhook signature");
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA512");
            mac.init(new SecretKeySpec(activeSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
            byte[] digest = mac.doFinal(rawBody.getBytes(StandardCharsets.UTF_8));
            String expectedHex = HexFormat.of().formatHex(digest);
            if (!MessageDigest.isEqual(
                    expectedHex.getBytes(StandardCharsets.UTF_8),
                    signatureHeader.trim().toLowerCase().getBytes(StandardCharsets.UTF_8))) {
                throw AppException.unauthenticated("Invalid Paystack webhook signature");
            }
        } catch (AppException ex) {
            throw ex;
        } catch (Exception ex) {
            throw AppException.unauthenticated("Unable to verify Paystack webhook signature");
        }
    }

    private UUID resolveOrganizationId(UUID ownerUserId) {
        if (ownerUserId == null || organizationAccessApi == null) {
            return null;
        }
        List<OrgMembership> memberships = organizationAccessApi.findMembershipsByUserId(ownerUserId);
        return memberships.isEmpty() ? null : memberships.get(0).organizationId();
    }

    private void notifyOwner(Payout payout, String eventType, String title, String body) {
        if (notificationSender == null || payout.getOwnerUserId() == null) {
            return;
        }
        notificationSender.send(new NotificationRequest(
                payout.getOwnerUserId(),
                eventType,
                title,
                body,
                Map.of("bookingId", payout.getBookingId().toString(), "payoutId", payout.getId().toString()),
                null,
                null));
    }

    private static OwnerPayoutResponse toResponse(Payout p) {
        return new OwnerPayoutResponse(
                p.getId(),
                p.getBookingId(),
                p.getPropertyId(),
                p.getPropertyName(),
                p.getGrossAmountPesewas(),
                p.getPlatformFeePesewas(),
                p.getNetAmountPesewas(),
                p.getCurrency(),
                p.getStatus(),
                p.getTransferReference(),
                p.getPaystackTransferCode(),
                p.getFailureReason(),
                p.getAttempts(),
                p.getScheduledFor(),
                p.getSettledAt(),
                p.getCreatedAt());
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> castStringMap(Map<?, ?> raw) {
        return (Map<String, Object>) raw;
    }

    private static String asString(Object value) {
        return value == null ? null : String.valueOf(value);
    }

    record OwnerPayoutResponse(
            UUID id,
            UUID bookingId,
            UUID propertyId,
            String propertyName,
            long grossAmountPesewas,
            long platformFeePesewas,
            long netAmountPesewas,
            String currency,
            String status,
            String transferReference,
            String paystackTransferCode,
            String failureReason,
            int attempts,
            Instant scheduledFor,
            Instant settledAt,
            Instant createdAt) {
    }
}
