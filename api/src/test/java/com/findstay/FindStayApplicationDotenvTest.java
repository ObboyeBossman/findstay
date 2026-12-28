package com.findstay;

import com.findstay.testing.Req;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.WebApplicationType;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;

import static org.assertj.core.api.Assertions.assertThat;

@Req("NFR-28")
class FindStayApplicationDotenvTest {

    private static final String TEST_KEY = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

    @Configuration
    static class MinimalConfig {
    }

    @Test
    void defaultPropertiesConfigureOptionalLocalDotenvImport() {
        assertThat(FindStayApplication.defaultProperties())
                .containsEntry("spring.config.import", FindStayApplication.LOCAL_DOTENV_IMPORT);
    }

    @Test
    void loadsPropertiesFromOptionalDotenvFile(@TempDir Path tempDir) throws IOException {
        Path envFile = tempDir.resolve(".env");
        Files.writeString(
                envFile,
                "FINDSTAY_PII_ENCRYPTION_KEY=" + TEST_KEY + "\n",
                StandardCharsets.UTF_8);

        SpringApplication app = createMinimalApp(
                "optional:file:" + envFile.toAbsolutePath() + "[.properties]");

        try (ConfigurableApplicationContext ctx = app.run()) {
            Environment env = ctx.getEnvironment();
            assertThat(env.getProperty("FINDSTAY_PII_ENCRYPTION_KEY")).isEqualTo(TEST_KEY);
            assertThat(env.resolvePlaceholders("${FINDSTAY_PII_ENCRYPTION_KEY:}"))
                    .isEqualTo(TEST_KEY);
        }
    }

    @Test
    void commandLineArgumentOverridesDotenvFile(@TempDir Path tempDir) throws IOException {
        Path envFile = tempDir.resolve(".env");
        Files.writeString(
                envFile,
                "FINDSTAY_PII_ENCRYPTION_KEY=" + TEST_KEY + "\n",
                StandardCharsets.UTF_8);
        String overrideKey = "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB=";

        SpringApplication app = createMinimalApp(
                "optional:file:" + envFile.toAbsolutePath() + "[.properties]");

        try (ConfigurableApplicationContext ctx = app.run(
                "--FINDSTAY_PII_ENCRYPTION_KEY=" + overrideKey)) {
            Environment env = ctx.getEnvironment();
            assertThat(env.getProperty("FINDSTAY_PII_ENCRYPTION_KEY")).isEqualTo(overrideKey);
            assertThat(env.resolvePlaceholders("${FINDSTAY_PII_ENCRYPTION_KEY:}"))
                    .isEqualTo(overrideKey);
        }
    }

    @Test
    void missingOptionalDotenvFileStartsCleanly(@TempDir Path tempDir) {
        Path missingEnvFile = tempDir.resolve("does-not-exist.env");

        SpringApplication app = createMinimalApp(
                "optional:file:" + missingEnvFile.toAbsolutePath() + "[.properties]");

        try (ConfigurableApplicationContext ctx = app.run()) {
            Environment env = ctx.getEnvironment();
            assertThat(env.getProperty("FINDSTAY_PII_ENCRYPTION_KEY")).isNull();
        }
    }

    private static SpringApplication createMinimalApp(String configImport) {
        SpringApplication app = new SpringApplication(MinimalConfig.class);
        app.setWebApplicationType(WebApplicationType.NONE);
        app.setDefaultProperties(Map.of("spring.config.import", configImport));
        return app;
    }
}
