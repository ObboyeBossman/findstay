package com.findstay.booking.internal;

import com.findstay.audit.api.AuditRecord;
import com.findstay.audit.api.AuditRecorder;
import com.findstay.availability.api.AvailabilityBlockReason;
import com.findstay.availability.api.AvailabilityBlockView;
import com.findstay.availability.api.AvailabilityGate;
import com.findstay.booking.api.BookingApi;
import com.findstay.booking.api.BookingStatus;
import com.findstay.booking.api.BookingView;
import com.findstay.booking.internal.BookingDtos.BookingHistoryItem;
import com.findstay.booking.internal.BookingDtos.BookingResponse;
import com.findstay.booking.internal.BookingDtos.CheckinCodeResponse;
import com.findstay.booking.internal.BookingDtos.CreateBookingRequest;
import com.findstay.listing.api.CatalogQuery;
import com.findstay.listing.api.PublicListingProjection;
import com.findstay.listing.api.UnitSummaryView;
import com.findstay.organization.api.OrganizationAccessApi;
import com.findstay.organization.api.OrganizationSummary;
import com.findstay.shared.error.ApiError;
import com.findstay.shared.error.AppException;
import com.findstay.shared.error.ErrorCode;
import com.findstay.shared.event.BookingAccepted;
import com.findstay.shared.event.BookingCancelled;
import com.findstay.shared.event.BookingCheckedIn;
import com.findstay.shared.event.BookingConfirmed;
import com.findstay.shared.event.BookingDeclined;
import com.findstay.shared.event.BookingExpired;
import com.findstay.shared.event.BookingRequested;
import com.findstay.shared.event.DomainEventPublisher;
import com.findstay.shared.id.IdGenerator;
import com.findstay.shared.security.OrgMembership;
import com.findstay.shared.security.OrgRole;
import com.findstay.shared.security.OrgScope;
import com.findstay.shared.time.GhanaTime;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Core Sprint 2 booking service ({@code S2-05}–{@code S2-08}).
 *
 * <p>Follows the settled {@code P-03} lifecycle:
 * <ol>
 *   <li>{@code PENDING} does not hold the unit.</li>
 *   <li>Owner/staff acceptance places a {@code HOLD} block (GiST-protected against double-booking),
 *       starts the payment window ({@code findstay.booking.payment-window-minutes}, default 30 min),
 *       and auto-declines overlapping {@code PENDING} requests for the same unit.</li>
 *   <li>Verified payment calls {@link #confirmPaidBooking(UUID, UUID)} to promote the {@code HOLD}
 *       to {@code BOOKING} and transition to {@code CONFIRMED}.</li>
 *   <li>Declining, cancelling, or expiring releases the {@code HOLD}/{@code BOOKING} block.</li>
 * </ol>
 */
@Service
class BookingService implements BookingApi {

    private static final long MAX_NIGHTS = 365;
    private static final int CHECKIN_CODE_TTL_MINUTES = 15;
    private static final int MAX_CHECKIN_CODE_ATTEMPTS = 5;
    private static final SecureRandom CHECKIN_CODE_RNG = new SecureRandom();

    private final BookingRepository bookingRepository;
    private final BookingStatusHistoryRepository historyRepository;
    private final CatalogQuery catalogQuery;
    private final AvailabilityGate availabilityGate;
    private final OrganizationAccessApi organizationAccessApi;
    private final AuditRecorder auditRecorder;
    private final DomainEventPublisher events;
    private final OrgScope orgScope;
    private final IdGenerator idGenerator;
    private final Clock clock;
    private final int paymentWindowMinutes;
    private final boolean cancelConfirmedEnabled;

    BookingService(
            BookingRepository bookingRepository,
            BookingStatusHistoryRepository historyRepository,
            CatalogQuery catalogQuery,
            AvailabilityGate availabilityGate,
            OrganizationAccessApi organizationAccessApi,
            AuditRecorder auditRecorder,
            DomainEventPublisher events,
            OrgScope orgScope,
            IdGenerator idGenerator,
            Clock clock,
            @Value("${findstay.booking.payment-window-minutes:30}") int paymentWindowMinutes,
            @Value("${findstay.booking.cancel-confirmed-enabled:false}") boolean cancelConfirmedEnabled
    ) {
        this.bookingRepository = bookingRepository;
        this.historyRepository = historyRepository;
        this.catalogQuery = catalogQuery;
        this.availabilityGate = availabilityGate;
        this.organizationAccessApi = organizationAccessApi;
        this.auditRecorder = auditRecorder;
        this.events = events;
        this.orgScope = orgScope;
        this.idGenerator = idGenerator;
        this.clock = clock;
        this.paymentWindowMinutes = Math.max(1, paymentWindowMinutes);
        this.cancelConfirmedEnabled = cancelConfirmedEnabled;
    }

    @Transactional
    BookingResponse createBookingRequest(
            UUID guestUserId,
            String guestEmail,
            String guestPhone,
            CreateBookingRequest request
    ) {
        validateDates(request.checkInDate(), request.checkOutDate());

        PublicListingProjection listing = catalogQuery.findActiveListingByPropertyId(request.propertyId())
                .orElseThrow(() -> AppException.notFound("Property", request.propertyId()));

        UnitSummaryView unit = catalogQuery.findUnitById(request.unitId())
                .filter(u -> u.propertyId().equals(listing.propertyId()))
                .orElseThrow(() -> AppException.notFound("Unit", request.unitId()));

        if (request.guestsCount() > unit.maxGuests()) {
            throw AppException.validation(
                    "Selected room supports up to " + unit.maxGuests() + " guest(s)",
                    List.of(new ApiError.Detail("guestsCount", "Exceeds room capacity of " + unit.maxGuests()))
            );
        }

        if (unit.nightlyRatePesewas() <= 0) {
            throw AppException.businessRule("This room does not have an active nightly rate yet");
        }

        Instant startAt = GhanaTime.startOfDay(request.checkInDate());
        Instant endAt = GhanaTime.startOfDay(request.checkOutDate());
        if (!availabilityGate.isUnitAvailable(unit.unitId(), startAt, endAt)) {
            throw AppException.conflict("Selected dates are no longer available for this room");
        }

        long nightsLong = ChronoUnit.DAYS.between(request.checkInDate(), request.checkOutDate());
        int nights = Math.toIntExact(nightsLong);
        long subtotalPesewas = Math.multiplyExact(unit.nightlyRatePesewas(), nightsLong);
        long convenienceFeePesewas = 0L; // J-03 default: zero fee line until fee rules are enabled
        long totalPesewas = Math.addExact(subtotalPesewas, convenienceFeePesewas);

        OrganizationSummary org = organizationAccessApi.findOrganizationById(unit.organizationId()).orElse(null);
        UUID ownerUserId = organizationAccessApi.findPrimaryOwnerUserId(unit.organizationId()).orElse(null);
        String cleanNote = trimOrNull(request.guestNote());
        Instant now = clock.instant();

        Booking booking = new Booking(
                idGenerator.newId(),
                unit.organizationId(),
                listing.propertyId(),
                listing.name(),
                listing.town(),
                unit.unitId(),
                unit.name(),
                guestUserId,
                trimOrNull(guestEmail),
                trimOrNull(guestPhone),
                ownerUserId,
                request.checkInDate(),
                request.checkOutDate(),
                nights,
                request.guestsCount(),
                unit.nightlyRatePesewas(),
                subtotalPesewas,
                convenienceFeePesewas,
                totalPesewas,
                "GHS",
                cleanNote,
                now
        );
        bookingRepository.saveAndFlush(booking);

        recordHistory(booking.getId(), null, BookingStatus.PENDING, guestUserId, "GUEST", cleanNote, now);
        auditRecorder.record(new AuditRecord(
                guestUserId,
                booking.getOrganizationId(),
                "booking.requested",
                "BOOKING",
                booking.getId().toString(),
                Map.of(
                        "propertyId", booking.getPropertyId().toString(),
                        "unitId", booking.getUnitId().toString(),
                        "totalPesewas", booking.getTotalPesewas()
                )
        ));

        events.publish(new BookingRequested(
                events.newMeta(),
                booking.getId(),
                booking.getPropertyId(),
                booking.getPropertyName(),
                booking.getGuestUserId(),
                booking.getOwnerUserId(),
                booking.getGuestEmail(),
                booking.getGuestPhone(),
                org != null ? org.contactEmail() : null,
                org != null ? org.contactPhone() : null,
                booking.getCheckInDate(),
                booking.getCheckOutDate(),
                booking.getTotalPesewas()
        ));

        if (Boolean.TRUE.equals(request.instantPay())) {
            AvailabilityBlockView holdBlock = availabilityGate.placeBookingBlock(
                    booking.getUnitId(),
                    startAt,
                    endAt,
                    AvailabilityBlockReason.HOLD,
                    guestUserId
            );
            Instant expiresAt = now.plus(Duration.ofMinutes(paymentWindowMinutes));
            booking.transitionToAwaitingPayment(holdBlock.id(), expiresAt, "Instant escrow checkout", now);
            bookingRepository.saveAndFlush(booking);

            recordHistory(
                    booking.getId(),
                    BookingStatus.PENDING,
                    BookingStatus.AWAITING_PAYMENT,
                    guestUserId,
                    "GUEST",
                    "Proceeded directly to Paystack escrow checkout",
                    now
            );
            events.publish(new BookingAccepted(
                    events.newMeta(),
                    booking.getId(),
                    booking.getPropertyId(),
                    booking.getPropertyName(),
                    booking.getGuestUserId(),
                    booking.getOwnerUserId(),
                    booking.getGuestEmail(),
                    booking.getGuestPhone(),
                    org != null ? org.contactEmail() : null,
                    org != null ? org.contactPhone() : null
            ));
        }

        return toResponse(booking);
    }

    @Transactional(readOnly = true)
    List<BookingResponse> listGuestBookings(UUID guestUserId) {
        return bookingRepository.findByGuestUserIdOrderByCreatedAtDesc(guestUserId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    BookingResponse getGuestBooking(UUID guestUserId, UUID bookingId) {
        Booking booking = bookingRepository.findById(bookingId)
                .filter(b -> b.getGuestUserId().equals(guestUserId))
                .orElseThrow(() -> AppException.notFound("Booking", bookingId));
        return toResponse(booking);
    }

    @Transactional(readOnly = true)
    List<BookingResponse> listOwnerBookings(UUID userId) {
        OrgMembership membership = orgScope.requireActive(userId);
        List<Booking> bookings;
        if (membership.role() == OrgRole.OWNER) {
            bookings = bookingRepository.findByOrganizationIdOrderByCreatedAtDesc(membership.organizationId());
        } else if (membership.propertyIds().isEmpty()) {
            bookings = List.of();
        } else {
            bookings = bookingRepository.findByOrganizationIdAndPropertyIdInOrderByCreatedAtDesc(
                    membership.organizationId(),
                    membership.propertyIds()
            );
        }
        return bookings.stream().map(this::toResponse).toList();
    }

    @Transactional
    BookingResponse acceptBooking(UUID actorUserId, UUID bookingId, String reason) {
        Booking booking = bookingRepository.findByIdForUpdate(bookingId)
                .orElseThrow(() -> AppException.notFound("Booking", bookingId));
        OrgMembership membership = orgScope.requirePropertyAccess(
                actorUserId, booking.getOrganizationId(), booking.getPropertyId(), "Booking");

        BookingStateMachine.requireTransition(booking.getStatus(), BookingStatus.AWAITING_PAYMENT);

        Instant startAt = GhanaTime.startOfDay(booking.getCheckInDate());
        Instant endAt = GhanaTime.startOfDay(booking.getCheckOutDate());
        AvailabilityBlockView holdBlock = availabilityGate.placeBookingBlock(
                booking.getUnitId(),
                startAt,
                endAt,
                AvailabilityBlockReason.HOLD,
                actorUserId
        );

        Instant now = clock.instant();
        Instant expiresAt = now.plus(Duration.ofMinutes(paymentWindowMinutes));
        String cleanReason = trimOrNull(reason);
        BookingStatus previous = booking.getStatus();

        try {
            booking.transitionToAwaitingPayment(holdBlock.id(), expiresAt, cleanReason, now);
            bookingRepository.saveAndFlush(booking);
        } catch (RuntimeException ex) {
            availabilityGate.releaseBookingBlock(holdBlock.id());
            throw ex;
        }

        String actorRole = membership.role().name();
        recordHistory(booking.getId(), previous, BookingStatus.AWAITING_PAYMENT, actorUserId, actorRole, cleanReason, now);
        auditRecorder.record(new AuditRecord(
                actorUserId,
                booking.getOrganizationId(),
                "booking.accepted",
                "BOOKING",
                booking.getId().toString(),
                Map.of("holdBlockId", holdBlock.id().toString(), "paymentExpiresAt", expiresAt.toString())
        ));

        OrganizationSummary org = organizationAccessApi.findOrganizationById(booking.getOrganizationId()).orElse(null);
        events.publish(new BookingAccepted(
                events.newMeta(),
                booking.getId(),
                booking.getPropertyId(),
                booking.getPropertyName(),
                booking.getGuestUserId(),
                booking.getOwnerUserId(),
                booking.getGuestEmail(),
                booking.getGuestPhone(),
                org != null ? org.contactEmail() : null,
                org != null ? org.contactPhone() : null
        ));

        // P-03: auto-decline overlapping PENDING requests for the same unit
        declineOverlappingPendingRequests(booking, actorUserId, actorRole, now);

        return toResponse(booking);
    }

    @Transactional
    BookingResponse declineBooking(UUID actorUserId, UUID bookingId, String reason) {
        Booking booking = bookingRepository.findByIdForUpdate(bookingId)
                .orElseThrow(() -> AppException.notFound("Booking", bookingId));
        OrgMembership membership = orgScope.requirePropertyAccess(
                actorUserId, booking.getOrganizationId(), booking.getPropertyId(), "Booking");

        BookingStateMachine.requireTransition(booking.getStatus(), BookingStatus.DECLINED);

        String cleanReason = trimOrNull(reason);
        if (cleanReason == null) {
            throw AppException.validation(
                    "Provide a short reason when declining a booking request",
                    List.of(new ApiError.Detail("reason", "Reason is required"))
            );
        }

        Instant now = clock.instant();
        BookingStatus previous = booking.getStatus();
        String actorRole = membership.role().name();
        UUID blockToRelease = booking.getAvailabilityBlockId();

        booking.transitionToDeclined(cleanReason, now);
        bookingRepository.saveAndFlush(booking);
        availabilityGate.releaseBookingBlock(blockToRelease);

        recordHistory(booking.getId(), previous, BookingStatus.DECLINED, actorUserId, actorRole, cleanReason, now);
        auditRecorder.record(AuditRecord.withReason(
                actorUserId, booking.getOrganizationId(), "booking.declined", "BOOKING",
                booking.getId().toString(), cleanReason
        ));

        OrganizationSummary org = organizationAccessApi.findOrganizationById(booking.getOrganizationId()).orElse(null);
        events.publish(new BookingDeclined(
                events.newMeta(),
                booking.getId(),
                booking.getPropertyId(),
                booking.getPropertyName(),
                booking.getGuestUserId(),
                booking.getOwnerUserId(),
                booking.getGuestEmail(),
                booking.getGuestPhone(),
                org != null ? org.contactEmail() : null,
                org != null ? org.contactPhone() : null,
                cleanReason
        ));

        return toResponse(booking);
    }

    @Transactional
    BookingResponse cancelGuestBooking(UUID guestUserId, UUID bookingId, String reason) {
        Booking booking = bookingRepository.findByIdForUpdate(bookingId)
                .filter(b -> b.getGuestUserId().equals(guestUserId))
                .orElseThrow(() -> AppException.notFound("Booking", bookingId));
        return performCancel(booking, guestUserId, "GUEST", reason);
    }

    @Transactional
    BookingResponse checkInWithManagerQr(UUID guestUserId, UUID bookingId, String qrToken) {
        throw new AppException(
                ErrorCode.BUSINESS_RULE_VIOLATION,
                "Permanent QR check-in has been replaced with per-booking 6-digit check-in codes. Ask the host for your 6-digit check-in code."
        );
    }

    @Transactional
    CheckinCodeResponse generateCheckinCode(UUID actorUserId, UUID bookingId) {
        Booking booking = bookingRepository.findByIdForUpdate(bookingId)
                .orElseThrow(() -> AppException.notFound("Booking", bookingId));
        OrgMembership membership = orgScope.requirePropertyAccess(
                actorUserId, booking.getOrganizationId(), booking.getPropertyId(), "Booking");

        if (booking.getStatus() != BookingStatus.CONFIRMED
                || !"PAID".equalsIgnoreCase(booking.getPaymentStatus())) {
            throw new AppException(
                    ErrorCode.BUSINESS_RULE_VIOLATION,
                    "Check-in codes can only be generated for confirmed, escrow-paid bookings"
            );
        }

        Instant now = clock.instant();
        LocalDate todayGhana = GhanaTime.dateOf(now);
        if (todayGhana.isBefore(booking.getCheckInDate())) {
            throw new AppException(
                    ErrorCode.BUSINESS_RULE_VIOLATION,
                    "Check-in codes can only be generated on or after the booking check-in date ("
                            + booking.getCheckInDate() + ")"
            );
        }

        String code = String.format("%06d", CHECKIN_CODE_RNG.nextInt(1_000_000));
        String codeHash = hashCheckinCode(booking.getId(), code);
        Instant expiresAt = now.plus(Duration.ofMinutes(CHECKIN_CODE_TTL_MINUTES));

        booking.issueCheckinCode(codeHash, expiresAt, now);
        bookingRepository.saveAndFlush(booking);

        auditRecorder.record(new AuditRecord(
                actorUserId,
                booking.getOrganizationId(),
                "booking.checkin_code_issued",
                "BOOKING",
                booking.getId().toString(),
                Map.of(
                        "propertyId", booking.getPropertyId().toString(),
                        "actorRole", membership.role().name(),
                        "expiresAt", expiresAt.toString()
                )
        ));

        return new CheckinCodeResponse(booking.getId(), code, expiresAt);
    }

    @Transactional(noRollbackFor = AppException.class)
    BookingResponse checkInWithCode(UUID guestUserId, UUID bookingId, String rawCode) {
        Booking booking = bookingRepository.findByIdForUpdate(bookingId)
                .filter(b -> b.getGuestUserId().equals(guestUserId))
                .orElseThrow(() -> AppException.notFound("Booking", bookingId));

        BookingStateMachine.requireTransition(booking.getStatus(), BookingStatus.CHECKED_IN);
        if (!"PAID".equalsIgnoreCase(booking.getPaymentStatus())) {
            throw new AppException(
                    ErrorCode.BUSINESS_RULE_VIOLATION,
                    "Booking payment must be held in escrow before check-in"
            );
        }
        if (booking.isCheckinCodeLocked() || booking.getCheckinCodeAttempts() >= MAX_CHECKIN_CODE_ATTEMPTS) {
            throw new AppException(
                    ErrorCode.BUSINESS_RULE_VIOLATION,
                    "This check-in code is locked after 5 wrong attempts. Ask the host to generate a new code."
            );
        }
        if (booking.getCheckinCodeHash() == null || booking.getCheckinCodeExpiresAt() == null) {
            throw new AppException(
                    ErrorCode.BUSINESS_RULE_VIOLATION,
                    "No active check-in code has been generated for this booking yet. Ask the host to click Get Check-In Code."
            );
        }

        Instant now = clock.instant();
        if (now.isAfter(booking.getCheckinCodeExpiresAt())) {
            throw new AppException(
                    ErrorCode.BUSINESS_RULE_VIOLATION,
                    "This check-in code has expired. Ask the host to generate a new 6-digit code."
            );
        }

        String cleanCode = rawCode == null ? "" : rawCode.trim();
        byte[] expectedHash = booking.getCheckinCodeHash().getBytes(StandardCharsets.UTF_8);
        byte[] actualHash = hashCheckinCode(booking.getId(), cleanCode).getBytes(StandardCharsets.UTF_8);
        if (!MessageDigest.isEqual(expectedHash, actualHash)) {
            booking.recordFailedCheckinCodeAttempt(MAX_CHECKIN_CODE_ATTEMPTS, now);
            bookingRepository.saveAndFlush(booking);

            if (booking.isCheckinCodeLocked()) {
                auditRecorder.record(new AuditRecord(
                        guestUserId,
                        booking.getOrganizationId(),
                        "booking.checkin_code_locked",
                        "BOOKING",
                        booking.getId().toString(),
                        Map.of("attempts", booking.getCheckinCodeAttempts())
                ));
                throw new AppException(
                        ErrorCode.BUSINESS_RULE_VIOLATION,
                        "Too many wrong check-in code attempts. The code is now locked — ask the host to generate a new code."
                );
            }

            int remaining = MAX_CHECKIN_CODE_ATTEMPTS - booking.getCheckinCodeAttempts();
            throw AppException.validation(
                    "Incorrect check-in code. " + remaining + " attempt" + (remaining == 1 ? "" : "s") + " remaining.",
                    List.of(new ApiError.Detail("code", "Enter the 6-digit code shown by your host"))
            );
        }

        BookingStatus previous = booking.getStatus();
        booking.markCheckinCodeUsedAndCheckIn(now);
        bookingRepository.saveAndFlush(booking);

        recordHistory(
                booking.getId(),
                previous,
                BookingStatus.CHECKED_IN,
                guestUserId,
                "GUEST",
                "Room confirmed and checked in with 6-digit booking code",
                now
        );
        auditRecorder.record(new AuditRecord(
                guestUserId,
                booking.getOrganizationId(),
                "booking.checked_in_code",
                "BOOKING",
                booking.getId().toString(),
                Map.of("propertyId", booking.getPropertyId().toString())
        ));

        OrganizationSummary org = organizationAccessApi.findOrganizationById(booking.getOrganizationId()).orElse(null);
        events.publish(new BookingCheckedIn(
                events.newMeta(),
                booking.getId(),
                booking.getPropertyId(),
                booking.getPropertyName(),
                booking.getGuestUserId(),
                booking.getOwnerUserId(),
                booking.getGuestEmail(),
                booking.getGuestPhone(),
                org != null ? org.contactEmail() : null,
                org != null ? org.contactPhone() : null
        ));

        return toResponse(booking);
    }

    private static String hashCheckinCode(UUID bookingId, String code) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashed = digest.digest((bookingId.toString() + ":" + code).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashed);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    @Transactional
    BookingResponse refundConfirmedBookingOnInspection(UUID guestUserId, UUID bookingId, String reason) {
        Booking booking = bookingRepository.findByIdForUpdate(bookingId)
                .filter(b -> b.getGuestUserId().equals(guestUserId))
                .orElseThrow(() -> AppException.notFound("Booking", bookingId));

        if (booking.getStatus() != BookingStatus.CONFIRMED) {
            throw AppException.conflict(
                    "Escrow refunds on inspection are only available for confirmed bookings before check-in"
            );
        }
        String cleanReason = trimOrNull(reason);
        if (cleanReason == null) {
            throw AppException.validation(
                    "Please describe why the room did not match what was listed",
                    List.of(new ApiError.Detail("reason", "Reason is required for an escrow refund"))
            );
        }

        Instant now = clock.instant();
        BookingStatus previous = booking.getStatus();
        UUID blockToRelease = booking.getAvailabilityBlockId();

        booking.markRefundedOnInspection(cleanReason, now);
        bookingRepository.saveAndFlush(booking);
        availabilityGate.releaseBookingBlock(blockToRelease);

        recordHistory(
                booking.getId(),
                previous,
                BookingStatus.CANCELLED,
                guestUserId,
                "GUEST_INSPECTION_REFUND",
                cleanReason,
                now
        );
        auditRecorder.record(AuditRecord.withReason(
                guestUserId,
                booking.getOrganizationId(),
                "booking.refunded_on_inspection",
                "BOOKING",
                booking.getId().toString(),
                cleanReason
        ));

        OrganizationSummary org = organizationAccessApi.findOrganizationById(booking.getOrganizationId()).orElse(null);
        events.publish(new BookingCancelled(
                events.newMeta(),
                booking.getId(),
                booking.getPropertyId(),
                booking.getPropertyName(),
                booking.getGuestUserId(),
                booking.getOwnerUserId(),
                booking.getGuestEmail(),
                booking.getGuestPhone(),
                org != null ? org.contactEmail() : null,
                org != null ? org.contactPhone() : null,
                "GUEST_INSPECTION_REFUND",
                cleanReason
        ));

        return toResponse(booking);
    }

    @Transactional
    BookingResponse cancelOwnerBooking(UUID actorUserId, UUID bookingId, String reason) {
        Booking booking = bookingRepository.findByIdForUpdate(bookingId)
                .orElseThrow(() -> AppException.notFound("Booking", bookingId));
        OrgMembership membership = orgScope.requirePropertyAccess(
                actorUserId, booking.getOrganizationId(), booking.getPropertyId(), "Booking");
        return performCancel(booking, actorUserId, membership.role().name(), reason);
    }

    private BookingResponse performCancel(Booking booking, UUID actorUserId, String actorRole, String reason) {
        if (booking.getStatus() == BookingStatus.CONFIRMED && !cancelConfirmedEnabled) {
            throw new AppException(
                    ErrorCode.BUSINESS_RULE_VIOLATION,
                    "Cancelling confirmed bookings is not enabled yet"
            );
        }
        BookingStateMachine.requireTransition(booking.getStatus(), BookingStatus.CANCELLED);

        Instant now = clock.instant();
        BookingStatus previous = booking.getStatus();
        String cleanReason = trimOrNull(reason);
        UUID blockToRelease = booking.getAvailabilityBlockId();

        booking.transitionToCancelled(actorRole, cleanReason, now);
        bookingRepository.saveAndFlush(booking);
        availabilityGate.releaseBookingBlock(blockToRelease);

        recordHistory(booking.getId(), previous, BookingStatus.CANCELLED, actorUserId, actorRole, cleanReason, now);
        auditRecorder.record(AuditRecord.withReason(
                actorUserId, booking.getOrganizationId(), "booking.cancelled", "BOOKING",
                booking.getId().toString(), cleanReason
        ));

        OrganizationSummary org = organizationAccessApi.findOrganizationById(booking.getOrganizationId()).orElse(null);
        events.publish(new BookingCancelled(
                events.newMeta(),
                booking.getId(),
                booking.getPropertyId(),
                booking.getPropertyName(),
                booking.getGuestUserId(),
                booking.getOwnerUserId(),
                booking.getGuestEmail(),
                booking.getGuestPhone(),
                org != null ? org.contactEmail() : null,
                org != null ? org.contactPhone() : null,
                actorRole,
                cleanReason
        ));

        return toResponse(booking);
    }

    /**
     * Idempotent expiry processor for {@code AWAITING_PAYMENT} bookings past their 30-minute hold window.
     * Safe to run repeatedly and catches up on missed runs after restart ({@code S2-07}, {@code P-10}).
     */
    @Transactional
    int expireOverdueHolds() {
        Instant now = clock.instant();
        List<Booking> overdue = bookingRepository.findExpiredAwaitingPayment(now);
        int expiredCount = 0;
        for (Booking candidate : overdue) {
            Optional<Booking> lockedOpt = bookingRepository.findByIdForUpdate(candidate.getId());
            if (lockedOpt.isEmpty()) continue;
            Booking booking = lockedOpt.get();
            if (booking.getStatus() != BookingStatus.AWAITING_PAYMENT
                    || booking.getPaymentExpiresAt() == null
                    || booking.getPaymentExpiresAt().isAfter(now)) {
                continue;
            }
            UUID blockToRelease = booking.getAvailabilityBlockId();
            booking.transitionToExpired(now);
            bookingRepository.saveAndFlush(booking);
            availabilityGate.releaseBookingBlock(blockToRelease);

            recordHistory(booking.getId(), BookingStatus.AWAITING_PAYMENT, BookingStatus.EXPIRED,
                    null, "SYSTEM", "Payment window expired", now);
            auditRecorder.record(AuditRecord.withReason(
                    booking.getGuestUserId(), booking.getOrganizationId(), "booking.expired",
                    "BOOKING", booking.getId().toString(), "Payment window expired"
            ));

            OrganizationSummary org = organizationAccessApi.findOrganizationById(booking.getOrganizationId()).orElse(null);
            events.publish(new BookingExpired(
                    events.newMeta(),
                    booking.getId(),
                    booking.getPropertyId(),
                    booking.getPropertyName(),
                    booking.getGuestUserId(),
                    booking.getOwnerUserId(),
                    booking.getGuestEmail(),
                    booking.getGuestPhone(),
                    org != null ? org.contactEmail() : null,
                    org != null ? org.contactPhone() : null
            ));
            expiredCount++;
        }
        return expiredCount;
    }

    // -------------------------------------------------------------------------
    // Public BookingApi seam (for S2-09..S2-11 Payments)
    // -------------------------------------------------------------------------

    @Override
    @Transactional(readOnly = true)
    public Optional<BookingView> findById(UUID bookingId) {
        return bookingRepository.findById(bookingId).map(BookingService::toView);
    }

    @Override
    @Transactional
    public BookingView confirmPaidBooking(UUID bookingId, UUID actorUserId) {
        Booking booking = bookingRepository.findByIdForUpdate(bookingId)
                .orElseThrow(() -> AppException.notFound("Booking", bookingId));
        if (booking.getStatus() == BookingStatus.CONFIRMED) {
            return toView(booking); // idempotent replay safety
        }
        BookingStateMachine.requireTransition(booking.getStatus(), BookingStatus.CONFIRMED);

        Instant now = clock.instant();
        UUID blockId = booking.getAvailabilityBlockId();
        if (blockId != null) {
            availabilityGate.promoteHoldToBooking(blockId);
        } else {
            AvailabilityBlockView block = availabilityGate.placeBookingBlock(
                    booking.getUnitId(),
                    GhanaTime.startOfDay(booking.getCheckInDate()),
                    GhanaTime.startOfDay(booking.getCheckOutDate()),
                    AvailabilityBlockReason.BOOKING,
                    actorUserId != null ? actorUserId : booking.getGuestUserId()
            );
            blockId = block.id();
        }

        booking.transitionToConfirmed(now);
        bookingRepository.saveAndFlush(booking);

        recordHistory(booking.getId(), BookingStatus.AWAITING_PAYMENT, BookingStatus.CONFIRMED,
                actorUserId, "PAYMENT", "Payment verified", now);
        auditRecorder.record(AuditRecord.withReason(
                actorUserId != null ? actorUserId : booking.getGuestUserId(),
                booking.getOrganizationId(),
                "booking.confirmed",
                "BOOKING",
                booking.getId().toString(),
                "Payment verified"
        ));

        OrganizationSummary org = organizationAccessApi.findOrganizationById(booking.getOrganizationId()).orElse(null);
        events.publish(new BookingConfirmed(
                events.newMeta(),
                booking.getId(),
                booking.getPropertyId(),
                booking.getPropertyName(),
                booking.getGuestUserId(),
                booking.getOwnerUserId(),
                booking.getGuestEmail(),
                booking.getGuestPhone(),
                org != null ? org.contactEmail() : null,
                org != null ? org.contactPhone() : null,
                booking.getTotalPesewas()
        ));

        return toView(booking);
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private void declineOverlappingPendingRequests(
            Booking accepted,
            UUID actorUserId,
            String actorRole,
            Instant now
    ) {
        List<Booking> overlapping = bookingRepository.findOverlappingByStatus(
                accepted.getUnitId(),
                BookingStatus.PENDING,
                accepted.getId(),
                accepted.getCheckInDate(),
                accepted.getCheckOutDate()
        );
        OrganizationSummary org = organizationAccessApi.findOrganizationById(accepted.getOrganizationId()).orElse(null);
        String reason = "Another booking was accepted for these dates.";
        for (Booking pending : overlapping) {
            pending.transitionToDeclined(reason, now);
            bookingRepository.save(pending);
            recordHistory(pending.getId(), BookingStatus.PENDING, BookingStatus.DECLINED,
                    actorUserId, actorRole, reason, now);
            events.publish(new BookingDeclined(
                    events.newMeta(),
                    pending.getId(),
                    pending.getPropertyId(),
                    pending.getPropertyName(),
                    pending.getGuestUserId(),
                    pending.getOwnerUserId(),
                    pending.getGuestEmail(),
                    pending.getGuestPhone(),
                    org != null ? org.contactEmail() : null,
                    org != null ? org.contactPhone() : null,
                    reason
            ));
        }
        if (!overlapping.isEmpty()) {
            bookingRepository.flush();
        }
    }

    private void validateDates(LocalDate checkIn, LocalDate checkOut) {
        if (checkIn == null || checkOut == null) {
            throw AppException.validation(
                    "Check-in and check-out dates are required",
                    List.of(new ApiError.Detail("checkInDate", "Both dates are required"))
            );
        }
        LocalDate todayGhana = GhanaTime.dateOf(clock.instant());
        if (checkIn.isBefore(todayGhana)) {
            throw AppException.validation(
                    "Check-in date cannot be in the past",
                    List.of(new ApiError.Detail("checkInDate", "Choose today or a future date"))
            );
        }
        if (!checkOut.isAfter(checkIn)) {
            throw AppException.validation(
                    "Check-out date must be after check-in date",
                    List.of(new ApiError.Detail("checkOutDate", "Must be after check-in date"))
            );
        }
        if (ChronoUnit.DAYS.between(checkIn, checkOut) > MAX_NIGHTS) {
            throw AppException.validation(
                    "A booking cannot exceed 365 nights",
                    List.of(new ApiError.Detail("checkOutDate", "Maximum stay is 365 nights"))
            );
        }
    }

    private void recordHistory(
            UUID bookingId,
            BookingStatus from,
            BookingStatus to,
            UUID actorUserId,
            String actorRole,
            String reason,
            Instant now
    ) {
        historyRepository.save(new BookingStatusHistory(
                idGenerator.newId(),
                bookingId,
                from != null ? from.name() : null,
                to.name(),
                actorUserId,
                actorRole,
                reason,
                now
        ));
    }

    private BookingResponse toResponse(Booking b) {
        List<BookingHistoryItem> history = historyRepository
                .findByBookingIdOrderByCreatedAtAsc(b.getId()).stream()
                .map(h -> new BookingHistoryItem(
                        h.getFromStatus(),
                        h.getToStatus(),
                        h.getActorRole(),
                        h.getReason(),
                        h.getCreatedAt()
                ))
                .toList();
        return new BookingResponse(
                b.getId(),
                b.getOrganizationId(),
                b.getPropertyId(),
                b.getPropertyName(),
                b.getPropertyTown(),
                b.getUnitId(),
                b.getUnitName(),
                b.getGuestUserId(),
                b.getGuestEmail(),
                b.getGuestPhone(),
                b.getCheckInDate(),
                b.getCheckOutDate(),
                b.getNights(),
                b.getGuestsCount(),
                b.getNightlyRatePesewas(),
                b.getSubtotalPesewas(),
                b.getConvenienceFeePesewas(),
                b.getTotalPesewas(),
                b.getCurrency(),
                b.getStatus().name(),
                b.getPaymentStatus(),
                b.getPaymentExpiresAt(),
                b.getGuestNote(),
                b.getDecisionReason(),
                b.getCancelledByRole(),
                b.getCheckedInAt(),
                b.getCheckinCodeExpiresAt(),
                b.isCheckinCodeLocked(),
                b.getCheckedOutAt(),
                b.getCompletedAt(),
                b.getCreatedAt(),
                history
        );
    }

    private static BookingView toView(Booking b) {
        return new BookingView(
                b.getId(),
                b.getOrganizationId(),
                b.getPropertyId(),
                b.getPropertyName(),
                b.getPropertyTown(),
                b.getUnitId(),
                b.getUnitName(),
                b.getGuestUserId(),
                b.getOwnerUserId(),
                b.getCheckInDate(),
                b.getCheckOutDate(),
                b.getNights(),
                b.getGuestsCount(),
                b.getNightlyRatePesewas(),
                b.getSubtotalPesewas(),
                b.getConvenienceFeePesewas(),
                b.getTotalPesewas(),
                b.getCurrency(),
                b.getStatus(),
                b.getPaymentStatus(),
                b.getPaymentExpiresAt(),
                b.getCheckedOutAt(),
                b.getCompletedAt(),
                b.getCreatedAt()
        );
    }

    private static String trimOrNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
