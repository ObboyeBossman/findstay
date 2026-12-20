package com.findstay.shared.observability;

import com.findstay.testing.Req;
import io.sentry.Hint;
import io.sentry.SentryEvent;
import io.sentry.protocol.Request;
import io.sentry.protocol.User;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

@Req("S1-01")
class SentryObservabilityConfigTest {

    @Test
    void dropsEventsWhenEnvironmentIsDev() {
        SentryEvent event = new SentryEvent(new RuntimeException("boom"));
        assertThat(SentryObservabilityConfig.processEvent(event, new Hint(), "dev")).isNull();
        assertThat(SentryObservabilityConfig.processEvent(event, new Hint(), "")).isNull();
    }

    @Test
    void allowsEventsInStagingAndProdAndScrubsPiiAndSecrets() {
        MDC.put(RequestIdFilter.MDC_REQUEST_ID_KEY, "req-123");
        try {
            SentryEvent event = new SentryEvent(new RuntimeException("boom"));

            User user = new User();
            user.setId("user-uuid-1");
            user.setEmail("secret@example.com");
            user.setUsername("secretuser");
            user.setIpAddress("127.0.0.1");
            event.setUser(user);

            Request req = new Request();
            req.setCookies("session=abc123");
            req.setHeaders(new LinkedHashMap<>(Map.of(
                    "Authorization", "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIn0.sig",
                    "Cookie", "sid=xyz",
                    "X-Request-Id", "req-123")));
            req.setData(new LinkedHashMap<>(Map.of(
                    "password", "hunter2",
                    "email", "guest@example.com",
                    "ghanaCardNumber", "GHA-123456789-0",
                    "town", "Accra")));
            event.setRequest(req);

            SentryEvent out = SentryObservabilityConfig.processEvent(event, new Hint(), "prod");
            assertThat(out).isNotNull();
            assertThat(out.getTag("request_id")).isEqualTo("req-123");

            assertThat(out.getUser()).isNotNull();
            assertThat(out.getUser().getId()).isEqualTo("user-uuid-1");
            assertThat(out.getUser().getEmail()).isNull();
            assertThat(out.getUser().getUsername()).isNull();
            assertThat(out.getUser().getIpAddress()).isNull();

            assertThat(out.getRequest().getCookies()).isNull();
            assertThat(out.getRequest().getHeaders().get("Authorization")).isEqualTo("[Filtered]");
            assertThat(out.getRequest().getHeaders().get("Cookie")).isEqualTo("[Filtered]");
            assertThat(out.getRequest().getHeaders().get("X-Request-Id")).isEqualTo("req-123");

            @SuppressWarnings("unchecked")
            Map<String, Object> data = (Map<String, Object>) out.getRequest().getData();
            assertThat(data.get("password")).isEqualTo("[Filtered]");
            assertThat(data.get("email")).isEqualTo("[Filtered]");
            assertThat(data.get("ghanaCardNumber")).isEqualTo("[Filtered]");
            assertThat(data.get("town")).isEqualTo("Accra");
        } finally {
            MDC.remove(RequestIdFilter.MDC_REQUEST_ID_KEY);
        }
    }

    @Test
    void dropsClientAbortAndAsyncNotUsableExceptions() {
        SentryEvent event = new SentryEvent(new AsyncRequestNotUsableException("closed"));
        assertThat(SentryObservabilityConfig.processEvent(event, new Hint(), "staging")).isNull();
    }
}
