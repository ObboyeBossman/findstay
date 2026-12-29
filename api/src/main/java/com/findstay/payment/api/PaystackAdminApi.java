package com.findstay.payment.api;

import java.util.UUID;

/**
 * Public admin seam for managing Paystack keys and viewing payment analytics.
 */
public interface PaystackAdminApi {

    PaystackAdminConfigView getConfig();

    PaystackAdminConfigView updateConfig(
            UUID adminUserId,
            String mode,
            String publicKey,
            String secretKey,
            String webhookSecret
    );

    PaystackAnalyticsView getAnalytics();

    EscrowOverviewView getEscrowOverview();
}
