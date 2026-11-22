package com.planloom.setup;

import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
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
 * 从 Web HTTP 入口核对首次引导的完成条件与持久化进度。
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
    void savedTemplateAllowsCompletionAndRetriesKeepTheOriginalChoice() throws Exception {
        String initial = observe(send(get(WELCOME)));
        String rejected = observe(complete("{\"aiSkipped\":true}"));
        String after = observe(send(get(WELCOME)));
        int saved = send(put("/api/schedule/template").header("Idempotency-Key", "welcome-template")
            .contentType(MediaType.APPLICATION_JSON).content("""
                {"baseSlots":[],"weekdayOverrides":[]}
                """)).getResponse().getStatus();
        String completed = observe(complete("{\"aiSkipped\":false}"));
        Files.writeString(home.resolve("test-clock.json"), "{\"mode\":\"FIXED\",\"instant\":\"2026-11-22T10:00:00Z\"}");
        String retry = observe(complete("{\"aiSkipped\":true}"));
        String readback = observe(send(get(WELCOME)));

        assertThat(String.join("\n", initial, rejected, after, "模板 " + saved, completed, retry, readback)).isEqualTo("""
            200 application/json SUCCESS {"aiSkipped":null,"completedAt":null}
            422 application/problem+json WELCOME_STEP_INVALID
            200 application/json SUCCESS {"aiSkipped":null,"completedAt":null}
            模板 201
            200 application/json SUCCESS {"aiSkipped":false,"completedAt":"2026-11-21T10:00:00Z"}
            200 application/json SUCCESS {"aiSkipped":false,"completedAt":"2026-11-21T10:00:00Z"}
            200 application/json SUCCESS {"aiSkipped":false,"completedAt":"2026-11-21T10:00:00Z"}""");
    }

    @Test
    void rejectsMissingNullExtraAndCoercedInput() throws Exception {
        send(get(WELCOME));
        String missing = observe(complete("{}"));
        String explicitNull = observe(complete("{\"aiSkipped\":null}"));
        String extra = observe(complete("{\"aiSkipped\":true,\"step\":\"FINISH\"}"));
        String string = observe(complete("{\"aiSkipped\":\"true\"}"));
        String number = observe(complete("{\"aiSkipped\":0}"));

        assertThat(String.join("\n", missing, explicitNull, extra, string, number)).isEqualTo("""
            400 application/problem+json VALIDATION_FAILED
            400 application/problem+json VALIDATION_FAILED
            400 application/problem+json VALIDATION_FAILED
            400 application/problem+json MALFORMED_REQUEST
            400 application/problem+json MALFORMED_REQUEST""");
    }

    @Test
    void restrictsCompletionToWebWithCsrf() throws Exception {
        String body = "{\"aiSkipped\":true}";
        String withoutCsrf = observe(complete(body));
        String bearer = Files.readString(home.resolve("mcp-token")).strip();
        String mcpRead = observe(send(get(WELCOME).header("Authorization", "Bearer " + bearer)));
        String mcpWrite = observe(send(post(COMPLETE).header("Authorization", "Bearer " + bearer)
            .contentType(MediaType.APPLICATION_JSON).content(body)));

        assertThat(String.join("\n", withoutCsrf, mcpRead, mcpWrite)).isEqualTo("""
            403 application/problem+json;charset=UTF-8 REQUEST_REJECTED
            403 application/problem+json;charset=UTF-8 CHANNEL_FORBIDDEN
            403 application/problem+json;charset=UTF-8 CHANNEL_FORBIDDEN""");
    }

    @Test
    void removedRoutesReturnNotFound() throws Exception {
        send(get(WELCOME));
        String step = observe(send(put(WELCOME + "/step").contentType(MediaType.APPLICATION_JSON)
            .content("{\"step\":\"FINISH\"}")));
        String replay = observe(send(post(WELCOME + "/replay")));

        assertThat(String.join("\n", step, replay)).isEqualTo("""
            404 application/problem+json NOT_FOUND
            404 application/problem+json NOT_FOUND""");
    }

    private MvcResult complete(String body) throws Exception {
        return send(post(COMPLETE).contentType(MediaType.APPLICATION_JSON).content(body));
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
        int status = result.getResponse().getStatus();
        JsonNode body = json.readTree(result.getResponse().getContentAsString());
        String outcome = status + " " + result.getResponse().getContentType() + " " + body.path("code").asString();
        if (status != HttpStatus.OK.value()) {
            return outcome;
        }
        return outcome + " " + body.path("data");
    }
}
