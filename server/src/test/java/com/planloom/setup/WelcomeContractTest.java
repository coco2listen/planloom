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
 * 核对通过 Web 请求防护后，退役接口和无效请求的通用错误响应。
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
    /** 首次引导的完成入口。 */
    private static final String COMPLETE = WELCOME + "/complete";

    /** Web 请求签发的 CSRF Cookie 名称。 */
    private static final String CSRF_COOKIE = "XSRF-TOKEN";
    /** 读取决策列表。 */
    private static final String DECISIONS = "/api/decisions";
    /** 读取待确认变更列表。 */
    private static final String PENDING_CHANGES = "/api/pending-changes";
    /** 确认新任务完成时提交的整数版本。 */
    private static final String INITIAL_VERSION = "0";
    /** 曾被绑定层错误截断成初始版本的输入。 */
    private static final String FRACTIONAL_VERSION = "0.5";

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
    void retiredWelcomeRoutesReturnNotFoundForWeb() throws Exception {
        send(get("/api/health"));
        String progress = observe(send(get(WELCOME)));
        String complete = observe(send(post(COMPLETE).contentType(MediaType.APPLICATION_JSON)
            .content("{\"aiSkipped\":false}")));

        assertThat(String.join("\n", progress, complete)).isEqualTo("""
            404 application/problem+json NOT_FOUND
            404 application/problem+json NOT_FOUND""");
    }

    @Test
    void preservesMvcMethodAndMediaTypeErrorsAfterSecurityChecks() throws Exception {
        send(get("/api/health"));
        MvcResult method = send(post("/api/health"));
        MvcResult media = send(put("/api/settings/runtime/launch-mode").contentType(MediaType.TEXT_PLAIN)
            .content("invalid"));
        String observed = observe(method) + " Allow=" + method.getResponse().getHeader("Allow") + "\n"
            + observe(media) + " Accept=" + media.getResponse().getHeader("Accept");

        assertThat(observed).isEqualTo("""
            405 application/problem+json METHOD_NOT_ALLOWED Allow=GET
            415 application/problem+json UNSUPPORTED_MEDIA_TYPE Accept=application/json""");
    }

    @Test
    void appliesTheSameFieldNameToInvalidHistoryLimitTypeAndRange() throws Exception {
        MvcResult type = send(get("/api/history/TASK/1").param("limit", "no"));
        MvcResult range = send(get("/api/history/TASK/1").param("limit", "201"));

        assertThat(observeField(type) + "\n" + observeField(range)).isEqualTo("""
            400 application/problem+json VALIDATION_FAILED limit
            400 application/problem+json VALIDATION_FAILED limit""");
    }

    @Test
    void bothLinkedListsNameTheMissingTargetParameter() throws Exception {
        List<String> observed = new ArrayList<>();
        for (String path : List.of(DECISIONS, PENDING_CHANGES)) {
            MvcResult result = send(get(path).param("targetType", "GOAL"));
            observed.add(observeField(result));
        }
        assertThat(String.join("\n", observed)).isEqualTo("""
            400 application/problem+json VALIDATION_FAILED targetId
            400 application/problem+json VALIDATION_FAILED targetId""");
    }

    @Test
    void completionWriteRejectsFractionalVersionAndAllowsCorrectedRetry() throws Exception {
        String bearer = Files.readString(home.resolve("mcp-token")).strip();
        MvcResult created = send(post("/api/goals").header("Authorization", "Bearer " + bearer)
            .header("Idempotency-Key", "completion-version").contentType(MediaType.APPLICATION_JSON).content("""
                {"name":"确认版本校验目标","tasks":[{"clientRef":"task","name":"确认版本校验任务","attribution":{}}]}
                """));
        String id = body(created).path("data").path("idMappings").path(0).path("id").asString();
        send(get("/api/health"));
        String path = "/api/tasks/" + id + "/complete";
        String basis = body(send(post(path + "/preview").contentType(MediaType.APPLICATION_JSON)
            .content("{\"baseVersion\":0}"))).path("data").path("previewBasis").asString();
        List<String> observed = new ArrayList<>();
        for (String version : List.of(FRACTIONAL_VERSION, INITIAL_VERSION)) {
            MvcResult result = send(post(path).header("Idempotency-Key", "confirm-version")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"baseVersion\":" + version + ",\"previewBasis\":\"" + basis + "\"}"));
            JsonNode body = body(result);
            observed.add(version + " " + result.getResponse().getStatus() + " " + body.path("code").asString()
                + " " + body.path("data").path("taskVersion").asString("-"));
        }
        assertThat(String.join("\n", observed)).isEqualTo("""
            0.5 400 MALFORMED_REQUEST -
            0 200 SUCCESS 1
            """.strip());
    }

    private MvcResult send(MockHttpServletRequestBuilder request) throws Exception {
        request.servletPath(request.buildRequest(null).getRequestURI())
            .header("Host", HOST).header("Origin", "http://" + HOST).header("Sec-Fetch-Site", "same-origin");
        if (csrf != null) {
            request.cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue());
        }
        MvcResult result = mvc.perform(request).andReturn();
        if (result.getResponse().getCookie(CSRF_COOKIE) != null) {
            csrf = result.getResponse().getCookie(CSRF_COOKIE);
        }
        return result;
    }

    private String observe(MvcResult result) throws IOException {
        JsonNode body = body(result);
        return result.getResponse().getStatus() + " " + result.getResponse().getContentType() + " "
            + body.path("code").asString();
    }

    private String observeField(MvcResult result) throws IOException {
        JsonNode body = body(result);
        return observe(result) + " " + body.path("fieldErrors").path(0).path("field").asString();
    }

    private JsonNode body(MvcResult result) throws IOException {
        return json.readTree(result.getResponse().getContentAsString());
    }
}
