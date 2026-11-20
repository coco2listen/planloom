package com.planloom;

import static com.atlassian.oai.validator.mockmvc.OpenApiValidationMatchers.openApi;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** 探针：逐个场景打印实际响应与 openapi-request-validator-mockmvc 的判定。 */
@SpringBootTest
@AutoConfigureMockMvc
class ContractTest {
    static final String SPEC = "../openapi.yaml";

    /** 只校验响应：请求侧故意构造的非法请求不应让响应判定失败。 */
    static final com.atlassian.oai.validator.OpenApiInteractionValidator RESPONSE_ONLY =
            com.atlassian.oai.validator.OpenApiInteractionValidator.createForSpecificationUrl(SPEC)
                    .withLevelResolver(com.atlassian.oai.validator.report.LevelResolver.create()
                            .withLevel("validation.request", com.atlassian.oai.validator.report.ValidationReport.Level.IGNORE)
                            .build())
                    .build();

    @Autowired MockMvc mvc;

    static MockHttpServletRequestBuilder web(MockHttpServletRequestBuilder b) {
        return b.header("Idempotency-Key", "k1").header("X-XSRF-TOKEN", "t").cookie(new Cookie("XSRF-TOKEN", "t"));
    }

    static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder b, String body) {
        return web(b).contentType(MediaType.APPLICATION_JSON).content(body);
    }

    /** 打印一行判定：场景、状态码、响应体、契约校验结果。 */
    void probe(String name, MockHttpServletRequestBuilder req) throws Exception {
        MvcResult r = mvc.perform(req).andReturn();
        String verdict;
        try {
            openApi().isValid(RESPONSE_ONLY).match(r);
            verdict = "VALID";
        } catch (Throwable e) {
            verdict = "INVALID " + summarize(e.getMessage());
            if (System.getenv("PROBE_RAW") != null) System.out.println("RAW|" + name + "|" + e.getMessage().replace('\n', ' '));
        }
        System.out.println("PROBE|" + name + "|" + r.getResponse().getStatus() + "|" + r.getResponse().getContentType()
                + "|" + r.getResponse().getContentAsString() + "|" + verdict);
    }

    /** 只保留校验消息的 message 与 instance 指针。 */
    static String summarize(String m) {
        StringBuilder b = new StringBuilder();
        java.util.regex.Matcher x = java.util.regex.Pattern.compile("\"message\" : \"([^\"]*)\"[\\s\\S]*?\"instance\" : \"([^\"]*)\"").matcher(m);
        while (x.find()) b.append(x.group(2)).append(": ").append(x.group(1)).append("; ");
        return b.length() > 0 ? b.toString() : m.replace('\n', ' ');
    }

    @Test
    void all() throws Exception {
        probe("void-result", web(post("/api/goals/1/archive")));
        probe("goal-detail", get("/api/goals/1"));
        probe("goal-404", get("/api/goals/404"));
        probe("list", get("/api/goals"));
        probe("health", get("/api/health"));
        probe("draft-null-data", get("/api/days/2026-11-18/draft"));
        probe("dayplan-409", get("/api/days/2026-11-18"));
        probe("patch-desc-value", json(patch("/api/goals/1/info"), "{\"baseVersion\":1,\"description\":\"新说明\"}"));
        probe("patch-name-only", json(patch("/api/goals/1/info"), "{\"baseVersion\":2,\"name\":\"新名\"}"));
        probe("patch-desc-null", json(patch("/api/goals/1/info"), "{\"baseVersion\":3,\"description\":null}"));
        probe("patch-name-null", json(patch("/api/goals/1/info"), "{\"baseVersion\":4,\"name\":null}"));
        probe("patch-unknown", json(patch("/api/goals/1/info"), "{\"baseVersion\":4,\"status\":\"PAUSED\"}"));
        probe("patch-malformed", json(patch("/api/goals/1/info"), "{\"baseVersion\":"));
        probe("patch-empty-name", json(patch("/api/goals/1/info"), "{\"baseVersion\":4,\"name\":\"\"}"));
        probe("patch-missing-base", json(patch("/api/goals/1/info"), "{\"name\":\"x\"}"));
        probe("patch-409", json(patch("/api/goals/409/info"), "{\"baseVersion\":1,\"name\":\"新名\"}"));
        probe("pause-200", json(post("/api/goals/1/outcome"), "{\"baseVersion\":1}"));
        probe("pause-202", json(post("/api/goals/202/outcome"), "{\"baseVersion\":1}"));
        probe("nullables", get("/api/probe/nullables"));
        probe("nullables-bad", get("/api/probe/nullables").param("bad", "1"));
        probe("sec-no-csrf", post("/api/goals/1/archive").header("Idempotency-Key", "k1"));
        probe("sec-mcp-on-web-only", post("/api/goals/1/archive").header("Idempotency-Key", "k1").header("Authorization", "Bearer probe-token"));
        probe("sec-bad-token", get("/api/goals").header("Authorization", "Bearer wrong"));
        probe("sec-mcp-write", patch("/api/goals/1/info").header("Idempotency-Key", "k2").header("Authorization", "Bearer probe-token")
                .contentType(MediaType.APPLICATION_JSON).content("{\"baseVersion\":5,\"name\":\"MCP 改名\"}"));
    }
}
