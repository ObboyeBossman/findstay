package com.findstay.verification.internal;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.findstay.testing.Req;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Random;

import static com.findstay.verification.internal.GhanaCardDocumentChecker.Verdict;
import static org.assertj.core.api.Assertions.assertThat;

/** Image screening and provider-response rules; calls no real provider. */
@Req("FR-08")
class GhanaCardDocumentCheckTest {

    private static final String PIN = "GHA-123456789-5";

    @Test
    void rejectsBlankTinyAndNonImageFilesButAcceptsAPhoto() throws IOException {
        assertThat(GhanaCardImageQuality.problem(png(900, 600, false))).contains("appears to be blank");
        assertThat(GhanaCardImageQuality.problem(png(64, 64, true))).contains("is too small to read");
        assertThat(GhanaCardImageQuality.problem("hello".getBytes(StandardCharsets.UTF_8)))
                .contains("is not a readable photo");
        assertThat(GhanaCardImageQuality.problem(png(900, 600, true))).isEmpty();
        assertThat(GhanaCardImageQuality.problem("%PDF-1.7".getBytes(StandardCharsets.UTF_8))).isEmpty();
    }

    @Test
    @Req("NFR-28")
    void decidesOnlyOnClearEvidence() throws IOException {
        assertThat(evaluate("Ghana Card", "GH", "GHA-123456789-5", "Ama Mensah")).isEqualTo(Verdict.MATCHED);
        assertThat(evaluate("Ghana Card", "GH", "GHA-123456789-5", "Kofi Boateng"))
                .isEqualTo(Verdict.NAME_MISMATCH);
        assertThat(evaluate("Ghana Card", "GH", "GHA-999999999-9", "Ama Mensah"))
                .isEqualTo(Verdict.PIN_MISMATCH);
        assertThat(evaluate("Passport", "NG", "A1234567", "Ama Mensah")).isEqualTo(Verdict.NOT_GHANA_CARD);
        assertThat(evaluate("Ghana Card", "GH", "", "")).isEqualTo(Verdict.INCONCLUSIVE);
        assertThat(evaluate("", "", "", "")).isEqualTo(Verdict.NOT_GHANA_CARD);
    }

    private static Verdict evaluate(String documentName, String country, String number, String name)
            throws IOException {
        String json = """
                {"status": {"overall_status": 1},
                 "document_type": {"document_name": "%s", "document_country_code": "%s"},
                 "text_data": [
                   {"field_key": "document_number", "status": %d, "value": "%s"},
                   {"field_key": "full_name", "status": %d, "value": "%s"}]}
                """.formatted(documentName, country,
                number.isEmpty() ? 0 : 1, number, name.isEmpty() ? 0 : 1, name);
        return DojahGhanaCardDocumentChecker.evaluate(new ObjectMapper().readTree(json), PIN, "Ama Mensah");
    }

    private static byte[] png(int width, int height, boolean detailed) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Random random = new Random(1);
        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                image.setRGB(x, y, detailed ? random.nextInt(0xffffff) : 0xffffff);
            }
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);
        return out.toByteArray();
    }
}
