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

/**
 * 核对符合 Web 请求约定的旧首次引导接口均已退役。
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
    void retiredWelcomeRoutesReturnNotFoundForWeb() throws Exception {
        send(get("/api/health"));
        String progress = observe(send(get(WELCOME)));
        String complete = observe(send(post(COMPLETE).contentType(MediaType.APPLICATION_JSON)
            .content("{\"aiSkipped\":false}")));

        assertThat(String.join("\n", progress, complete)).isEqualTo("""
            404 application/problem+json NOT_FOUND
            404 application/problem+json NOT_FOUND""");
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
        JsonNode body = json.readTree(result.getResponse().getContentAsString());
        return result.getResponse().getStatus() + " " + result.getResponse().getContentType() + " "
            + body.path("code").asString();
    }
}
