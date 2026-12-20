package com.findstay.payout.internal;

import com.findstay.shared.security.OrgMembership;
import com.findstay.shared.security.OrgScope;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * Owner payout history endpoint and Paystack transfer webhook endpoint ({@code S3-02}).
 */
@RestController
class PayoutController {

    private final PayoutService payoutService;
    private final OrgScope orgScope;

    PayoutController(PayoutService payoutService, OrgScope orgScope) {
        this.payoutService = payoutService;
        this.orgScope = orgScope;
    }

    @GetMapping("/api/v1/owner/payouts")
    List<PayoutService.OwnerPayoutResponse> listOwnerPayouts(@AuthenticationPrincipal Jwt jwt) {
        OrgMembership membership = orgScope.requireActive(jwt);
        return payoutService.listOwnerPayouts(membership.organizationId());
    }

    @PostMapping("/api/v1/webhooks/paystack/transfers")
    ResponseEntity<Map<String, Object>> handlePaystackTransferWebhook(
            @RequestBody String rawBody,
            @RequestHeader(value = "X-Paystack-Signature", required = false) String signature) {
        boolean processed = payoutService.handlePaystackTransferWebhook(rawBody, signature);
        return ResponseEntity.ok(Map.of("received", true, "processed", processed));
    }
}
