package com.findstay.booking.internal;

import com.findstay.booking.internal.BookingDtos.BookingDecisionRequest;
import com.findstay.booking.internal.BookingDtos.BookingResponse;
import com.findstay.booking.internal.BookingDtos.CheckinCodeRequest;
import com.findstay.booking.internal.BookingDtos.CheckinCodeResponse;
import com.findstay.booking.internal.BookingDtos.CheckinQrRequest;
import com.findstay.booking.internal.BookingDtos.CreateBookingRequest;
import com.findstay.shared.security.OrgScope;
import com.findstay.shared.security.RequiresPermission;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Guest and owner/staff booking REST endpoints ({@code S2-05}–{@code S2-08}). */
@RestController
@RequestMapping("/api/v1")
class BookingController {

    private final BookingService bookingService;

    BookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @PostMapping("/bookings")
    @ResponseStatus(HttpStatus.CREATED)
    @RequiresPermission("booking.request")
    BookingResponse createBooking(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CreateBookingRequest request
    ) {
        UUID userId = OrgScope.requireUserId(jwt);
        String email = jwt.getClaimAsString("email");
        String phone = extractPhone(jwt);
        return bookingService.createBookingRequest(userId, email, phone, request);
    }

    @GetMapping("/me/bookings")
    @RequiresPermission("booking.read")
    List<BookingResponse> listMyBookings(@AuthenticationPrincipal Jwt jwt) {
        UUID userId = OrgScope.requireUserId(jwt);
        return bookingService.listGuestBookings(userId);
    }

    @GetMapping("/bookings/{bookingId}")
    @RequiresPermission("booking.read")
    BookingResponse getGuestBooking(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID bookingId
    ) {
        UUID userId = OrgScope.requireUserId(jwt);
        return bookingService.getGuestBooking(userId, bookingId);
    }

    @PostMapping("/bookings/{bookingId}/cancel")
    @RequiresPermission("booking.cancel")
    BookingResponse cancelGuestBooking(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID bookingId,
            @Valid @RequestBody(required = false) BookingDecisionRequest request
    ) {
        UUID userId = OrgScope.requireUserId(jwt);
        return bookingService.cancelGuestBooking(userId, bookingId, request != null ? request.reason() : null);
    }

    @PostMapping("/bookings/{bookingId}/checkin-qr")
    @RequiresPermission("booking.read")
    BookingResponse checkInWithManagerQr(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID bookingId,
            @Valid @RequestBody CheckinQrRequest request
    ) {
        UUID userId = OrgScope.requireUserId(jwt);
        return bookingService.checkInWithManagerQr(userId, bookingId, request.qrToken());
    }

    @PostMapping("/bookings/{bookingId}/checkin-code")
    @RequiresPermission("booking.read")
    BookingResponse checkInWithCode(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID bookingId,
            @Valid @RequestBody CheckinCodeRequest request
    ) {
        UUID userId = OrgScope.requireUserId(jwt);
        return bookingService.checkInWithCode(userId, bookingId, request.code());
    }

    @PostMapping("/bookings/{bookingId}/refund")
    @RequiresPermission("booking.cancel")
    BookingResponse refundOnInspection(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID bookingId,
            @Valid @RequestBody BookingDecisionRequest request
    ) {
        UUID userId = OrgScope.requireUserId(jwt);
        return bookingService.refundConfirmedBookingOnInspection(
                userId, bookingId, request != null ? request.reason() : null);
    }

    @GetMapping("/owner/bookings")
    @RequiresPermission("booking.read")
    List<BookingResponse> listOwnerBookings(@AuthenticationPrincipal Jwt jwt) {
        UUID userId = OrgScope.requireUserId(jwt);
        return bookingService.listOwnerBookings(userId);
    }

    @PostMapping("/owner/bookings/{bookingId}/checkin-code")
    @RequiresPermission("booking.decide")
    CheckinCodeResponse generateCheckinCode(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID bookingId
    ) {
        UUID userId = OrgScope.requireUserId(jwt);
        return bookingService.generateCheckinCode(userId, bookingId);
    }

    @PostMapping("/owner/bookings/{bookingId}/accept")
    @RequiresPermission("booking.decide")
    BookingResponse acceptBooking(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID bookingId,
            @Valid @RequestBody(required = false) BookingDecisionRequest request
    ) {
        UUID userId = OrgScope.requireUserId(jwt);
        return bookingService.acceptBooking(userId, bookingId, request != null ? request.reason() : null);
    }

    @PostMapping("/owner/bookings/{bookingId}/decline")
    @RequiresPermission("booking.decide")
    BookingResponse declineBooking(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID bookingId,
            @Valid @RequestBody BookingDecisionRequest request
    ) {
        UUID userId = OrgScope.requireUserId(jwt);
        return bookingService.declineBooking(userId, bookingId, request.reason());
    }

    @PostMapping("/owner/bookings/{bookingId}/cancel")
    @RequiresPermission("booking.cancel")
    BookingResponse cancelOwnerBooking(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID bookingId,
            @Valid @RequestBody(required = false) BookingDecisionRequest request
    ) {
        UUID userId = OrgScope.requireUserId(jwt);
        return bookingService.cancelOwnerBooking(userId, bookingId, request != null ? request.reason() : null);
    }

    private static String extractPhone(Jwt jwt) {
        String phone = jwt.getClaimAsString("phone");
        if (phone != null && !phone.isBlank()) {
            return phone.trim();
        }
        Map<String, Object> metadata = jwt.getClaimAsMap("user_metadata");
        if (metadata != null && metadata.get("phone") instanceof String metaPhone && !metaPhone.isBlank()) {
            return metaPhone.trim();
        }
        return null;
    }
}
