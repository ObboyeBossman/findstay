package com.findstay.notification.internal;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.Locale;
import java.util.UUID;

/**
 * Swappable email and SMS delivery adapters ({@code S1-10-T3}, {@code NFR-60}, {@code P-08}).
 * Providers can be swapped via {@code findstay.notifications.email.provider} and
 * {@code findstay.notifications.sms.provider} without touching calling modules.
 */
final class NotificationAdapters {

    private NotificationAdapters() {
    }

    interface EmailProviderAdapter {
        String providerName();

        /** Sends an email and returns the provider message ID, throwing on delivery failure. */
        String sendEmail(String toEmail, String subject, String body);
    }

    interface SmsProviderAdapter {
        String providerName();

        /** Sends an SMS and returns the provider message ID, throwing on delivery failure. */
        String sendSms(String toPhone, String body);
    }

    static class LogEmailProviderAdapter implements EmailProviderAdapter {
        private static final Logger log = LoggerFactory.getLogger(LogEmailProviderAdapter.class);

        @Override
        public String providerName() {
            return "log";
        }

        @Override
        public String sendEmail(String toEmail, String subject, String body) {
            String messageId = "log-email-" + UUID.randomUUID();
            log.info("Email dispatched via log adapter [id={}, to={}, subject={}]", messageId, toEmail, subject);
            return messageId;
        }
    }

    static class NoopSmsProviderAdapter implements SmsProviderAdapter {
        private static final Logger log = LoggerFactory.getLogger(NoopSmsProviderAdapter.class);

        @Override
        public String providerName() {
            return "noop";
        }

        @Override
        public String sendSms(String toPhone, String body) {
            String messageId = "noop-sms-" + UUID.randomUUID();
            log.info("SMS dispatched via noop fallback adapter [id={}, to={}]", messageId, toPhone);
            return messageId;
        }
    }

    @Configuration
    static class NotificationAdapterConfig {

        private static final Logger log = LoggerFactory.getLogger(NotificationAdapterConfig.class);

        @Bean
        EmailProviderAdapter emailProviderAdapter(
                @Value("${findstay.notifications.email.provider:log}") String provider,
                @Value("${findstay.notifications.email.from:}") String from,
                @Value("${findstay.notifications.email.resend-api-key:}") String apiKey) {
            return switch (normalise(provider)) {
                case "resend" -> new ResendEmailProviderAdapter(
                        ResendEmailProviderAdapter.DEFAULT_ENDPOINT, apiKey, from);
                case "log", "" -> new LogEmailProviderAdapter();
                default -> throw new IllegalStateException("Unknown email provider: " + provider);
            };
        }

        /** A disabled SMS channel needs no credentials, whatever provider is named. */
        @Bean
        SmsProviderAdapter smsProviderAdapter(
                @Value("${findstay.notifications.sms.enabled:false}") boolean enabled,
                @Value("${findstay.notifications.sms.provider:noop}") String provider,
                @Value("${findstay.notifications.sms.sender-id:}") String senderId,
                @Value("${findstay.notifications.sms.arkesel-api-key:}") String apiKey) {
            if (!enabled) {
                return new NoopSmsProviderAdapter();
            }
            return switch (normalise(provider)) {
                // "ghana" is the earlier name of this setting.
                case "arkesel", "ghana" -> new ArkeselSmsProviderAdapter(
                        ArkeselSmsProviderAdapter.DEFAULT_ENDPOINT, apiKey, senderId);
                case "noop", "" -> {
                    log.warn("SMS is enabled but the provider is 'noop': no messages will reach phones");
                    yield new NoopSmsProviderAdapter();
                }
                default -> throw new IllegalStateException("Unknown SMS provider: " + provider);
            };
        }

        private static String normalise(String value) {
            return value.trim().toLowerCase(Locale.ROOT);
        }
    }
}
