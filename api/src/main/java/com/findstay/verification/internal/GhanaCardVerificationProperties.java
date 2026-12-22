package com.findstay.verification.internal;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configuration properties for external Ghana Card (NIA) verification providers.
 *
 * <p>Defaults to {@code provider=noop} in local/dev environments so startups and manual
 * admin review work without external KYC credentials.
 */
@ConfigurationProperties(prefix = "findstay.verification.ghana-card")
class GhanaCardVerificationProperties {

    private String provider = "noop";
    private String apiUrl = "";
    private String apiKey = "";
    private String appId = "";

    String getProvider() {
        return provider;
    }

    void setProvider(String provider) {
        this.provider = provider == null ? "noop" : provider.trim();
    }

    String getApiUrl() {
        return apiUrl;
    }

    void setApiUrl(String apiUrl) {
        this.apiUrl = apiUrl == null ? "" : apiUrl.trim();
    }

    String getApiKey() {
        return apiKey;
    }

    void setApiKey(String apiKey) {
        this.apiKey = apiKey == null ? "" : apiKey.trim();
    }

    String getAppId() {
        return appId;
    }

    void setAppId(String appId) {
        this.appId = appId == null ? "" : appId.trim();
    }

    @Override
    public String toString() {
        return "GhanaCardVerificationProperties[provider=" + provider
                + ", apiUrl=" + (apiUrl.isBlank() ? "<default>" : apiUrl)
                + ", apiKeyConfigured=" + !apiKey.isBlank()
                + ", appIdConfigured=" + !appId.isBlank() + "]";
    }
}
