package com.findstay.notification.internal;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

/**
 * Minimal JSON-over-HTTPS client shared by the outbound provider adapters. Timeouts are short
 * because first-attempt delivery runs on the caller's request thread. Every failure is thrown so
 * that {@code NotificationService} records it and schedules a retry.
 */
final class ProviderHttp {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(5);
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(10);
    private static final int MAX_ERROR_BODY = 300;

    private final HttpClient client = HttpClient.newBuilder().connectTimeout(CONNECT_TIMEOUT).build();

    /** POSTs {@code body} as JSON and returns the parsed response of a 2xx reply. */
    JsonNode postJson(String provider, URI uri, String authHeader, String authValue, Map<String, ?> body) {
        try {
            HttpRequest request = HttpRequest.newBuilder(uri)
                    .timeout(REQUEST_TIMEOUT)
                    .header("Content-Type", "application/json")
                    .header(authHeader, authValue)
                    .POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body)))
                    .build();
            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() / 100 != 2) {
                throw new IllegalStateException(
                        provider + " returned HTTP " + response.statusCode() + ": " + abbreviate(response.body()));
            }
            return JSON.readTree(response.body());
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException(provider + " exchange was not valid JSON", ex);
        } catch (IOException ex) {
            throw new IllegalStateException(provider + " request failed: " + ex, ex);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(provider + " request was interrupted", ex);
        }
    }

    static String abbreviate(String text) {
        if (text == null) {
            return "";
        }
        return text.length() <= MAX_ERROR_BODY ? text : text.substring(0, MAX_ERROR_BODY) + "...";
    }
}
