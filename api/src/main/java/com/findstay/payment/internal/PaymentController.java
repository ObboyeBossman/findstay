package com.findstay.payment.internal;

import com.findstay.payment.internal.PaymentDtos.BookingPaymentResponse;
import com.findstay.payment.internal.PaymentDtos.CheckoutRequest;
import com.findstay.payment.internal.PaymentDtos.CheckoutResponse;
import com.findstay.shared.security.OrgScope;
import com.findstay.shared.security.RequiresPermission;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

/** Escrow checkout, verification, status, and signed Paystack webhook endpoints ({@code S2-09}–{@code S2-11}). */
@RestController
@RequestMapping("/api/v1")
class PaymentController {

    private final PaymentService paymentService;

    PaymentController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    @PostMapping("/payments/checkout")
    @ResponseStatus(HttpStatus.CREATED)
    @RequiresPermission("payment.checkout")
    CheckoutResponse initializeCheckout(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CheckoutRequest request
    ) {
        UUID userId = OrgScope.requireUserId(jwt);
        String email = jwt.getClaimAsString("email");
        return paymentService.initializeCheckout(userId, email, request.bookingId(), request.callbackUrl());
    }

    @PostMapping("/payments/verify/{reference}")
    @RequiresPermission("payment.checkout")
    BookingPaymentResponse verifyPayment(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String reference
    ) {
        UUID userId = OrgScope.requireUserId(jwt);
        return paymentService.verifyTransaction(userId, reference);
    }

    @GetMapping("/bookings/{bookingId}/payment")
    @RequiresPermission("payment.read")
    BookingPaymentResponse getBookingPayment(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID bookingId
    ) {
        UUID userId = OrgScope.requireUserId(jwt);
        return paymentService.getBookingPayment(userId, bookingId);
    }

    @PostMapping("/webhooks/paystack/charges")
    ResponseEntity<Map<String, Object>> handleChargeWebhook(
            @RequestBody String rawBody,
            @RequestHeader(value = "X-Paystack-Signature", required = false) String signature
    ) {
        boolean processed = paymentService.handleChargeWebhook(rawBody, signature);
        return ResponseEntity.ok(Map.of("received", true, "processed", processed));
    }
}
