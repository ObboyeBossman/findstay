package com.findstay;

import java.util.Map;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class FindStayApplication {

    static final String LOCAL_DOTENV_IMPORT =
            "optional:file:.env[.properties],optional:file:api/.env[.properties]";

    static Map<String, Object> defaultProperties() {
        return Map.of("spring.config.import", LOCAL_DOTENV_IMPORT);
    }

    static SpringApplication createApplication() {
        SpringApplication app = new SpringApplication(FindStayApplication.class);
        app.setDefaultProperties(defaultProperties());
        return app;
    }

    public static void main(String[] args) {
        createApplication().run(args);
    }
}
