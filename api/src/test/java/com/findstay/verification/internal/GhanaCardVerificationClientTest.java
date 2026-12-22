package com.findstay.verification.internal;

import com.findstay.testing.Req;
import com.findstay.verification.api.NiaCheckOutcome;
import com.findstay.verification.internal.GhanaCardVerificationClient.GhanaCardVerificationResult;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

@Req("NFR-28")
class GhanaCardVerificationClientTest {

    private static final String SAMPLE_PIN = "GHA-123456789-5";
    private static final String SECRET_KEY = "super-secret-api-key";
    private static final String APP_ID = "app-id-123";

    @Test
    void configSelectsConfiguredProviderAndRejectsUnknown() {
        GhanaCardVerificationConfig config = new GhanaCardVerificationConfig();

        GhanaCardVerificationProperties noopProps = new GhanaCardVerificationProperties();
        noopProps.setProvider("noop");
        assertThat(config.ghanaCardVerificationClient(noopProps))
                .isInstanceOf(NoopGhanaCardVerificationClient.class);

        GhanaCardVerificationProperties manualProps = new GhanaCardVerificationProperties();
        manualProps.setProvider("manual");
        assertThat(config.ghanaCardVerificationClient(manualProps))
                .isInstanceOf(NoopGhanaCardVerificationClient.class);

        GhanaCardVerificationProperties dojahProps = new GhanaCardVerificationProperties();
        dojahProps.setProvider("dojah");
        assertThat(config.ghanaCardVerificationClient(dojahProps))
                .isInstanceOf(DojahGhanaCardVerificationClient.class);

        GhanaCardVerificationProperties identityPassProps = new GhanaCardVerificationProperties();
        identityPassProps.setProvider("identitypass");
        assertThat(config.ghanaCardVerificationClient(identityPassProps))
                .isInstanceOf(IdentityPassGhanaCardVerificationClient.class);

        GhanaCardVerificationProperties invalidProps = new GhanaCardVerificationProperties();
        invalidProps.setProvider("unknown-provider");
        assertThatThrownBy(() -> config.ghanaCardVerificationClient(invalidProps))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Unsupported GHANA_CARD_VERIFY_PROVIDER");
    }

    @Test
    void propertiesToStringNeverExposesSecrets() {
        GhanaCardVerificationProperties props = new GhanaCardVerificationProperties();
        props.setProvider("dojah");
        props.setApiUrl("https://sandbox.dojah.io");
        props.setApiKey(SECRET_KEY);
        props.setAppId(APP_ID);

        assertThat(props.toString())
                .doesNotContain(SECRET_KEY)
                .doesNotContain(APP_ID)
                .contains("apiKeyConfigured=true")
                .contains("appIdConfigured=true");
    }

    @Test
    void noopClientReturnsProviderDisabledWithoutExposingPin() {
        NoopGhanaCardVerificationClient client = new NoopGhanaCardVerificationClient();
        GhanaCardVerificationResult result = client.verify(SAMPLE_PIN);

        assertThat(result.outcome()).isEqualTo(NiaCheckOutcome.PROVIDER_DISABLED);
        assertThat(result.provider()).isEqualTo("noop");
        assertThat(result.toString()).doesNotContain(SAMPLE_PIN);
        assertThat(result.summary()).doesNotContain(SAMPLE_PIN);
    }

    @Test
    void dojahClientMapsVerifiedMismatchAndUnavailableResponsesSafely() {
        GhanaCardVerificationProperties props = new GhanaCardVerificationProperties();
        props.setProvider("dojah");
        props.setApiUrl("https://sandbox.dojah.io");
        props.setApiKey(SECRET_KEY);
        props.setAppId(APP_ID);

        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        DojahGhanaCardVerificationClient client = new DojahGhanaCardVerificationClient(builder, props);

        server.expect(requestTo("https://sandbox.dojah.io/api/v1/gh/kyc/id?id=GHA-123456789-5&type=GHA"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("AppId", APP_ID))
                .andExpect(header("Authorization", SECRET_KEY))
                .andRespond(withSuccess(
                        "{\"entity\":{\"reference_id\":\"dj-ref-1\",\"valid\":true}}",
                        MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://sandbox.dojah.io/api/v1/gh/kyc/id?id=GHA-123456789-5&type=GHA"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));
        server.expect(requestTo("https://sandbox.dojah.io/api/v1/gh/kyc/id?id=GHA-123456789-5&type=GHA"))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));

        GhanaCardVerificationResult verified = client.verify(SAMPLE_PIN);
        assertThat(verified.outcome()).isEqualTo(NiaCheckOutcome.VERIFIED);
        assertThat(verified.provider()).isEqualTo("dojah");
        assertThat(verified.referenceId()).isEqualTo("dj-ref-1");
        assertThat(verified.toString()).doesNotContain(SAMPLE_PIN).doesNotContain(SECRET_KEY);

        GhanaCardVerificationResult mismatch = client.verify(SAMPLE_PIN);
        assertThat(mismatch.outcome()).isEqualTo(NiaCheckOutcome.MISMATCH);

        GhanaCardVerificationResult unavailable = client.verify(SAMPLE_PIN);
        assertThat(unavailable.outcome()).isEqualTo(NiaCheckOutcome.PROVIDER_UNAVAILABLE);
        server.verify();
    }

    @Test
    void dojahClientFallsBackToDisabledWhenCredentialsMissing() {
        GhanaCardVerificationProperties props = new GhanaCardVerificationProperties();
        props.setProvider("dojah");

        DojahGhanaCardVerificationClient client = new DojahGhanaCardVerificationClient(RestClient.builder(), props);
        GhanaCardVerificationResult result = client.verify(SAMPLE_PIN);

        assertThat(result.outcome()).isEqualTo(NiaCheckOutcome.PROVIDER_DISABLED);
        assertThat(result.provider()).isEqualTo("dojah");
    }

    @Test
    void identityPassClientMapsVerifiedMismatchInconclusiveAndUnavailable() {
        GhanaCardVerificationProperties props = new GhanaCardVerificationProperties();
        props.setProvider("identitypass");
        props.setApiUrl("https://sandbox.myidentitypass.com");
        props.setApiKey(SECRET_KEY);
        props.setAppId(APP_ID);

        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        IdentityPassGhanaCardVerificationClient client = new IdentityPassGhanaCardVerificationClient(builder, props);

        server.expect(requestTo("https://sandbox.myidentitypass.com/api/v2/biometrics/merchant/data/verification/gh/card"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("x-api-key", SECRET_KEY))
                .andExpect(header("app-id", APP_ID))
                .andRespond(withSuccess(
                        "{\"status\":true,\"response_code\":\"00\",\"verification\":{\"status\":\"VERIFIED\",\"reference\":\"ip-ref-1\"}}",
                        MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://sandbox.myidentitypass.com/api/v2/biometrics/merchant/data/verification/gh/card"))
                .andRespond(withSuccess(
                        "{\"status\":false,\"response_code\":\"01\",\"verification\":{\"status\":\"NOT_FOUND\",\"reference\":\"ip-ref-2\"}}",
                        MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://sandbox.myidentitypass.com/api/v2/biometrics/merchant/data/verification/gh/card"))
                .andRespond(withSuccess(
                        "{\"status\":false,\"response_code\":\"99\"}",
                        MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://sandbox.myidentitypass.com/api/v2/biometrics/merchant/data/verification/gh/card"))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));

        GhanaCardVerificationResult verified = client.verify(SAMPLE_PIN);
        assertThat(verified.outcome()).isEqualTo(NiaCheckOutcome.VERIFIED);
        assertThat(verified.referenceId()).isEqualTo("ip-ref-1");
        assertThat(verified.toString()).doesNotContain(SAMPLE_PIN).doesNotContain(SECRET_KEY);

        GhanaCardVerificationResult mismatch = client.verify(SAMPLE_PIN);
        assertThat(mismatch.outcome()).isEqualTo(NiaCheckOutcome.MISMATCH);

        GhanaCardVerificationResult inconclusive = client.verify(SAMPLE_PIN);
        assertThat(inconclusive.outcome()).isEqualTo(NiaCheckOutcome.INCONCLUSIVE);

        GhanaCardVerificationResult unavailable = client.verify(SAMPLE_PIN);
        assertThat(unavailable.outcome()).isEqualTo(NiaCheckOutcome.PROVIDER_UNAVAILABLE);
        server.verify();
    }

    @Test
    void nameMatchingDetectsMismatchedOwnerAndAllowsMiddleNamesSafely() {
        GhanaCardVerificationProperties props = new GhanaCardVerificationProperties();
        props.setProvider("dojah");
        props.setApiUrl("https://sandbox.dojah.io");
        props.setApiKey(SECRET_KEY);
        props.setAppId(APP_ID);

        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        DojahGhanaCardVerificationClient client = new DojahGhanaCardVerificationClient(builder, props);

        server.expect(requestTo("https://sandbox.dojah.io/api/v1/gh/kyc/id?id=GHA-123456789-5&type=GHA"))
                .andRespond(withSuccess(
                        "{\"entity\":{\"reference_id\":\"dj-name-1\",\"first_name\":\"Kwame\",\"middle_name\":\"Mensah\",\"last_name\":\"Boateng\",\"valid\":true}}",
                        MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://sandbox.dojah.io/api/v1/gh/kyc/id?id=GHA-123456789-5&type=GHA"))
                .andRespond(withSuccess(
                        "{\"entity\":{\"reference_id\":\"dj-name-2\",\"first_name\":\"Ama\",\"last_name\":\"Osei\",\"valid\":true}}",
                        MediaType.APPLICATION_JSON));

        GhanaCardVerificationResult matched = client.verify(SAMPLE_PIN, "Kwame Boateng");
        assertThat(matched.outcome()).isEqualTo(NiaCheckOutcome.VERIFIED);

        GhanaCardVerificationResult mismatched = client.verify(SAMPLE_PIN, "Kwame Boateng");
        assertThat(mismatched.outcome()).isEqualTo(NiaCheckOutcome.MISMATCH);
        assertThat(mismatched.summary()).doesNotContain("Ama").doesNotContain("Osei").doesNotContain("Kwame");
        assertThat(mismatched.toString()).doesNotContain(SAMPLE_PIN).doesNotContain("Ama");
        server.verify();
    }
}
