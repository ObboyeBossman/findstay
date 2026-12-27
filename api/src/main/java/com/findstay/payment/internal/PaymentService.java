package com.findstay.payment.internal;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.findstay.audit.api.AuditRecord;
import com.findstay.audit.api.AuditRecorder;
import com.findstay.booking.api.BookingApi;
import com.findstay.booking.api.BookingStatus;
import com.findstay.booking.api.BookingView;
import com.findstay.organization.api.OrganizationAccessApi;
import com.findstay.organization.api.OrganizationSummary;
import com.findstay.payment.api.PaystackCredentialsProvider;
import com.findstay.payment.api.PaymentQueryApi;
import com.findstay.payment.api.SettledBookingPayment;
import com.findstay.payment.internal.PaymentDtos.BookingPaymentResponse;
import com.findstay.payment.internal.PaymentDtos.CheckoutResponse;
import com.findstay.payment.internal.PaymentDtos.LedgerEntryView;
import com.findstay.shared.error.AppException;
import com.findstay.shared.event.BookingAccepted;
import com.findstay.shared.event.BookingCancelled;
import com.findstay.shared.event.DomainEventPublisher;
import com.findstay.shared.event.PaymentFailed;
import com.findstay.shared.event.PaymentSucceeded;
import com.findstay.shared.id.IdGenerator;
import com.findstay.shared.security.OrgScope;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Escrow payment lifecycle ({@code S2-09}–{@code S2-11}):
 * creates decoupled charges, initiates hosted Paystack checkout (MoMo/card), verifies HMAC-SHA512
 * webhooks idempotently, records append-only escrow ledger entries, confirms paid bookings,
 * and exposes settled amounts to {@code payout} via {@link PaymentQueryApi}.
 */
@Service
class PaymentService implements PaymentQueryApi {

    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);
    private static final int BPS_DENOMINATOR = 10_000;

    private final ChargeRepository chargeRepository;
    private final PaymentTransactionRepository txRepository;
    private final LedgerEntryRepository ledgerRepository;
    private final WebhookEventRepository webhookRepository;
    private final PaystackCheckoutGateway gateway;
    private final BookingApi bookingApi;
    private final OrganizationAccessApi organizationAccessApi;
    private final AuditRecorder auditRecorder;
    private final DomainEventPublisher events;
    private final OrgScope orgScope;
    private final ObjectMapper objectMapper;
    private final IdGenerator idGenerator;
    private final Clock clock;
    private final PaystackCredentialsProvider credentialsProvider;
    private final int commissionBps;
    private final int convenienceFeeBps;
    private final String defaultCallbackUrl;

    PaymentService(
            ChargeRepository chargeRepository,
            PaymentTransactionRepository txRepository,
            LedgerEntryRepository ledgerRepository,
            WebhookEventRepository webhookRepository,
            PaystackCheckoutGateway gateway,
            BookingApi bookingApi,
            OrganizationAccessApi organizationAccessApi,
            AuditRecorder auditRecorder,
            DomainEventPublisher events,
            OrgScope orgScope,
            ObjectMapper objectMapper,
            IdGenerator idGenerator,
            Clock clock,
            PaystackCredentialsProvider credentialsProvider,
            @Value("${findstay.payments.commission-bps:0}") int commissionBps,
            @Value("${findstay.payments.convenience-fee-bps:0}") int convenienceFeeBps,
            @Value("${findstay.payments.callback-url:http://localhost:3000/payments/callback}") String defaultCallbackUrl
    ) {
        this.chargeRepository = chargeRepository;
        this.txRepository = txRepository;
        this.ledgerRepository = ledgerRepository;
        this.webhookRepository = webhookRepository;
        this.gateway = gateway;
        this.bookingApi = bookingApi;
        this.organizationAccessApi = organizationAccessApi;
        this.auditRecorder = auditRecorder;
        this.events = events;
        this.orgScope = orgScope;
        this.objectMapper = objectMapper;
        this.idGenerator = idGenerator;
        this.clock = clock;
        this.credentialsProvider = credentialsProvider;
        this.commissionBps = Math.max(0, Math.min(commissionBps, BPS_DENOMINATOR));
        this.convenienceFeeBps = Math.max(0, Math.min(convenienceFeeBps, BPS_DENOMINATOR));
        this.defaultCallbackUrl = defaultCallbackUrl;
    }

    /** Creates an OPEN escrow charge automatically when an owner accepts a booking request. */
    @EventListener
    @Transactional
    public void onBookingAccepted(BookingAccepted event) {
        bookingApi.findById(event.bookingId()).ifPresent(this::ensureChargeForBooking);
    }

    @Transactional
    Charge createStandaloneCharge(
            UUID organizationId,
            UUID propertyId,
            String sourceType,
            UUID sourceId,
            UUID payerUserId,
            long subtotalPesewas
    ) {
        Optional<Charge> existing = chargeRepository.findBySourceTypeAndSourceId(sourceType, sourceId);
        if (existing.isPresent()) {
            return existing.get();
        }
        long convenienceFee = applyBps(subtotalPesewas, convenienceFeeBps);
        long commission = applyBps(subtotalPesewas, commissionBps);
        long total = Math.addExact(subtotalPesewas, convenienceFee);
        Instant now = clock.instant();
        Charge charge = new Charge(
                idGenerator.newId(),
                organizationId,
                propertyId,
                sourceType,
                sourceId,
                payerUserId,
                subtotalPesewas,
                convenienceFee,
                commission,
                total,
                now
        );
        return chargeRepository.saveAndFlush(charge);
    }

    @Transactional
    CheckoutResponse initializeCheckout(
            UUID callerUserId,
            String callerEmail,
            UUID bookingId,
            String requestedCallbackUrl
    ) {
        BookingView booking = bookingApi.findById(bookingId)
                .filter(b -> b.guestUserId().equals(callerUserId))
                .orElseThrow(() -> AppException.notFound("Booking", bookingId));

        if (booking.status() != BookingStatus.AWAITING_PAYMENT) {
            throw AppException.conflict("Booking is not awaiting payment (current status: " + booking.status() + ")");
        }
        if (booking.paymentExpiresAt() != null && booking.paymentExpiresAt().isBefore(clock.instant())) {
            throw AppException.conflict("The payment window for this booking has expired");
        }

        Charge charge = ensureChargeForBooking(booking);
        if (Charge.STATUS_PAID.equals(charge.getStatus())) {
            throw AppException.conflict("This booking has already been paid");
        }

        String reference = "FS-" + booking.bookingId().toString().substring(0, 8) + "-"
                + UUID.randomUUID().toString().substring(0, 8);
        String callbackUrl = (requestedCallbackUrl != null && !requestedCallbackUrl.isBlank())
                ? requestedCallbackUrl.trim()
                : defaultCallbackUrl;
        String email = (callerEmail != null && !callerEmail.isBlank())
                ? callerEmail.trim()
                : "guest-" + callerUserId + "@findstay.local";

        PaystackCheckoutGateway.InitResult init = gateway.initialize(
                email,
                charge.getTotalPesewas(),
                reference,
                callbackUrl,
                Map.of(
                        "bookingId", booking.bookingId().toString(),
                        "chargeId", charge.getId().toString()
                )
        );

        Instant now = clock.instant();
        PaymentTransaction tx = txRepository.saveAndFlush(new PaymentTransaction(
                idGenerator.newId(),
                charge.getId(),
                reference,
                init.channel(),
                init.authorizationUrl(),
                charge.getTotalPesewas(),
                now
        ));

        auditRecorder.record(new AuditRecord(
                callerUserId,
                charge.getOrganizationId(),
                "payment.checkout.initialized",
                "PAYMENT_CHARGE",
                charge.getId().toString(),
                Map.of("reference", reference, "amountPesewas", charge.getTotalPesewas(), "stub", init.stub())
        ));

        return new CheckoutResponse(
                charge.getId(),
                tx.getId(),
                booking.bookingId(),
                reference,
                init.authorizationUrl(),
                tx.getAmountPesewas(),
                tx.getCurrency(),
                init.stub()
        );
    }

    @Transactional
    BookingPaymentResponse verifyTransaction(UUID callerUserId, String reference) {
        PaymentTransaction tx = txRepository.findByProviderReference(reference)
                .orElseThrow(() -> AppException.notFound("PaymentTransaction", reference));
        Charge charge = chargeRepository.findByIdForUpdate(tx.getChargeId())
                .orElseThrow(() -> AppException.notFound("Charge", tx.getChargeId()));

        if (!charge.getPayerUserId().equals(callerUserId)) {
            throw AppException.notFound("PaymentTransaction", reference);
        }

        if (PaymentTransaction.STATUS_SUCCEEDED.equals(tx.getStatus())
                && Charge.STATUS_PAID.equals(charge.getStatus())) {
            return toResponse(charge);
        }

        PaystackCheckoutGateway.VerifyResult result = gateway.verify(reference);
        if (result.succeeded()) {
            if (result.amountPesewas() > 0 && result.amountPesewas() != charge.getTotalPesewas()) {
                log.error("Amount mismatch on verify for reference={}: expected={} got={}",
                        reference, charge.getTotalPesewas(), result.amountPesewas());
                markTransactionFailed(tx, charge, "Paid amount does not match expected charge total", callerUserId);
                return toResponse(charge);
            }
            settleChargeInEscrow(tx, charge, result.channel(), callerUserId);
        } else if (result.failed()) {
            markTransactionFailed(tx, charge, result.failureReason(), callerUserId);
        }

        return toResponse(charge);
    }

    @Transactional
    boolean handleChargeWebhook(String rawBody, String signatureHeader) {
        if (!isValidSignature(rawBody, signatureHeader)) {
            throw AppException.forbidden("Invalid Paystack webhook signature");
        }

        Map<String, Object> payload;
        try {
            payload = objectMapper.readValue(rawBody, new TypeReference<>() {});
        } catch (Exception ex) {
            throw AppException.validation("Malformed webhook JSON payload", List.of());
        }

        String eventType = stringValue(payload.get("event"));
        Map<String, Object> data = payload.get("data") instanceof Map<?, ?> m
                ? castMap(m)
                : Map.of();
        String reference = stringValue(data.get("reference"));
        String dataId = stringValue(data.get("id"));
        String providerEventId = (eventType != null ? eventType : "unknown") + ":"
                + (dataId != null ? dataId : (reference != null ? reference : UUID.randomUUID().toString()));

        if (webhookRepository.existsByProviderAndProviderEventId(PaymentTransaction.PROVIDER_PAYSTACK, providerEventId)) {
            return false; // idempotent replay ignored
        }

        webhookRepository.saveAndFlush(new WebhookEvent(
                idGenerator.newId(),
                PaymentTransaction.PROVIDER_PAYSTACK,
                providerEventId,
                eventType != null ? eventType : "unknown",
                true,
                rawBody,
                clock.instant()
        ));

        if (reference == null || reference.isBlank()) {
            return false;
        }
        Optional<PaymentTransaction> txOpt = txRepository.findByProviderReference(reference);
        if (txOpt.isEmpty()) {
            return false;
        }
        PaymentTransaction tx = txOpt.get();
        Charge charge = chargeRepository.findByIdForUpdate(tx.getChargeId()).orElse(null);
        if (charge == null) {
            return false;
        }

        if ("charge.success".equalsIgnoreCase(eventType)) {
            long paidAmount = data.get("amount") instanceof Number n ? n.longValue() : charge.getTotalPesewas();
            if (paidAmount != charge.getTotalPesewas()) {
                log.error("Amount mismatch on webhook reference={}: expected={} got={}",
                        reference, charge.getTotalPesewas(), paidAmount);
                markTransactionFailed(tx, charge, "Webhook amount mismatch", charge.getPayerUserId());
                return true;
            }
            String channel = stringValue(data.get("channel"));
            settleChargeInEscrow(tx, charge, channel != null ? channel.toUpperCase() : "HOSTED", charge.getPayerUserId());
            return true;
        }

        if ("charge.failed".equalsIgnoreCase(eventType)) {
            String reason = stringValue(data.get("gateway_response"));
            markTransactionFailed(tx, charge, reason != null ? reason : "Payment failed", charge.getPayerUserId());
            return true;
        }

        return false;
    }

    @Transactional(readOnly = true)
    BookingPaymentResponse getBookingPayment(UUID callerUserId, UUID bookingId) {
        BookingView booking = bookingApi.findById(bookingId)
                .orElseThrow(() -> AppException.notFound("Booking", bookingId));

        boolean isGuest = booking.guestUserId().equals(callerUserId);
        if (!isGuest) {
            orgScope.requirePropertyAccess(callerUserId, booking.organizationId(), booking.propertyId(), "Booking");
        }

        Charge charge = chargeRepository.findBySourceTypeAndSourceId(Charge.SOURCE_BOOKING, bookingId)
                .orElseThrow(() -> AppException.notFound("Charge", bookingId));
        return toResponse(charge);
    }

    // -------------------------------------------------------------------------
    // Public PaymentQueryApi seam (consumed by S3-02 payout)
    // -------------------------------------------------------------------------

    @Override
    @Transactional(readOnly = true)
    public Optional<SettledBookingPayment> findPaidBookingSettlement(UUID bookingId) {
        return chargeRepository.findBySourceTypeAndSourceId(Charge.SOURCE_BOOKING, bookingId)
                .filter(c -> Charge.STATUS_PAID.equals(c.getStatus()))
                .map(c -> new SettledBookingPayment(
                        c.getId(),
                        bookingId,
                        c.getOrganizationId(),
                        c.getPropertyId(),
                        c.getSubtotalPesewas(),
                        c.getCommissionPesewas(),
                        c.getConvenienceFeePesewas(),
                        c.netOwnerPayoutPesewas(),
                        computeEscrowHeld(c.getId()),
                        c.getCurrency()
                ));
    }

    @Override
    @Transactional
    public void recordEscrowRelease(UUID bookingId, long netOwnerPayoutPesewas, String payoutReference) {
        if (bookingId == null || payoutReference == null || payoutReference.isBlank()) {
            return;
        }
        Optional<Charge> chargeOpt = chargeRepository.findBySourceTypeAndSourceId(Charge.SOURCE_BOOKING, bookingId);
        if (chargeOpt.isEmpty()) {
            return;
        }
        if (ledgerRepository.existsByReferenceAndEntryType(payoutReference, LedgerEntry.TYPE_ESCROW_RELEASE_PAYOUT)) {
            return; // idempotent
        }
        Charge charge = chargeOpt.get();
        ledgerRepository.saveAndFlush(new LedgerEntry(
                idGenerator.newId(),
                charge.getId(),
                charge.getOrganizationId(),
                charge.getPropertyId(),
                bookingId,
                LedgerEntry.TYPE_ESCROW_RELEASE_PAYOUT,
                LedgerEntry.DIR_DEBIT,
                Math.max(0L, netOwnerPayoutPesewas),
                payoutReference,
                clock.instant()
        ));
    }

    /**
     * Refunds held escrow funds back to the guest when a confirmed booking is rejected upon
     * physical room inspection before check-in.
     */
    @EventListener
    @Transactional
    public void onBookingCancelled(BookingCancelled event) {
        if (event == null || !"GUEST_INSPECTION_REFUND".equals(event.cancelledByRole())) {
            return;
        }
        Optional<Charge> chargeOpt = chargeRepository.findBySourceTypeAndSourceId(
                Charge.SOURCE_BOOKING, event.bookingId());
        if (chargeOpt.isEmpty()) {
            return;
        }
        Charge charge = chargeOpt.get();
        if (!Charge.STATUS_PAID.equals(charge.getStatus())) {
            return;
        }
        String refundRef = "REF_" + event.bookingId();
        if (ledgerRepository.existsByReferenceAndEntryType(refundRef, LedgerEntry.TYPE_REFUND_REVERSAL)) {
            return; // idempotent
        }

        long escrowHeld = computeEscrowHeld(charge.getId());
        if (escrowHeld <= 0L) {
            throw AppException.conflict("Escrow funds have already been released or refunded");
        }

        String providerRef = txRepository.findByChargeIdOrderByCreatedAtDesc(charge.getId()).stream()
                .filter(tx -> PaymentTransaction.STATUS_SUCCEEDED.equals(tx.getStatus()))
                .map(PaymentTransaction::getProviderReference)
                .findFirst()
                .orElse(null);

        if (providerRef != null && gateway.isLiveConfigured()) {
            try {
                gateway.refund(providerRef, charge.getTotalPesewas(), event.reason());
            } catch (RuntimeException ex) {
                log.warn("Paystack refund API call failed for booking={} ({}); recording ledger reversal for manual reconciliation",
                        event.bookingId(), ex.getClass().getSimpleName());
            }
        }

        Instant now = clock.instant();
        charge.markRefunded(now);
        chargeRepository.saveAndFlush(charge);

        ledgerRepository.saveAndFlush(new LedgerEntry(
                idGenerator.newId(),
                charge.getId(),
                charge.getOrganizationId(),
                charge.getPropertyId(),
                event.bookingId(),
                LedgerEntry.TYPE_REFUND_REVERSAL,
                LedgerEntry.DIR_DEBIT,
                escrowHeld,
                refundRef,
                now
        ));

        auditRecorder.record(AuditRecord.withReason(
                event.guestUserId(),
                charge.getOrganizationId(),
                "payment.escrow_refunded",
                "CHARGE",
                charge.getId().toString(),
                event.reason()
        ));
    }

    // -------------------------------------------------------------------------
    // Internals
    // -------------------------------------------------------------------------

    private Charge ensureChargeForBooking(BookingView booking) {
        return createStandaloneCharge(
                booking.organizationId(),
                booking.propertyId(),
                Charge.SOURCE_BOOKING,
                booking.bookingId(),
                booking.guestUserId(),
                booking.subtotalPesewas()
        );
    }

    private void settleChargeInEscrow(PaymentTransaction tx, Charge charge, String channel, UUID actorUserId) {
        if (Charge.STATUS_PAID.equals(charge.getStatus())
                && PaymentTransaction.STATUS_SUCCEEDED.equals(tx.getStatus())) {
            return; // idempotent
        }

        Instant now = clock.instant();
        tx.markSucceeded(channel, now);
        txRepository.saveAndFlush(tx);

        charge.markPaid(now);
        chargeRepository.saveAndFlush(charge);

        UUID bookingId = Charge.SOURCE_BOOKING.equals(charge.getSourceType()) ? charge.getSourceId() : null;
        String ref = tx.getProviderReference();

        // Append-only escrow credit for the full amount held by FindStay
        appendLedgerIfAbsent(charge, bookingId, LedgerEntry.TYPE_GUEST_PAYMENT_HELD,
                LedgerEntry.DIR_CREDIT, charge.getTotalPesewas(), ref, now);
        if (charge.getCommissionPesewas() > 0) {
            appendLedgerIfAbsent(charge, bookingId, LedgerEntry.TYPE_PLATFORM_COMMISSION,
                    LedgerEntry.DIR_DEBIT, charge.getCommissionPesewas(), ref, now);
        }
        if (charge.getConvenienceFeePesewas() > 0) {
            appendLedgerIfAbsent(charge, bookingId, LedgerEntry.TYPE_CONVENIENCE_FEE,
                    LedgerEntry.DIR_DEBIT, charge.getConvenienceFeePesewas(), ref, now);
        }

        auditRecorder.record(new AuditRecord(
                actorUserId,
                charge.getOrganizationId(),
                "payment.settled.escrow",
                "PAYMENT_CHARGE",
                charge.getId().toString(),
                Map.of(
                        "reference", ref,
                        "totalPesewas", charge.getTotalPesewas(),
                        "commissionPesewas", charge.getCommissionPesewas(),
                        "netOwnerPayoutPesewas", charge.netOwnerPayoutPesewas()
                )
        ));

        if (bookingId != null) {
            BookingView confirmed = bookingApi.confirmPaidBooking(bookingId, actorUserId);
            OrganizationSummary org = organizationAccessApi.findOrganizationById(charge.getOrganizationId()).orElse(null);
            events.publish(new PaymentSucceeded(
                    events.newMeta(),
                    tx.getId(),
                    bookingId,
                    confirmed.propertyId(),
                    confirmed.propertyName(),
                    confirmed.guestUserId(),
                    confirmed.ownerUserId(),
                    null,
                    null,
                    org != null ? org.contactEmail() : null,
                    org != null ? org.contactPhone() : null,
                    charge.getTotalPesewas(),
                    ref
            ));
        }
    }

    private void markTransactionFailed(PaymentTransaction tx, Charge charge, String reason, UUID actorUserId) {
        if (PaymentTransaction.STATUS_SUCCEEDED.equals(tx.getStatus())) {
            return;
        }
        Instant now = clock.instant();
        String cleanReason = (reason == null || reason.isBlank()) ? "Payment failed" : reason.trim();
        tx.markFailed(cleanReason, now);
        txRepository.saveAndFlush(tx);

        auditRecorder.record(AuditRecord.withReason(
                actorUserId,
                charge.getOrganizationId(),
                "payment.failed",
                "PAYMENT_CHARGE",
                charge.getId().toString(),
                cleanReason
        ));

        if (Charge.SOURCE_BOOKING.equals(charge.getSourceType())) {
            bookingApi.findById(charge.getSourceId()).ifPresent(booking -> {
                OrganizationSummary org = organizationAccessApi.findOrganizationById(charge.getOrganizationId()).orElse(null);
                events.publish(new PaymentFailed(
                        events.newMeta(),
                        tx.getId(),
                        booking.bookingId(),
                        booking.propertyId(),
                        booking.propertyName(),
                        booking.guestUserId(),
                        booking.ownerUserId(),
                        null,
                        null,
                        org != null ? org.contactEmail() : null,
                        org != null ? org.contactPhone() : null,
                        charge.getTotalPesewas(),
                        cleanReason
                ));
            });
        }
    }

    private void appendLedgerIfAbsent(
            Charge charge,
            UUID bookingId,
            String entryType,
            String direction,
            long amountPesewas,
            String reference,
            Instant now
    ) {
        if (ledgerRepository.existsByReferenceAndEntryType(reference, entryType)) {
            return;
        }
        ledgerRepository.saveAndFlush(new LedgerEntry(
                idGenerator.newId(),
                charge.getId(),
                charge.getOrganizationId(),
                charge.getPropertyId(),
                bookingId,
                entryType,
                direction,
                amountPesewas,
                reference,
                now
        ));
    }

    private long computeEscrowHeld(UUID chargeId) {
        long balance = 0L;
        for (LedgerEntry entry : ledgerRepository.findByChargeIdOrderByCreatedAtAsc(chargeId)) {
            if (LedgerEntry.DIR_CREDIT.equals(entry.getDirection())) {
                balance += entry.getAmountPesewas();
            } else {
                balance -= entry.getAmountPesewas();
            }
        }
        return Math.max(0L, balance);
    }

    private BookingPaymentResponse toResponse(Charge c) {
        List<LedgerEntry> entries = ledgerRepository.findByChargeIdOrderByCreatedAtAsc(c.getId());
        long held = 0L;
        for (LedgerEntry e : entries) {
            held += LedgerEntry.DIR_CREDIT.equals(e.getDirection()) ? e.getAmountPesewas() : -e.getAmountPesewas();
        }
        List<LedgerEntryView> views = entries.stream()
                .map(e -> new LedgerEntryView(
                        e.getEntryType(),
                        e.getDirection(),
                        e.getAmountPesewas(),
                        e.getCurrency(),
                        e.getReference(),
                        e.getCreatedAt()
                ))
                .toList();
        return new BookingPaymentResponse(
                c.getId(),
                c.getSourceId(),
                c.getStatus(),
                c.getSubtotalPesewas(),
                c.getConvenienceFeePesewas(),
                c.getCommissionPesewas(),
                c.getTotalPesewas(),
                Math.max(0L, held),
                c.getCurrency(),
                c.getSettledAt(),
                views
        );
    }

    private boolean isValidSignature(String rawBody, String signatureHeader) {
        String webhookSecret = credentialsProvider.getWebhookSecret();
        if (webhookSecret.isBlank()) {
            return true; // dev/test mode without Paystack webhook secret
        }
        if (signatureHeader == null || signatureHeader.isBlank()) {
            return false;
        }
        try {
            Mac hmac = Mac.getInstance("HmacSHA512");
            hmac.init(new SecretKeySpec(webhookSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
            byte[] digest = hmac.doFinal(rawBody.getBytes(StandardCharsets.UTF_8));
            String expected = HexFormat.of().formatHex(digest);
            return MessageDigest.isEqual(
                    expected.getBytes(StandardCharsets.UTF_8),
                    signatureHeader.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
            );
        } catch (Exception ex) {
            return false;
        }
    }

    private static long applyBps(long amountPesewas, int bps) {
        if (bps <= 0 || amountPesewas <= 0) return 0L;
        return Math.round((amountPesewas * (double) bps) / BPS_DENOMINATOR);
    }

    private static String stringValue(Object value) {
        return value == null ? null : String.valueOf(value);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> castMap(Map<?, ?> map) {
        return (Map<String, Object>) map;
    }
}
