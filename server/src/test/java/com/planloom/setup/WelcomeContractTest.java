package com.planloom.setup;

import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

/**
 * 从 Web HTTP 入口核对首次引导的步骤与持久化进度。
 *
 * @author silas
 * @since 2026-11-21
 */
@SpringBootTest
@ActiveProfiles("test")
@AutoConfigureMockMvc
class WelcomeContractTest {
    /** 隔离服务的本地地址。 */
    private static final String HOST = "127.0.0.1:18098";
    /** 首次引导状态的读取入口。 */
    private static final String WELCOME = "/api/welcome";

    /** Web 请求签发的 CSRF Cookie 名称。 */
    private static final String CSRF_COOKIE = "XSRF-TOKEN";

    @TempDir
    static Path home;
    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    private Cookie csrf;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws IOException {
        Files.writeString(home.resolve("config.json"), "{\"port\":18098}");
        Files.writeString(home.resolve("test-clock.json"), "{\"mode\":\"FIXED\",\"instant\":\"2026-11-21T10:00:00Z\"}");
        properties.add("PLANLOOM_HOME", home::toString);
    }

    @Test
    void progressesAndReplaysWithoutResettingTheCompletionMarker() throws Exception {
        List<String> observations = new ArrayList<>();
        observations.add(observe(send(get(WELCOME))));
        observations.add(observe(step("BUSINESS_DAY")));
        observations.add(observe(step("OVERVIEW")));
        observations.add(observe(step("BUSINESS_DAY")));
        observations.add(observe(step("SCHEDULE")));
        observations.add(observe(send(get(WELCOME))));

        JsonNode tags = data(send(get("/api/activity-tags"))).path("items");
        String tagId = tags.get(0).path("activityTagId").asString();
        send(put("/api/schedule/template").header("Idempotency-Key", "welcome-template")
            .contentType(MediaType.APPLICATION_JSON).content("""
                {"baseSlots":[{"startTime":"12:00","endTime":"13:00","activityTagId":"%s",
                "fixedOccupied":false}],"weekdayOverrides":[]}
                """.formatted(tagId)));
        observations.add(observe(step("SCHEDULE")));
        observations.add(observe(send(put(WELCOME + "/step").contentType(MediaType.APPLICATION_JSON)
            .content("{\"step\":\"AI\",\"aiSkipped\":true}"))));
        observations.add(observe(step("FINISH")));
        observations.add(observe(send(post(WELCOME + "/replay"))));
        observations.add(observe(step("FINISH")));
        observations.add(observe(send(get(WELCOME))));

        assertThat(String.join("\n", observations)).isEqualTo("""
            200 null null null
            409 INVALID_STATUS_TRANSITION
            200 OVERVIEW null null
            200 BUSINESS_DAY null null
            422 WELCOME_STEP_INVALID
            200 BUSINESS_DAY null null
            200 SCHEDULE null null
            200 AI true null
            200 FINISH true 2026-11-21T10:00:00Z
            200 FINISH true 2026-11-21T10:00:00Z
            200 FINISH true 2026-11-21T10:00:00Z
            200 FINISH true 2026-11-21T10:00:00Z""");
    }

    private MvcResult step(String name) throws Exception {
        return send(put(WELCOME + "/step").contentType(MediaType.APPLICATION_JSON)
            .content("{\"step\":\"" + name + "\"}"));
    }

    private MvcResult send(MockHttpServletRequestBuilder request) throws Exception {
        request.header("Host", HOST).header("Origin", "http://" + HOST).header("Sec-Fetch-Site", "same-origin");
        if (csrf != null) {
            request.cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue());
        }
        MvcResult result = mvc.perform(request).andReturn();
        if (result.getResponse().getCookie(CSRF_COOKIE) != null) {
            csrf = result.getResponse().getCookie(CSRF_COOKIE);
        }
        return result;
    }

    private JsonNode data(MvcResult result) throws IOException {
        return json.readTree(result.getResponse().getContentAsString()).path("data");
    }

    private String observe(MvcResult result) throws IOException {
        int status = result.getResponse().getStatus();
        JsonNode body = json.readTree(result.getResponse().getContentAsString());
        if (status != HttpStatus.OK.value()) {
            return status + " " + body.path("code").asString();
        }
        JsonNode state = body.path("data");
        return status + " " + state.path("lastCompletedStep").asString("null")
            + " " + state.path("aiSkipped").asString("null") + " " + state.path("completedAt").asString("null");
    }
}
