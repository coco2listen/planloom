package com.planloom.dayplan;

import com.atlassian.oai.validator.OpenApiInteractionValidator;
import com.atlassian.oai.validator.report.LevelResolver;
import com.atlassian.oai.validator.report.ValidationReport;
import jakarta.servlet.http.Cookie;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.sql.Connection;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;
import org.apache.ibatis.executor.statement.StatementHandler;
import org.apache.ibatis.plugin.Interceptor;
import org.apache.ibatis.plugin.Intercepts;
import org.apache.ibatis.plugin.Invocation;
import org.apache.ibatis.plugin.Signature;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static com.atlassian.oai.validator.mockmvc.OpenApiValidationMatchers.openApi;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DayPlanContractTest {
    private static final String HOST = "127.0.0.1:18095";
    private static final String SETUP = "/api/setup";
    private static final String DAY = "/api/days/2026-11-20";
    private static final String DRAFT = DAY + "/draft";
    private static final String AI_EMPTY = """
            {"draftId":null,"baseDraftVersion":null,"aiSummary":"安排","unscheduledTasks":[],"items":[]}
            """;

    @TempDir static Path home;
    @Autowired MockMvc mvc;
    @Autowired JsonMapper json;
    @Autowired QueryCounter queries;
    private Cookie csrf;
    private String bearer;
    private OpenApiInteractionValidator validator;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        Files.writeString(home.resolve("config.json"), "{\"port\":18095}");
        clock("2026-11-19T12:00:00Z");
        properties.add("PLANLOOM_HOME", home::toString);
    }

    @Test
    void staleDraftIdentityDoesNotAffectNewDraftAndPublishProducesVersionHistory() throws Exception {
        validator = OpenApiInteractionValidator.createForSpecificationUrl(
                new ClassPathResource("openapi.yaml").getURL().toExternalForm())
                .withLevelResolver(LevelResolver.create().withLevel("validation.request", ValidationReport.Level.IGNORE).build())
                .build();
        initialize();
        var observations = new ArrayList<String>();

        var emptyDraft = write(put(DRAFT), "initial", AI_EMPTY, true);
        String rejectedId = emptyDraft.data().path("draftId").asString();
        observations.add("initial draft: " + emptyDraft.status() + "/" + emptyDraft.data().path("draftVersion").asInt());
        var rejected = write(post("/api/drafts/" + rejectedId + "/reject"), "reject",
                "{\"baseDraftVersion\":0,\"reason\":\"请重新安排\"}", false);
        observations.add("reject: " + rejected.status() + "/" + rejected.data().path("status").asString());

        String tag = enableAndConfigure();
        String proposal = """
                {"draftId":null,"baseDraftVersion":null,"aiSummary":"安排","unscheduledTasks":[],
                 "items":[{"kind":"LIFE","activityTagId":"%s","timeRange":%s,"aiReason":"第一项"}]}
                """.formatted(tag, range("10:00", "11:00"));
        var created = write(put(DRAFT), "replacement", proposal, true);
        String activeId = created.data().path("draftId").asString();
        observations.add("new draft: " + created.status() + "/" + created.data().path("draftVersion").asInt());
        var stale = write(post("/api/drafts/" + rejectedId + "/publish"), "stale", "{\"baseDraftVersion\":0}", false);
        var details = stale.body().path("draftChanged");
        observations.add("stale publish: " + stale.status() + "/" + stale.body().path("code").asString()
                + " requested=" + rejectedId.equals(details.path("requestedDraftId").asString())
                + " active=" + activeId.equals(details.path("currentDraftId").asString()));
        var single = measureDraftRead();
        write(post("/api/drafts/" + activeId + "/items"), "append",
                "{\"baseDraftVersion\":0,\"kind\":\"LIFE\",\"activityTagId\":\"" + tag + "\",\"timeRange\":"
                        + range("08:00", "09:00") + "}", false);
        var multiple = measureDraftRead();
        observations.add("draft aggregate growth: " + single + " -> " + multiple);

        String draftItem = created.data().path("items").path(0).path("planItemId").asString();
        String draftItemPath = "/api/drafts/" + activeId + "/items/" + draftItem;
        var edited = write(patch(draftItemPath), "web-edit",
                "{\"baseDraftVersion\":0,\"timeRange\":" + range("10:15", "11:00") + "}", false);
        String aiEdit = """
                {"draftId":"%s","baseDraftVersion":2,"aiSummary":null,"unscheduledTasks":[],
                 "items":[{"planItemId":"%s","kind":"LIFE","activityTagId":"%s","timeRange":%s,"aiReason":null}]}
                """.formatted(activeId, draftItem, tag, range("10:30", "11:00"));
        var aiUpdated = write(put(DRAFT), "ai-update", aiEdit, true);
        var staleField = write(patch(draftItemPath), "web-conflict",
                "{\"baseDraftVersion\":2,\"timeRange\":" + range("10:15", "11:15") + "}", false);
        var diff = aiUpdated.data().path("items").path(0);
        observations.add("draft edits: " + edited.status() + "/" + aiUpdated.status() + "/" + staleField.status()
                + " diff=" + diff.path("changes").path(0).path("sources").path(0).asString()
                + " adjudication=" + diff.path("adjudications").path(0).path("outcome").asString()
                + " conflict source=" + staleField.body().path("versionConflict").path("fields").path(0)
                        .path("lastChange").path("channel").asString());
        var publishPath = "/api/drafts/" + activeId + "/publish";
        var published = write(post(publishPath), "publish", "{\"baseDraftVersion\":3}", false);
        var replayed = write(post(publishPath), "publish", "{\"baseDraftVersion\":3}", false);
        observations.add("published: " + published.status() + "/" + replayed.status()
                + " version=" + replayed.data().path("versionNo").asInt() + " items=" + replayed.data().path("itemCount").asInt());

        var plan = read(get(DAY)).data();
        var item = plan.path("items").path(0);
        String itemId = item.path("planItemId").asString();
        observations.add("published item: " + item.path("title").asString() + "/" + item.path("execution").path("status").asString());
        var itemPath = "/api/plan-items/" + itemId;
        var moved = write(patch(itemPath), "move", "{\"basePlanVersion\":0,\"timeRange\":" + range("11:00", "12:00") + "}", false);
        var noop = write(patch(itemPath), "noop", "{\"basePlanVersion\":1,\"timeRange\":" + range("11:00", "12:00") + "}", false);
        var conflict = write(patch(itemPath), "concurrent", "{\"basePlanVersion\":0,\"timeRange\":" + range("12:00", "13:00") + "}", false);
        var field = conflict.body().path("versionConflict").path("fields").path(0);
        observations.add("plan writes: " + moved.status() + "/" + noop.status() + "/" + conflict.status()
                + " field=" + field.path("field").asString() + "/" + field.path("lastChange").path("channel").asString());

        clock("2026-11-21T12:00:00Z");
        var frozen = write(patch(itemPath), "frozen", "{\"basePlanVersion\":1,\"timeRange\":" + range("12:00", "13:00") + "}", false);
        var versions = read(get(DAY + "/plan-versions")).data();
        var latest = versions.path("items").path(0);
        var first = versions.path("items").path(1);
        observations.add("frozen: " + frozen.status() + "/" + frozen.body().path("code").asString()
                + " total=" + versions.path("total").asInt() + " final=" + latest.path("isFinal").asBoolean()
                + " change=" + latest.path("changes").path(0).path("kind").asString()
                + " first=" + first.path("origin").asString());
        var history = read(get(DAY + "/draft-revisions")).data();
        observations.add("draft history: " + history.path("total").asInt() + " rejected="
                + history.path("items").path(1).path("draft").path("rejectedReason").asString());

        assertThat(String.join("\n", observations) + "\n").isEqualTo("""
                initial draft: 201/0
                reject: 200/REJECTED
                new draft: 201/0
                stale publish: 409/DRAFT_CHANGED requested=true active=true
                draft aggregate growth: items=1 queries=9 -> items=2 queries=9
                draft edits: 200/200/409 diff=AI adjudication=AI_CHANGED_WEB_EDIT conflict source=MCP
                published: 201/201 version=1 items=1
                published item: 生活时段/NOT_STARTED
                plan writes: 200/200/409 field=timeRange/WEB
                frozen: 409/PLAN_LAYER_FROZEN total=2 final=true change=MOVED first=PUBLISHED_FROM_DRAFT
                draft history: 2 rejected=请重新安排
                """);
    }

    private String measureDraftRead() throws Exception {
        queries.reset();
        var result = read(get(DRAFT));
        return "items=" + result.data().path("items").size() + " queries=" + queries.value();
    }

    private void initialize() throws Exception {
        var result = mvc.perform(get(SETUP).servletPath(SETUP).header("Host", HOST).header("Origin", "http://" + HOST))
                .andReturn();
        csrf = result.getResponse().getCookie("XSRF-TOKEN");
        bearer = Files.readString(home.resolve("mcp-token")).strip();
        var workspace = Files.createDirectory(home.resolve("space"));
        var setup = json.writeValueAsString(Map.of("name", "日计划联验", "location", workspace.toString(),
                "zoneId", "UTC", "boundaryTime", "04:00"));
        write(post(SETUP), "setup", setup, false);
        long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (System.nanoTime() < deadline) {
            if ("COMPLETED".equals(read(get(SETUP)).data().path("status").asString())) {
                return;
            }
            Thread.sleep(25);
        }
        throw new IllegalStateException("规划空间初始化超时");
    }

    private String enableAndConfigure() throws Exception {
        var tags = read(get("/api/activity-tags")).data().path("items");
        String tag = null;
        for (var candidate : tags) {
            if ("LIFE".equals(candidate.path("category").asString())) {
                tag = candidate.path("activityTagId").asString();
                break;
            }
        }
        if (tag == null) {
            throw new IllegalStateException("未找到生活活动标签");
        }
        write(patch("/api/activity-tags/" + tag), "enable", "{\"baseVersion\":0,\"includeInPlan\":true}", false);
        String id = tag;
        var slots = IntStream.rangeClosed(1, 7).mapToObj(weekday -> Map.of("weekday", weekday, "start", "04:00",
                "end", "04:00", "activityTagId", id, "activityName", "生活时段", "fixedOccupied", false)).toList();
        var template = json.createObjectNode().putNull("baseCurrentVersionId").putNull("basePendingVersionId")
                .putNull("basePendingVersion").put("effectiveFromDate", "2026-11-20");
        template.set("slots", json.valueToTree(slots));
        String templatePath = "/api/schedule/week-template";
        var preview = write(post(templatePath + "/preview"), "preview", json.writeValueAsString(template), false);
        template.put("previewBasis", preview.data().path("previewBasis").asString());
        write(put(templatePath), "template", json.writeValueAsString(template), false);
        return tag;
    }

    private Reply read(MockHttpServletRequestBuilder request) throws Exception {
        return send(request);
    }

    private Reply write(MockHttpServletRequestBuilder request, String key, String body, boolean mcp) throws Exception {
        request.header("Idempotency-Key", key).contentType(MediaType.APPLICATION_JSON).content(body);
        if (mcp) {
            request.header("Authorization", "Bearer " + bearer);
        } else {
            request.cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue());
        }
        return send(request);
    }

    private Reply send(MockHttpServletRequestBuilder request) throws Exception {
        var result = mvc.perform(request.header("Host", HOST).header("Origin", "http://" + HOST)
                .with(servlet -> {
                    servlet.setServletPath(servlet.getRequestURI());
                    return servlet;
                })).andExpect(openApi().isValid(validator)).andReturn();
        return new Reply(result.getResponse().getStatus(), json.readTree(result.getResponse().getContentAsByteArray()));
    }

    private static void clock(String instant) throws Exception {
        Files.writeString(home.resolve("test-clock.json"), "{\"mode\":\"FIXED\",\"instant\":\"" + instant + "\"}");
    }

    private static String range(String start, String end) {
        return """
                {"start":{"local":"2026-11-20T%s"},"end":{"local":"2026-11-20T%s"}}
                """.formatted(start, end);
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class QueryConfiguration {
        @Bean
        QueryCounter dayPlanQueryCounter() {
            return new QueryCounter();
        }
    }

    @Intercepts(@Signature(type = StatementHandler.class, method = "prepare",
            args = {Connection.class, Integer.class}))
    static class QueryCounter implements Interceptor {
        private final ThreadLocal<Integer> calls = ThreadLocal.withInitial(() -> 0);

        @Override
        public Object intercept(Invocation invocation) throws Throwable {
            calls.set(calls.get() + 1);
            return invocation.proceed();
        }

        void reset() { calls.remove(); }
        int value() { return calls.get(); }
    }

    private record Reply(int status, JsonNode body) {
        JsonNode data() { return body.path("data"); }
    }
}
