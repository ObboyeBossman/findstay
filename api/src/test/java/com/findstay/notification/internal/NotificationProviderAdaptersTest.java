package com.findstay.notification.internal;

import com.findstay.testing.Req;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Provider adapters against a local stub server: no real messages are sent. */
@Req("NFR-60")
class NotificationProviderAdaptersTest {

    private final NotificationAdapters.NotificationAdapterConfig config =
            new NotificationAdapters.NotificationAdapterConfig();

    private HttpServer server;
    private URI endpoint;
    private volatile int status = 200;
    private volatile String reply = "{}";
    private volatile String requestBody;
    private volatile String authorization;
    private volatile String apiKey;

    @BeforeEach
    void startServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            requestBody = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            authorization = exchange.getRequestHeaders().getFirst("Authorization");
            apiKey = exchange.getRequestHeaders().getFirst("api-key");
            byte[] bytes = reply.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
        endpoint = URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/");
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
    }

    @Test
    @Req("FR-69")
    void resendPostsTheEmailAndReturnsTheProviderId() {
        reply = "{\"id\":\"email-123\"}";
        var adapter = new ResendEmailProviderAdapter(endpoint, "re_test", "FindStay <a@example.com>");

        assertThat(adapter.sendEmail("ama@example.com", "Hi", "Body")).isEqualTo("email-123");
        assertThat(authorization).isEqualTo("Bearer re_test");
        assertThat(requestBody).contains("ama@example.com", "\"subject\":\"Hi\"", "\"text\":\"Body\"");
    }

    @Test
    void httpErrorsAreThrownSoTheyGetRetried() {
        status = 500;
        var adapter = new ResendEmailProviderAdapter(endpoint, "re_test", "a@example.com");

        assertThatThrownBy(() -> adapter.sendEmail("ama@example.com", "Hi", "Body"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("HTTP 500")
                .hasMessageNotContaining("re_test");
    }

    @Test
    @Req("FR-70")
    void arkeselSendsLocalAndInternationalNumbersInItsFormat() {
        reply = "{\"status\":\"success\",\"data\":[{\"recipient\":\"233241234567\",\"id\":\"sms-1\"}]}";
        var adapter = new ArkeselSmsProviderAdapter(endpoint, "key", "FindStay");

        assertThat(adapter.sendSms("024 123 4567", "Hello")).isEqualTo("sms-1");
        assertThat(apiKey).isEqualTo("key");
        assertThat(requestBody).contains("\"233241234567\"", "\"sender\":\"FindStay\"");
        assertThat(ArkeselSmsProviderAdapter.toRecipient("+233241234567")).isEqualTo("233241234567");
    }

    @Test
    void arkeselRejectionAndForeignNumbersFail() {
        reply = "{\"status\":\"error\",\"message\":\"Insufficient balance\"}";
        var adapter = new ArkeselSmsProviderAdapter(endpoint, "key", "FindStay");

        assertThatThrownBy(() -> adapter.sendSms("+233241234567", "Hello"))
                .hasMessageContaining("Insufficient balance");
        assertThatThrownBy(() -> adapter.sendSms("+14155551234", "Hello"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void disabledSmsFallsBackToNoopWithoutCredentials() {
        assertThat(config.smsProviderAdapter(false, "arkesel", "", "").providerName()).isEqualTo("noop");
        assertThat(config.smsProviderAdapter(true, "arkesel", "FindStay", "key").providerName())
                .isEqualTo("arkesel");
        assertThat(config.emailProviderAdapter("log", "", "").providerName()).isEqualTo("log");
    }

    @Test
    void incompleteOrUnknownConfigurationStopsStartup() {
        assertThatThrownBy(() -> config.emailProviderAdapter("resend", "a@example.com", ""))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> config.smsProviderAdapter(true, "arkesel", "FindStay", ""))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> config.emailProviderAdapter("smtp", "", ""))
                .isInstanceOf(IllegalStateException.class);
    }
}
