package com.planloom.setup;

import com.atlassian.oai.validator.OpenApiInteractionValidator;
import com.atlassian.oai.validator.report.LevelResolver;
import com.atlassian.oai.validator.report.ValidationReport;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static com.atlassian.oai.validator.mockmvc.OpenApiValidationMatchers.openApi;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SetupContractTest {
    private static final String HOST = "127.0.0.1:18081";
    private static final String SETUP = "/api/setup";
    private static final String CHECK = SETUP + "/location-check";

    @TempDir static Path directory;
    @Autowired MockMvc mvc;
    @Autowired JsonMapper json;
    private Cookie csrf;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry registry) throws IOException {
        Path home = Files.createDirectory(directory.resolve("home"));
        Files.writeString(home.resolve("config.json"), """
                {"port":18081}
                """);
        Files.writeString(home.resolve("test-clock.json"), """
                {"mode":"FIXED","instant":"2026-11-19T04:00:00Z"}
                """);
        registry.add("PLANLOOM_HOME", home::toString);
    }

    @Test
    void initializationUsesThePublishedContractAndMakesItsConfigurationReadable() throws Exception {
        String specification = new ClassPathResource("openapi.yaml").getURL().toExternalForm();
        OpenApiInteractionValidator validator = OpenApiInteractionValidator.createForSpecificationUrl(specification)
                .withLevelResolver(LevelResolver.create()
                        .withLevel("validation.request", ValidationReport.Level.IGNORE)
                        .build())
                .build();

        csrf = validate(get("/api/health"), validator).getResponse().getCookie("XSRF-TOKEN");
        if (csrf == null) {
            throw new IllegalStateException("健康读取未发放 CSRF Cookie");
        }
        Path workspace = Files.createDirectory(directory.resolve("workspace"));
        String location = json.writeValueAsString(workspace.toString());
        List<String> observations = new ArrayList<>();

        observeProblem("malformed", validate(write(CHECK, "{"), validator), observations);
        observeProblem("unknown", validate(write(CHECK, "{\"location\":" + location + ",\"unknown\":true}"), validator),
                observations);
        observeProblem("explicit-null", validate(write(CHECK, "{\"location\":null}"), validator), observations);

        MvcResult checked = validate(write(CHECK, "{\"location\":" + location + "}"), validator);
        try (Stream<Path> files = Files.list(workspace)) {
            observations.add("location: " + checked.getResponse().getStatus() + " "
                    + body(checked).path("data").path("status").asText() + " files=" + files.count());
        }

        MvcResult submitted = validate(write(SETUP, """
                {"name":"联验空间","location":%s,"zoneId":"Asia/Shanghai","boundaryTime":"04:00"}
                """.formatted(location)), validator);
        observations.add("setup: " + submitted.getResponse().getStatus() + " "
                + body(submitted).path("data").path("status").asText());

        long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        JsonNode state;
        do {
            state = body(validate(get(SETUP), validator)).path("data");
            if (!"IN_PROGRESS".equals(state.path("status").asText())) {
                break;
            }
            Thread.sleep(Duration.ofMillis(30));
        } while (System.nanoTime() < deadline);
        observations.add("state: " + state.path("status").asText());
        for (JsonNode step : state.path("steps")) {
            observations.add("step: " + step.path("step").asText() + " " + step.path("state").asText());
        }

        MvcResult planningSpace = validate(get("/api/planning-space"), validator);
        observations.add("space: " + planningSpace.getResponse().getStatus() + " "
                + body(planningSpace).path("data").path("name").asText());
        MvcResult day = validate(get("/api/app-shell"), validator);
        observations.add("current date: " + body(day).path("data").path("currentBusinessDate").asText());

        MvcResult missingQuery = validate(get("/api/schedule/effective"), validator);
        MvcResult missingKey = validate(write("/api/activity-tags", "{}"), validator);
        observations.add("response media: " + planningSpace.getResponse().getContentType()
                + "/" + missingQuery.getResponse().getContentType());
        observeProblem("missing query", missingQuery, observations);
        observeProblem("missing header", missingKey, observations);

        String bearer = "Bearer " + Files.readString(directory.resolve("home/mcp-token")).strip();
        MvcResult mcpDenied = perform(get("/api/planning-space").header("Authorization", bearer));
        observations.add("mcp denied: " + mcpDenied.getResponse().getStatus() + " "
                + mcpDenied.getResponse().getContentType() + " " + body(mcpDenied).path("code").asString());
        MvcResult mcpAllowed = perform(get("/api/settings/business-day").header("Authorization", bearer));
        observations.add("mcp allowed: " + mcpAllowed.getResponse().getStatus() + " "
                + mcpAllowed.getResponse().getContentType() + " " + body(mcpAllowed).path("code").asString());

        observeProblem("later slice route", perform(get("/api/settings/runtime")), observations);

        try (InputStream expectation = new ClassPathResource("expect/setup-contract.snap").getInputStream()) {
            assertThat(String.join("\n", observations) + "\n").isEqualTo(new String(expectation.readAllBytes(), StandardCharsets.UTF_8));
        }
    }

    private MockHttpServletRequestBuilder write(String path, String content) {
        return post(path).header("Origin", "http://" + HOST).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
                .contentType(MediaType.APPLICATION_JSON).content(content);
    }

    private MvcResult validate(MockHttpServletRequestBuilder request, OpenApiInteractionValidator validator) throws Exception {
        MvcResult result = perform(request);
        openApi().isValid(validator).match(result);
        return result;
    }

    private MvcResult perform(MockHttpServletRequestBuilder request) throws Exception {
        return mvc.perform(request
                .header("Host", HOST)
                .header("Sec-Fetch-Site", "same-origin")
                .with(servletRequest -> {
                    servletRequest.setServletPath(servletRequest.getRequestURI());
                    return servletRequest;
                })).andReturn();
    }

    private JsonNode body(MvcResult result) {
        return json.readTree(result.getResponse().getContentAsByteArray());
    }

    private void observeProblem(String label, MvcResult result, List<String> observations) {
        observations.add(label + ": " + result.getResponse().getStatus() + " " + body(result).path("code").asText());
    }
}
