package com.planloom.setup;

import com.planloom.setup.model.enums.SetupStatus;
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
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 通过 MockMvc 验证初始化流程及初始化后无需重启即可读取配置。
 *
 * @author silas
 * @since 2026-11-20
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SetupContractTest {
    /**
     * MockMvc 同源请求使用的 Host。
     */
    private static final String HOST = "127.0.0.1:18081";
    /**
     * 查询和执行初始化的请求路径。
     */
    private static final String SETUP = "/api/setup";
    /**
     * 预检规划空间位置的请求路径。
     */
    private static final String CHECK = SETUP + "/location-check";

    /**
     * 位置预检与初始化响应的状态字段。
     */
    private static final String STATUS = "status";
    /**
     * 初始化状态响应中的步骤列表字段。
     */
    private static final String STEPS = "steps";

    @TempDir
    static Path directory;
    @Autowired
    MockMvc mvc;
    @Autowired
    JsonMapper json;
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
    void initializationMakesItsConfigurationReadable() throws Exception {
        csrf = perform(get("/api/health")).getResponse().getCookie("XSRF-TOKEN");
        if (csrf == null) {
            throw new IllegalStateException("健康读取未发放 CSRF Cookie");
        }
        Path workspace = Files.createDirectory(directory.resolve("workspace"));
        String location = json.writeValueAsString(workspace.toString());
        List<String> observations = new ArrayList<>();

        observeProblem("malformed", perform(write(CHECK, "{")), observations);
        observeProblem("unknown", perform(write(CHECK, "{\"location\":" + location + ",\"unknown\":true}")),
            observations);
        observeProblem("explicit-null", perform(write(CHECK, "{\"location\":null}")), observations);

        MvcResult checked = perform(write(CHECK, "{\"location\":" + location + "}"));
        try (Stream<Path> files = Files.list(workspace)) {
            observations.add("location: " + checked.getResponse().getStatus() + " "
                + body(checked).path("data").path(STATUS).asString() + " files=" + files.count());
        }

        MvcResult submitted = perform(write(SETUP, """
            {"name":"联验空间","location":%s,"zoneId":"Asia/Shanghai","boundaryTime":"04:00"}
            """.formatted(location)));
        observations.add("setup: " + submitted.getResponse().getStatus() + " "
            + body(submitted).path("data").path(STATUS).asString());

        long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        JsonNode state;
        do {
            state = body(perform(get(SETUP))).path("data");
            if (!SetupStatus.IN_PROGRESS.name().equals(state.path(STATUS).asString())) {
                break;
            }
            Thread.sleep(Duration.ofMillis(30));
        } while (System.nanoTime() < deadline);
        observations.add("state: " + state.path(STATUS).asString());
        for (JsonNode step : state.path(STEPS)) {
            observations.add("step: " + step.path("step").asString() + " " + step.path("state").asString());
        }

        MvcResult planningSpace = perform(get("/api/planning-space"));
        observations.add("space: " + planningSpace.getResponse().getStatus() + " "
            + body(planningSpace).path("data").path("name").asString());
        MvcResult day = perform(get("/api/app-shell"));
        observations.add("current date: " + body(day).path("data").path("currentBusinessDate").asString());

        MvcResult missingQuery = perform(get("/api/schedule/effective"));
        MvcResult missingKey = perform(write("/api/activity-tags", "{}"));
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
            assertThat(String.join("\n", observations) + "\n")
                .isEqualTo(new String(expectation.readAllBytes(), StandardCharsets.UTF_8));
        }
    }

    private MockHttpServletRequestBuilder write(String path, String content) {
        return post(path).header("Origin", "http://" + HOST).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
            .contentType(MediaType.APPLICATION_JSON).content(content);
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
        observations.add(label + ": " + result.getResponse().getStatus() + " " + body(result).path("code").asString());
    }
}
