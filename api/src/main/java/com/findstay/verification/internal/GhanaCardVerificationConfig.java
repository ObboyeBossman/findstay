package com.findstay.verification.internal;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.Locale;

/**
 * Selects the configured {@link GhanaCardVerificationClient} adapter based on
 * {@code findstay.verification.ghana-card.provider} ({@code noop}, {@code manual},
 * {@code dojah}, or {@code identitypass}).
 */
@Configuration
@EnableConfigurationProperties(GhanaCardVerificationProperties.class)
class GhanaCardVerificationConfig {

    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(5);
    private static final Duration READ_TIMEOUT = Duration.ofSeconds(8);

    @Bean
    GhanaCardVerificationClient ghanaCardVerificationClient(GhanaCardVerificationProperties properties) {
        String provider = properties.getProvider() == null
                ? NoopGhanaCardVerificationClient.PROVIDER_NAME
                : properties.getProvider().trim().toLowerCase(Locale.ROOT);

        return switch (provider) {
            case "", NoopGhanaCardVerificationClient.PROVIDER_NAME, "manual" ->
                    new NoopGhanaCardVerificationClient();
            case DojahGhanaCardVerificationClient.PROVIDER_NAME ->
                    new DojahGhanaCardVerificationClient(timeoutRestClientBuilder(), properties);
            case IdentityPassGhanaCardVerificationClient.PROVIDER_NAME ->
                    new IdentityPassGhanaCardVerificationClient(timeoutRestClientBuilder(), properties);
            default -> throw new IllegalStateException(
                    "Unsupported GHANA_CARD_VERIFY_PROVIDER: '" + properties.getProvider()
                            + "'. Expected one of: noop, manual, dojah, identitypass.");
        };
    }

    private static RestClient.Builder timeoutRestClientBuilder() {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(CONNECT_TIMEOUT);
        requestFactory.setReadTimeout(READ_TIMEOUT);
        return RestClient.builder().requestFactory(requestFactory);
    }
}
