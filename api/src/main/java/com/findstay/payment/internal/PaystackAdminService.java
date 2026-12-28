package com.findstay.payment.internal;

import com.findstay.audit.api.AuditRecord;
import com.findstay.audit.api.AuditRecorder;
import com.findstay.payment.api.PaystackAdminApi;
import com.findstay.payment.api.PaystackAdminConfigView;
import com.findstay.payment.api.PaystackAnalyticsView;
import com.findstay.payment.api.PaystackAnalyticsView.ChannelBreakdown;
import com.findstay.payment.api.PaystackAnalyticsView.RecentTransactionView;
import com.findstay.payment.api.PaystackCredentialsProvider;
import com.findstay.shared.error.ApiError;
import com.findstay.shared.error.AppException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * Manages encrypted Paystack admin keys and aggregates Paystack payment/escrow analytics.
 * DB-stored admin keys take precedence over environment fallbacks so changes apply immediately
 * without restarting the server.
 */
@Service
class PaystackAdminService implements PaystackAdminApi, PaystackCredentialsProvider {

    private final PaystackConfigRepository configRepository;
    private final PaystackConfigCrypto crypto;
    private final JdbcTemplate jdbc;
    private final AuditRecorder auditRecorder;
    private final Clock clock;
    private final String envPublicKey;
    private final String envSecretKey;
    private final String envWebhookSecret;

    PaystackAdminService(
            PaystackConfigRepository configRepository,
            PaystackConfigCrypto crypto,
            JdbcTemplate jdbc,
            AuditRecorder auditRecorder,
            Clock clock,
            @Value("${findstay.paystack.public-key:}") String envPublicKey,
            @Value("${findstay.paystack.secret-key:}") String envSecretKey,
            @Value("${findstay.paystack.webhook-secret:}") String envWebhookSecret
    ) {
        this.configRepository = configRepository;
        this.crypto = crypto;
        this.jdbc = jdbc;
        this.auditRecorder = auditRecorder;
        this.clock = clock;
        this.envPublicKey = envPublicKey == null ? "" : envPublicKey.trim();
        this.envSecretKey = envSecretKey == null ? "" : envSecretKey.trim();
        this.envWebhookSecret = envWebhookSecret == null ? "" : envWebhookSecret.trim();
    }

    @Override
    @Transactional(readOnly = true)
    public String getSecretKey() {
        return configRepository.findById(PaystackConfigEntity.DEFAULT_ID)
                .map(PaystackConfigEntity::getSecretKeyEncrypted)
                .map(crypto::decrypt)
                .filter(k -> !k.isBlank())
                .orElse(envSecretKey);
    }

    @Override
    @Transactional(readOnly = true)
    public String getWebhookSecret() {
        String dbWebhook = configRepository.findById(PaystackConfigEntity.DEFAULT_ID)
                .map(PaystackConfigEntity::getWebhookSecretEncrypted)
                .map(crypto::decrypt)
                .filter(k -> !k.isBlank())
                .orElse("");
        if (!dbWebhook.isBlank()) {
            return dbWebhook;
        }
        if (!envWebhookSecret.isBlank()) {
            return envWebhookSecret;
        }
        return getSecretKey();
    }

    @Override
    @Transactional(readOnly = true)
    public String getPublicKey() {
        return configRepository.findById(PaystackConfigEntity.DEFAULT_ID)
                .map(PaystackConfigEntity::getPublicKey)
                .filter(k -> k != null && !k.isBlank())
                .orElse(envPublicKey);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isLiveConfigured() {
        return !getSecretKey().isBlank();
    }

    @Override
    @Transactional(readOnly = true)
    public PaystackAdminConfigView getConfig() {
        PaystackConfigEntity entity = configRepository.findById(PaystackConfigEntity.DEFAULT_ID).orElse(null);
        return toConfigView(entity);
    }

    @Override
    @Transactional
    public PaystackAdminConfigView updateConfig(
            UUID adminUserId,
            String mode,
            String publicKey,
            String secretKey,
            String webhookSecret
    ) {
        String normalizedMode = (mode == null || mode.isBlank())
                ? "TEST"
                : mode.trim().toUpperCase(Locale.ROOT);
        if (!"TEST".equals(normalizedMode) && !"LIVE".equals(normalizedMode)) {
            throw AppException.validation(
                    "Invalid Paystack mode",
                    List.of(new ApiError.Detail("mode", "Mode must be TEST or LIVE"))
            );
        }

        String cleanPublicKey = publicKey == null ? "" : publicKey.trim();
        if (!cleanPublicKey.isBlank() && !cleanPublicKey.startsWith("pk_test_") && !cleanPublicKey.startsWith("pk_live_")) {
            throw AppException.validation(
                    "Invalid Paystack public key",
                    List.of(new ApiError.Detail("publicKey", "Public key must start with pk_test_ or pk_live_"))
            );
        }

        String cleanSecretKey = secretKey == null ? "" : secretKey.trim();
        if (!cleanSecretKey.isBlank() && !cleanSecretKey.startsWith("sk_test_") && !cleanSecretKey.startsWith("sk_live_")) {
            throw AppException.validation(
                    "Invalid Paystack secret key",
                    List.of(new ApiError.Detail("secretKey", "Secret key must start with sk_test_ or sk_live_"))
            );
        }

        String cleanWebhookSecret = webhookSecret == null ? "" : webhookSecret.trim();

        Instant now = clock.instant();
        PaystackConfigEntity entity = configRepository.findById(PaystackConfigEntity.DEFAULT_ID)
                .orElseGet(() -> new PaystackConfigEntity(PaystackConfigEntity.DEFAULT_ID, normalizedMode, now));

        byte[] encSecret = cleanSecretKey.isBlank() ? null : crypto.encrypt(cleanSecretKey);
        String secretHint = cleanSecretKey.isBlank() ? null : PaystackConfigCrypto.maskKey(cleanSecretKey);

        byte[] encWebhook = cleanWebhookSecret.isBlank() ? null : crypto.encrypt(cleanWebhookSecret);
        String webhookHint = cleanWebhookSecret.isBlank() ? null : PaystackConfigCrypto.maskKey(cleanWebhookSecret);

        String resolvedPublicKey = cleanPublicKey.isBlank() ? entity.getPublicKey() : cleanPublicKey;

        entity.update(
                normalizedMode,
                resolvedPublicKey,
                encSecret,
                secretHint,
                encWebhook,
                webhookHint,
                adminUserId,
                now
        );
        configRepository.saveAndFlush(entity);

        auditRecorder.record(new AuditRecord(
                adminUserId,
                null,
                "paystack.config.updated",
                "paystack_config",
                PaystackConfigEntity.DEFAULT_ID,
                Map.of(
                        "mode", normalizedMode,
                        "publicKeyPrefix", resolvedPublicKey != null && resolvedPublicKey.length() >= 8
                                ? resolvedPublicKey.substring(0, 8)
                                : "",
                        "secretKeyUpdated", !cleanSecretKey.isBlank(),
                        "webhookSecretUpdated", !cleanWebhookSecret.isBlank()
                )
        ));

        return toConfigView(entity);
    }

    @Override
    @Transactional(readOnly = true)
    public PaystackAnalyticsView getAnalytics() {
        Map<String, Object> chargeRow = jdbc.queryForMap("""
                SELECT
                    COALESCE(SUM(CASE WHEN status = 'PAID' THEN total_pesewas ELSE 0 END), 0) AS total_gross,
                    COALESCE(SUM(CASE WHEN status = 'PAID' THEN subtotal_pesewas ELSE 0 END), 0) AS total_subtotal,
                    COALESCE(SUM(CASE WHEN status = 'PAID' THEN commission_pesewas ELSE 0 END), 0) AS total_commission,
                    COALESCE(SUM(CASE WHEN status = 'PAID' THEN convenience_fee_pesewas ELSE 0 END), 0) AS total_fee,
                    COUNT(*) FILTER (WHERE status = 'PAID') AS paid_count,
                    COUNT(*) FILTER (WHERE status = 'OPEN') AS open_count
                FROM payment.charge
                """);

        Map<String, Object> ledgerRow = jdbc.queryForMap("""
                SELECT
                    COALESCE(SUM(CASE WHEN entry_type = 'GUEST_PAYMENT_HELD' THEN amount_pesewas ELSE 0 END), 0) AS held_total,
                    COALESCE(SUM(CASE WHEN entry_type = 'ESCROW_RELEASE_PAYOUT' THEN amount_pesewas ELSE 0 END), 0) AS released_total,
                    COALESCE(SUM(CASE WHEN entry_type = 'REFUND_REVERSAL' THEN amount_pesewas ELSE 0 END), 0) AS refunded_total
                FROM payment.ledger_entry
                """);

        Map<String, Object> txCounts = jdbc.queryForMap("""
                SELECT
                    COUNT(*) FILTER (WHERE status = 'SUCCEEDED') AS succeeded_count,
                    COUNT(*) FILTER (WHERE status IN ('FAILED', 'ABANDONED')) AS failed_count
                FROM payment.payment_transaction
                """);

        List<ChannelBreakdown> byChannel = jdbc.query("""
                SELECT
                    channel,
                    COUNT(*) AS tx_count,
                    COALESCE(SUM(amount_pesewas), 0) AS total_pesewas
                FROM payment.payment_transaction
                WHERE status = 'SUCCEEDED'
                GROUP BY channel
                ORDER BY total_pesewas DESC
                """,
                (rs, rowNum) -> new ChannelBreakdown(
                        rs.getString("channel"),
                        rs.getLong("tx_count"),
                        rs.getLong("total_pesewas")
                )
        );

        List<RecentTransactionView> recent = jdbc.query("""
                SELECT id, provider_reference, channel, status, amount_pesewas, currency,
                       failure_reason, verified_at, created_at
                FROM payment.payment_transaction
                ORDER BY created_at DESC
                LIMIT 20
                """,
                (rs, rowNum) -> {
                    Timestamp verifiedTs = rs.getTimestamp("verified_at");
                    Timestamp createdTs = rs.getTimestamp("created_at");
                    return new RecentTransactionView(
                            UUID.fromString(rs.getString("id")),
                            rs.getString("provider_reference"),
                            rs.getString("channel"),
                            rs.getString("status"),
                            rs.getLong("amount_pesewas"),
                            rs.getString("currency"),
                            rs.getString("failure_reason"),
                            verifiedTs != null ? verifiedTs.toInstant() : null,
                            createdTs != null ? createdTs.toInstant() : Instant.now()
                    );
                }
        );

        long held = asLong(ledgerRow.get("held_total"));
        long released = asLong(ledgerRow.get("released_total"));
        long refunded = asLong(ledgerRow.get("refunded_total"));
        long balance = Math.max(0L, held - released - refunded);

        return new PaystackAnalyticsView(
                asLong(chargeRow.get("total_gross")),
                asLong(chargeRow.get("total_subtotal")),
                asLong(chargeRow.get("total_commission")),
                asLong(chargeRow.get("total_fee")),
                released,
                balance,
                asLong(chargeRow.get("paid_count")),
                asLong(chargeRow.get("open_count")),
                asLong(txCounts.get("succeeded_count")),
                asLong(txCounts.get("failed_count")),
                new ArrayList<>(byChannel),
                new ArrayList<>(recent)
        );
    }

    private PaystackAdminConfigView toConfigView(PaystackConfigEntity entity) {
        boolean hasDbSecret = entity != null
                && entity.getSecretKeyEncrypted() != null
                && entity.getSecretKeyEncrypted().length > 0;
        boolean hasEnvSecret = !envSecretKey.isBlank();
        boolean hasDbWebhook = entity != null
                && entity.getWebhookSecretEncrypted() != null
                && entity.getWebhookSecretEncrypted().length > 0;
        boolean hasEnvWebhook = !envWebhookSecret.isBlank();

        String source = hasDbSecret ? "DATABASE" : (hasEnvSecret ? "ENV" : "UNCONFIGURED");
        String mode = entity != null ? entity.getMode() : (hasEnvSecret && envSecretKey.startsWith("sk_live_") ? "LIVE" : "TEST");

        String resolvedPublicKey = (entity != null && entity.getPublicKey() != null && !entity.getPublicKey().isBlank())
                ? entity.getPublicKey()
                : (!envPublicKey.isBlank() ? envPublicKey : null);

        return new PaystackAdminConfigView(
                mode,
                hasDbSecret || hasEnvSecret,
                source,
                resolvedPublicKey,
                hasDbSecret || hasEnvSecret,
                hasDbSecret ? entity.getSecretKeyHint() : (hasEnvSecret ? PaystackConfigCrypto.maskKey(envSecretKey) : null),
                hasDbWebhook || hasEnvWebhook,
                hasDbWebhook ? entity.getWebhookSecretHint() : (hasEnvWebhook ? PaystackConfigCrypto.maskKey(envWebhookSecret) : null),
                entity != null ? entity.getUpdatedAt() : null
        );
    }

    private static long asLong(Object value) {
        return value instanceof Number n ? n.longValue() : 0L;
    }
}
