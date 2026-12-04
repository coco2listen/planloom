package com.planloom.setup;

import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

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
    /** 签发 Web 防伪 Cookie 的健康检查。 */
    private static final String HEALTH = "/api/health";
    /** 使用 GET 的时区列表。 */
    private static final String TIME_ZONES = "/api/time-zones";
    /** 使用 JSON 请求体修改启动方式。 */
    private static final String LAUNCH_MODE = "/api/settings/runtime/launch-mode";
    /** 使用 JSON 请求体修改业务日期设置。 */
    private static final String BUSINESS_DAY_SETTINGS = "/api/settings/business-day";
    /** 成对筛选的对象类别参数。 */
    private static final String TARGET_TYPE = "targetType";
    /** 成对筛选的对象 ID 参数。 */
    private static final String TARGET_ID = "targetId";
    /** 实体历史契约规定的最小页大小。 */
    private static final int MIN_HISTORY_LIMIT = 1;
    /** 实体历史契约规定的最大页大小。 */
    private static final int MAX_HISTORY_LIMIT = 200;
    /** 在每个历史分页边界的两侧各探测两个值。 */
    private static final int HISTORY_LIMIT_NEIGHBORHOOD = 2;
    /** 指数为负一时表示整数的分子倍数。 */
    private static final int TENTHS = 10;
    /** 指数为负二时添加非零余数的分子倍数。 */
    private static final int HUNDREDTHS = 100;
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
        send(get(HEALTH));
        String progress = observe(send(get(WELCOME)));
        String complete = observe(send(post(COMPLETE).contentType(MediaType.APPLICATION_JSON)
            .content("{\"aiSkipped\":false}")));

        assertThat(String.join("\n", progress, complete)).isEqualTo("""
            404 application/problem+json NOT_FOUND
            404 application/problem+json NOT_FOUND""");
    }

    @Test
    void preservesMvcMethodAndMediaTypeErrorsAfterSecurityChecks() throws Exception {
        send(get(HEALTH));
        List<String> observed = new ArrayList<>();
        List<String> counterexamples = new ArrayList<>();
        int tested = 0;
        for (String route : List.of(HEALTH, TIME_ZONES)) {
            for (HttpMethod method : List.of(HttpMethod.POST, HttpMethod.PATCH, HttpMethod.DELETE)) {
                MvcResult response = send(request(method, route));
                String actual = observe(response) + " Allow=" + response.getResponse().getHeader("Allow");
                if (!"405 application/problem+json METHOD_NOT_ALLOWED Allow=GET".equals(actual)) {
                    counterexamples.add(method + " " + route + " / " + actual);
                }
                if (HEALTH.equals(route)) {
                    observed.add(method + " " + actual);
                }
                tested++;
            }
        }
        for (String route : List.of(LAUNCH_MODE, BUSINESS_DAY_SETTINGS)) {
            for (MediaType media : List.of(MediaType.TEXT_PLAIN, MediaType.APPLICATION_XML,
                MediaType.APPLICATION_OCTET_STREAM)) {
                MvcResult response = send(put(route).contentType(media).content("invalid"));
                String actual = observe(response) + " Accept=" + response.getResponse().getHeader("Accept");
                if (!"415 application/problem+json UNSUPPORTED_MEDIA_TYPE Accept=application/json".equals(actual)) {
                    counterexamples.add(route + " / " + media + " / " + actual);
                }
                if (LAUNCH_MODE.equals(route)) {
                    observed.add(media + " " + actual);
                }
                tested++;
            }
        }
        observed.add("协议映射 " + tested + " / 反例 " + counterexamples);
        assertThat(String.join("\n", observed) + "\n").isEqualTo("""
            POST 405 application/problem+json METHOD_NOT_ALLOWED Allow=GET
            PATCH 405 application/problem+json METHOD_NOT_ALLOWED Allow=GET
            DELETE 405 application/problem+json METHOD_NOT_ALLOWED Allow=GET
            text/plain 415 application/problem+json UNSUPPORTED_MEDIA_TYPE Accept=application/json
            application/xml 415 application/problem+json UNSUPPORTED_MEDIA_TYPE Accept=application/json
            application/octet-stream 415 application/problem+json UNSUPPORTED_MEDIA_TYPE Accept=application/json
            协议映射 12 / 反例 []
            """);
    }

    @Test
    void appliesTheSameFieldNameToInvalidHistoryLimitTypeAndRange() throws Exception {
        List<String> fixed = List.of("no", "1.5", "2147483648", "-1", "0", "201", "2147483647");
        Set<String> cases = new LinkedHashSet<>(fixed);
        for (int boundary : List.of(MIN_HISTORY_LIMIT, MAX_HISTORY_LIMIT)) {
            for (int offset = -HISTORY_LIMIT_NEIGHBORHOOD; offset <= HISTORY_LIMIT_NEIGHBORHOOD; offset++) {
                cases.add(Integer.toString(boundary + offset));
            }
        }
        List<String> observed = new ArrayList<>();
        List<String> counterexamples = new ArrayList<>();
        for (String candidate : cases) {
            String actual = observeField(send(get("/api/history/TASK/1").param("limit", candidate)));
            boolean invalid = !isValidHistoryLimit(candidate);
            if ("400 application/problem+json VALIDATION_FAILED limit".equals(actual) != invalid) {
                counterexamples.add("limit=" + candidate + " / 非法 " + invalid + " / " + actual);
            }
            if (fixed.contains(candidate)) {
                observed.add(candidate + " " + actual);
            }
        }
        observed.add("分页输入 " + cases.size() + " / 反例 " + counterexamples);
        assertThat(String.join("\n", observed) + "\n").isEqualTo("""
            no 400 application/problem+json VALIDATION_FAILED limit
            1.5 400 application/problem+json VALIDATION_FAILED limit
            2147483648 400 application/problem+json VALIDATION_FAILED limit
            -1 400 application/problem+json VALIDATION_FAILED limit
            0 400 application/problem+json VALIDATION_FAILED limit
            201 400 application/problem+json VALIDATION_FAILED limit
            2147483647 400 application/problem+json VALIDATION_FAILED limit
            分页输入 14 / 反例 []
            """);
    }

    private static boolean isValidHistoryLimit(String value) {
        try {
            int limit = Integer.parseInt(value);
            return limit >= MIN_HISTORY_LIMIT && limit <= MAX_HISTORY_LIMIT;
        } catch (NumberFormatException invalid) {
            return false;
        }
    }

    @Test
    void bothLinkedListsNameTheMissingTargetParameter() throws Exception {
        List<String> observed = new ArrayList<>();
        List<String> counterexamples = new ArrayList<>();
        List<String> targetTypes = List.of("GOAL", "MILESTONE", "TASK", "RULE");
        List<String> targetIds = List.of("1", "42", "99");
        int tested = 0;
        for (String route : List.of(DECISIONS, PENDING_CHANGES)) {
            for (String field : List.of(TARGET_TYPE, TARGET_ID)) {
                String removed = TARGET_TYPE.equals(field) ? TARGET_ID : TARGET_TYPE;
                for (String value : TARGET_TYPE.equals(field) ? targetTypes : targetIds) {
                    String actual = observeField(send(get(route).param(field, value)));
                    if (!("400 application/problem+json VALIDATION_FAILED " + removed).equals(actual)) {
                        counterexamples.add(route + "?" + field + "=" + value + " / 缺少 " + removed + " / " + actual);
                    }
                    if (!"99".equals(value)) {
                        observed.add(route + " " + value + " " + actual);
                    }
                    tested++;
                }
            }
        }
        observed.add("组合筛选 " + tested + " / 反例 " + counterexamples);
        assertThat(String.join("\n", observed) + "\n").isEqualTo("""
            /api/decisions GOAL 400 application/problem+json VALIDATION_FAILED targetId
            /api/decisions MILESTONE 400 application/problem+json VALIDATION_FAILED targetId
            /api/decisions TASK 400 application/problem+json VALIDATION_FAILED targetId
            /api/decisions RULE 400 application/problem+json VALIDATION_FAILED targetId
            /api/decisions 1 400 application/problem+json VALIDATION_FAILED targetType
            /api/decisions 42 400 application/problem+json VALIDATION_FAILED targetType
            /api/pending-changes GOAL 400 application/problem+json VALIDATION_FAILED targetId
            /api/pending-changes MILESTONE 400 application/problem+json VALIDATION_FAILED targetId
            /api/pending-changes TASK 400 application/problem+json VALIDATION_FAILED targetId
            /api/pending-changes RULE 400 application/problem+json VALIDATION_FAILED targetId
            /api/pending-changes 1 400 application/problem+json VALIDATION_FAILED targetType
            /api/pending-changes 42 400 application/problem+json VALIDATION_FAILED targetType
            组合筛选 14 / 反例 []
            """);
    }

    @Test
    void completionWriteRejectsFractionalVersionAndAllowsCorrectedRetry() throws Exception {
        String bearer = Files.readString(home.resolve("mcp-token")).strip();
        MvcResult created = send(post("/api/goals").header("Authorization", "Bearer " + bearer)
            .contentType(MediaType.APPLICATION_JSON).content("""
                {"name":"确认版本校验目标","tasks":[{"clientRef":"task","name":"确认版本校验任务","attribution":{}}]}
                """));
        String id = body(created).path("data").path("idMappings").path(0).path("id").asString();
        send(get(HEALTH));
        String path = "/api/tasks/" + id + "/complete";
        String basis = body(send(post(path + "/preview").contentType(MediaType.APPLICATION_JSON)
            .content("{\"baseVersion\":0}"))).path("data").path("previewBasis").asString();
        List<String> observed = new ArrayList<>();
        List<String> versions = List.of("0.1", "0.5", "0.999", "1e-1", INITIAL_VERSION, "0.0", INITIAL_VERSION);
        for (String version : versions) {
            MvcResult result = send(post(path)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"baseVersion\":" + version + ",\"previewBasis\":\"" + basis + "\"}"));
            JsonNode body = body(result);
            observed.add(version + " " + result.getResponse().getStatus() + " " + body.path("code").asString()
                + " " + body.path("data").path("taskVersion").asString("-"));
        }
        assertThat(String.join("\n", observed)).isEqualTo("""
            0.1 400 MALFORMED_REQUEST -
            0.5 400 MALFORMED_REQUEST -
            0.999 400 MALFORMED_REQUEST -
            1e-1 400 MALFORMED_REQUEST -
            0 200 SUCCESS 1
            0.0 409 VERSION_CONFLICT -
            0 409 VERSION_CONFLICT -
            """.strip());
    }

    @Test
    void completionVersionDependsOnTheExactNumberAndKeepsOneWrite() throws Exception {
        send(get(HEALTH));
        List<String> counterexamples = new ArrayList<>();
        List<String> fractionalDigits = List.of("1", "2", "5", "9");
        int cases = 0;
        for (int baseVersion : List.of(0, 1)) {
            String task = createCompletionFixture(baseVersion);
            String path = task + "/complete";
            String basis = body(send(post(path + "/preview").contentType(MediaType.APPLICATION_JSON)
                .content("{\"baseVersion\":" + baseVersion + "}"))).at("/data/previewBasis").asString();

            for (String digit : fractionalDigits) {
                // 非零分子不能被 10 或 100 整除，两种字面量都带有小数部分。
                int hundredths = baseVersion * HUNDREDTHS + Integer.parseInt(digit);
                List<String> fractions = List.of(baseVersion + "." + digit, hundredths + "e-2");
                for (String literal : fractions) {
                    observeCompletionVersion(counterexamples, path, basis, literal, "400 MALFORMED_REQUEST -");
                    cases++;
                }
            }
            String integer = Integer.toString(baseVersion);
            List<String> exact =
                List.of(integer, integer + ".0", integer + ".00", (baseVersion * TENTHS) + "e-1", integer + "e0");
            for (String literal : exact) {
                String exactTask = createCompletionFixture(baseVersion);
                String exactPath = exactTask + "/complete";
                String exactBasis = body(send(post(exactPath + "/preview").contentType(MediaType.APPLICATION_JSON)
                    .content("{\"baseVersion\":" + baseVersion + "}"))).at("/data/previewBasis").asString();
                observeCompletionVersion(counterexamples, exactPath, exactBasis, literal,
                    "200 SUCCESS " + (baseVersion + 1));
                cases++;
                JsonNode current = body(send(get(exactTask))).at("/data/task");
                String actual = current.path("status").asString() + " " + current.path("version").asString();
                String expected = "COMPLETED " + (baseVersion + 1);
                if (!expected.equals(actual)) {
                    counterexamples.add(literal + " / 最后任务状态 " + actual + " / 预期 " + expected);
                }
            }
        }
        assertThat("确认请求 " + cases + " / 反例 " + counterexamples).isEqualTo("确认请求 26 / 反例 []");
    }

    private String createCompletionFixture(int baseVersion) throws Exception {

        String bearer = Files.readString(home.resolve("mcp-token")).strip();
        MvcResult created = send(post("/api/goals").header("Authorization", "Bearer " + bearer)
            .contentType(MediaType.APPLICATION_JSON).content("""
                {"name":"版本校验","tasks":[{"clientRef":"target","name":"版本字面量 %d","attribution":{}}]}
                """.formatted(baseVersion)));
        String task = "/api/tasks/" + body(created).at("/data/idMappings/0/id").asString();
        if (baseVersion != 0) {
            MvcResult updated = send(patch(task + "/details")
                .contentType(MediaType.APPLICATION_JSON).content("{\"baseVersion\":0,\"name\":\"提升版本\"}"));
            if (updated.getResponse().getStatus() != HttpStatus.OK.value()) {
                throw new IllegalStateException("无法生成非零任务版本：" + body(updated));
            }
        }
        return task;
    }

    private void observeCompletionVersion(List<String> counterexamples, String path, String basis,
        String literal, String expected) throws Exception {
        MvcResult response = send(post(path).contentType(MediaType.APPLICATION_JSON)
            .content("{\"baseVersion\":" + literal + ",\"previewBasis\":\"" + basis + "\"}"));
        JsonNode outcome = body(response);
        String actual = response.getResponse().getStatus() + " " + outcome.path("code").asString() + " "
            + outcome.at("/data/taskVersion").asString("-");
        if (!expected.equals(actual)) {
            counterexamples.add(literal + " / " + actual + " / 预期 " + expected);
        }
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
