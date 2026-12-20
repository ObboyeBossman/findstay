package com.findstay.shared.observability;

import io.sentry.Breadcrumb;
import io.sentry.Hint;
import io.sentry.SentryEvent;
import io.sentry.SentryOptions;
import io.sentry.protocol.Message;
import io.sentry.protocol.Request;
import io.sentry.protocol.User;
import io.sentry.spring.jakarta.SentryUserProvider;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Configures Sentry privacy scrubbing, environment gating, and safe user/request-ID attribution.
 * Only events from {@code staging} and {@code prod} are sent; PII, credentials, tokens,
 * auth headers, and cookies are scrubbed in {@code beforeSend}.
 */
@Configuration
public class SentryObservabilityConfig {

    private static final String FILTERED = "[Filtered]";
    private static final Set<String> ENABLED_ENVIRONMENTS = Set.of("staging", "prod");
    private static final Set<String> SENSITIVE_HEADERS = Set.of(
            "authorization",
            "cookie",
            "set-cookie",
            "x-api-key",
            "x-supabase-auth",
            "proxy-authorization");

    private static final Pattern SENSITIVE_KEY_PATTERN = Pattern.compile(
            "password|passcode|passwd|secret|token|authorization|cookie|set-cookie|api[_-]?key|"
                    + "email|phone|mobile|ghana[_-]?card|card[_-]?number|nin|ssn|dob|address",
            Pattern.CASE_INSENSITIVE);

    private static final Pattern BEARER_OR_JWT_PATTERN = Pattern.compile(
            "Bearer\\s+[A-Za-z0-9\\-_]+\\.?[A-Za-z0-9\\-_]*\\.?[A-Za-z0-9\\-_]*|"
                    + "eyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}",
            Pattern.CASE_INSENSITIVE);

    /**
     * Attaches only the authenticated user ID (never email, username, or IP address).
     */
    @Bean
    SentryUserProvider sentryUserProvider() {
        return () -> {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth == null || !auth.isAuthenticated()) {
                return null;
            }
            String userId = null;
            if (auth.getPrincipal() instanceof Jwt jwt) {
                userId = jwt.getSubject();
            } else if (!"anonymousUser".equals(auth.getPrincipal())) {
                userId = auth.getName();
            }
            if (userId == null || userId.isBlank()) {
                return null;
            }
            User user = new User();
            user.setId(userId);
            return user;
        };
    }

    @Bean
    SentryOptions.BeforeSendCallback sentryBeforeSendCallback(
            @Value("${sentry.environment:dev}") String environment) {
        return (event, hint) -> processEvent(event, hint, environment);
    }

    static SentryEvent processEvent(SentryEvent event, Hint hint, String environment) {
        if (!isEnabledEnvironment(environment)) {
            return null;
        }
        if (isClientAbortOrNoise(event)) {
            return null;
        }

        String requestId = MDC.get(RequestIdFilter.MDC_REQUEST_ID_KEY);
        if (requestId != null && !requestId.isBlank()) {
            event.setTag("request_id", requestId);
        }

        User user = event.getUser();
        if (user != null) {
            String id = user.getId();
            if (id == null || id.isBlank()) {
                event.setUser(null);
            } else {
                User safeUser = new User();
                safeUser.setId(id);
                event.setUser(safeUser);
            }
        }

        Request req = event.getRequest();
        if (req != null) {
            scrubRequest(req);
        }

        Message message = event.getMessage();
        if (message != null && message.getFormatted() != null) {
            message.setFormatted(scrubString(message.getFormatted()));
        }

        Map<String, Object> extras = event.getExtras();
        if (extras != null && !extras.isEmpty()) {
            @SuppressWarnings("unchecked")
            Map<String, Object> scrubbed = (Map<String, Object>) scrubObject(extras, 0);
            event.setExtras(scrubbed);
        }

        List<Breadcrumb> breadcrumbs = event.getBreadcrumbs();
        if (breadcrumbs != null && !breadcrumbs.isEmpty()) {
            for (Breadcrumb crumb : breadcrumbs) {
                if (crumb.getMessage() != null) {
                    crumb.setMessage(scrubString(crumb.getMessage()));
                }
                Map<String, Object> data = crumb.getData();
                if (data != null && !data.isEmpty()) {
                    for (Map.Entry<String, Object> entry : new ArrayList<>(data.entrySet())) {
                        if (SENSITIVE_KEY_PATTERN.matcher(entry.getKey()).find()) {
                            crumb.setData(entry.getKey(), FILTERED);
                        } else if (entry.getValue() instanceof String s) {
                            crumb.setData(entry.getKey(), scrubString(s));
                        }
                    }
                }
            }
        }

        return event;
    }

    static boolean isEnabledEnvironment(String environment) {
        if (environment == null) {
            return false;
        }
        return ENABLED_ENVIRONMENTS.contains(environment.trim().toLowerCase(Locale.ROOT));
    }

    private static boolean isClientAbortOrNoise(SentryEvent event) {
        Throwable t = event.getThrowable();
        while (t != null) {
            String name = t.getClass().getSimpleName();
            if ("ClientAbortException".equals(name)
                    || "AsyncRequestNotUsableException".equals(name)) {
                return true;
            }
            String msg = t.getMessage();
            if (msg != null && (msg.contains("Broken pipe") || msg.contains("Connection reset by peer"))) {
                return true;
            }
            t = t.getCause();
        }
        return false;
    }

    private static void scrubRequest(Request req) {
        req.setCookies(null);
        Map<String, String> headers = req.getHeaders();
        if (headers != null && !headers.isEmpty()) {
            Map<String, String> safeHeaders = new LinkedHashMap<>();
            for (Map.Entry<String, String> entry : headers.entrySet()) {
                String key = entry.getKey();
                if (key != null && SENSITIVE_HEADERS.contains(key.toLowerCase(Locale.ROOT))) {
                    safeHeaders.put(key, FILTERED);
                } else {
                    safeHeaders.put(key, scrubString(entry.getValue()));
                }
            }
            req.setHeaders(safeHeaders);
        }
        if (req.getQueryString() != null) {
            req.setQueryString(scrubString(req.getQueryString()));
        }
        if (req.getData() != null) {
            req.setData(scrubObject(req.getData(), 0));
        }
    }

    static String scrubString(String value) {
        if (value == null) {
            return null;
        }
        return BEARER_OR_JWT_PATTERN.matcher(value).replaceAll(FILTERED);
    }

    static Object scrubObject(Object value, int depth) {
        if (value == null) {
            return null;
        }
        if (depth > 6) {
            return FILTERED;
        }
        if (value instanceof String str) {
            return scrubString(str);
        }
        if (value instanceof Map<?, ?> map) {
            Map<String, Object> out = new LinkedHashMap<>();
            for (Map.Entry<?, ?> entry : map.entrySet()) {
                String key = String.valueOf(entry.getKey());
                if (SENSITIVE_KEY_PATTERN.matcher(key).find()) {
                    out.put(key, FILTERED);
                } else {
                    out.put(key, scrubObject(entry.getValue(), depth + 1));
                }
            }
            return out;
        }
        if (value instanceof List<?> list) {
            List<Object> out = new ArrayList<>(list.size());
            for (Object item : list) {
                out.add(scrubObject(item, depth + 1));
            }
            return out;
        }
        return value;
    }
}
