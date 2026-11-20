package com.planloom.dayplan;

import com.atlassian.oai.validator.OpenApiInteractionValidator;
import com.atlassian.oai.validator.report.LevelResolver;
import com.atlassian.oai.validator.report.ValidationReport;
import jakarta.servlet.http.Cookie;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.DriverManager;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.time.Duration;
import java.sql.Connection;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;
import org.apache.ibatis.executor.statement.StatementHandler;
import org.apache.ibatis.plugin.Interceptor;
import org.apache.ibatis.plugin.Intercepts;
import org.apache.ibatis.plugin.Invocation;
import org.apache.ibatis.plugin.Signature;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.core.env.Environment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static com.atlassian.oai.validator.mockmvc.OpenApiValidationMatchers.openApi;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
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
    @Autowired Environment environment;
    private Cookie csrf;
    private String bearer;
    private OpenApiInteractionValidator validator;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        Path caseHome = Files.createTempDirectory(home, "dayplan-");
        Files.writeString(caseHome.resolve("config.json"), "{\"port\":18095}");
        clock(caseHome, "2026-11-19T12:00:00Z");
        properties.add("PLANLOOM_HOME", caseHome::toString);
    }

    @BeforeEach
    void initializeContract() throws Exception {
        validator = OpenApiInteractionValidator.createForSpecificationUrl(
                new ClassPathResource("openapi.yaml").getURL().toExternalForm())
                .withLevelResolver(LevelResolver.create().withLevel("validation.request", ValidationReport.Level.IGNORE).build())
                .build();
        initialize();
    }

    @Test
    void staleDraftIdentityDoesNotAffectNewDraftAndPublishProducesVersionHistory() throws Exception {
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

        clock(caseHome(), "2026-11-21T12:00:00Z");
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

    @Test
    void failedPublishRollsBackAndConcurrentSameKeyCommitsOnlyOnce() throws Exception {
        String tag = enableAndConfigure();
        String draftId = lifeDraft(tag).path("draftId").asString();
        String publishPath = "/api/drafts/" + draftId + "/publish";
        String input = "{\"baseDraftVersion\":0}";

        String freeTag = tagId("FREE");
        var exception = write(post("/api/schedule/exceptions"), "replace-effective-schedule", """
                {"businessDate":"2026-11-20","slots":[{"start":null,"end":null,
                  "activityTagId":"%s","fixedOccupied":false}]}
                """.formatted(freeTag), false).data();
        var guard = write(post(publishPath), "schedule-conflict", input, false);
        var initialFacts = publishFacts();
        String exceptionPath = "/api/schedule/exceptions/" + exception.path("exceptionId").asString();
        send(delete(exceptionPath).param("baseVersion", exception.path("version").asString())
                .header("Idempotency-Key", "restore-effective-schedule").cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()));

        Reply failed;
        try (var connection = workspaceConnection(); var statement = connection.createStatement()) {
            statement.execute("""
                    CREATE TRIGGER test_abort_publish BEFORE INSERT ON plan_version_item
                    BEGIN SELECT RAISE(ABORT, 'TEST_ABORT_PUBLISH'); END
                    """);
            try {
                failed = write(post(publishPath), "publish", input, false);
            } finally {
                statement.execute("DROP TRIGGER test_abort_publish");
            }
        }
        var draftAfterFailure = read(get(DRAFT)).data();
        List<Long> failedRows = publishFacts();

        List<Reply> concurrent;
        var start = new CyclicBarrier(2);
        try (var threads = Executors.newFixedThreadPool(2)) {
            var first = threads.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                return write(post(publishPath), "publish", input, false);
            });
            var second = threads.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                return write(post(publishPath), "publish", input, false);
            });
            concurrent = List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS));
        }

        var history = read(get(DAY + "/draft-revisions")).data().path("items").path(0);
        assertThat(String.join("\n",
                "latest schedule: " + guard.status() + "/" + guard.body().path("code").asString() + " rows=" + initialFacts,
                "failed: " + failed.status() + "/" + failed.body().path("code").asString(),
                "active after failure: " + draftId.equals(draftAfterFailure.path("draftId").asString())
                        + "/" + draftAfterFailure.path("draftVersion").asInt(),
                "publication rows after failure: " + failedRows,
                "concurrent: " + concurrent.stream().map(Reply::status).toList()
                        + " versions=" + concurrent.stream().map(reply -> reply.data().path("versionNo").asInt()).toList(),
                "publication rows after retry: " + publishFacts(),
                "draft status: " + history.path("draft").path("status").asString()) + "\n").isEqualTo("""
                latest schedule: 409/SCHEDULING_CONFLICTS_UNRESOLVED rows=[0, 0, 0, 0, 0, 0]
                failed: 500/INTERNAL_ERROR
                active after failure: true/0
                publication rows after failure: [0, 0, 0, 0, 0, 0]
                concurrent: [201, 201] versions=[1, 1]
                publication rows after retry: [1, 1, 1, 1, 1, 1]
                draft status: PUBLISHED
                """);
    }

    @Test
    void lifeTitleSurvivesScheduleRenameAndVersionHistoryRetainsRemovedItem() throws Exception {
        String tag = enableAndConfigure();
        var draft = lifeDraft(tag);
        String draftId = draft.path("draftId").asString();
        String item = draft.path("items").path(0).path("planItemId").asString();
        String itemPath = "/api/plan-items/" + item;
        write(post("/api/drafts/" + draftId + "/publish"), "publish", "{\"baseDraftVersion\":0}", false);

        var renamed = write(post("/api/schedule/exceptions"), "rename-schedule", """
                {"businessDate":"2026-11-20","slots":[{"start":null,"end":null,
                 "activityTagId":"%s","activityName":"例外新名称","fixedOccupied":false}]}
                """.formatted(tag), false);
        var newItem = write(post(DAY + "/plan-items"), "new-plan-item", """
                {"basePlanVersion":0,"kind":"LIFE","activityTagId":"%s","timeRange":%s}
                """.formatted(tag, range("08:00", "09:00")), false);
        var moved = write(patch(itemPath), "move-original", """
                {"basePlanVersion":0,"timeRange":%s}
                """.formatted(range("11:00", "12:00")), false);

        var note = write(patch(itemPath + "/execution"), "execution-note",
                "{\"baseVersion\":0,\"note\":\"保留原记录\"}", false);
        var refused = send(delete(itemPath).param("basePlanVersion", "2")
                .header("Idempotency-Key", "refused-remove").cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()));
        var voided = write(post(itemPath + "/execution/note/void"), "void-note", "{\"baseVersion\":1}", false);
        var removed = send(delete(itemPath).param("basePlanVersion", "2")
                .header("Idempotency-Key", "allowed-remove").cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()));
        var history = read(get(DAY + "/plan-versions")).data();
        var latest = history.path("items").path(0);
        var removedChange = latest.path("changes").path(0);
        var first = history.path("items").path(3);
        var current = read(get(DAY)).data();
        String retainedNote;
        try (var connection = workspaceConnection();
             var statement = connection.prepareStatement("""
                     SELECT e.note, e.note_voided_at FROM plan_item_execution e
                     JOIN plan_item i ON i.id = e.plan_item_id WHERE i.id = ?
                     """)) {
            statement.setLong(1, Long.parseLong(item));
            try (var rows = statement.executeQuery()) {
                retainedNote = rows.next() ? rows.getString(1) + "/" + (rows.getObject(2) != null) : "missing";
            }
        }

        var pageAnchors = new ArrayList<String>();
        var counts = new ArrayList<Integer>();
        String next = null;
        for (int number = 4; number > 0; number--) {
            var request = get(DAY + "/plan-versions").param("limit", "1");
            if (next != null) {
                request.param("before", next);
            }
            JsonNode page = read(request).data();
            JsonNode entry = page.path("items").path(0);
            pageAnchors.add(entry.path("versionNo").asInt() + ":"
                    + entry.path("changes").path(0).path("kind").asString(entry.path("origin").asString()));
            counts.add(page.path("total").asInt());
            next = page.path("nextCursor").asString(null);
        }
        assertThat(pageAnchors + " totals=" + counts + " finalCursor=" + next).isEqualTo(
                "[4:REMOVED, 3:MOVED, 2:ADDED, 1:PUBLISHED_FROM_DRAFT] totals=[4, 4, 4, 4] finalCursor=null");

        assertThat(String.join("\n",
                "schedule rename: " + renamed.status(),
                "new title: " + newItem.status() + "/" + newItem.data().path("title").asString(),
                "moved original: " + moved.status() + "/" + moved.data().path("title").asString(),
                "note: " + note.status() + " planVersion=" + note.data().path("planVersion").asInt(),
                "remove with facts: " + refused.status() + "/" + refused.body().path("executionFacts").path(0).asString(),
                "void then remove: " + voided.status() + "/" + removed.status() + " items=" + current.path("items").size(),
                "versions: " + history.path("total").asInt() + " latest=" + removedChange.path("kind").asString()
                        + "/" + removedChange.path("inCurrentPlan").asBoolean()
                        + " initial title=" + first.path("items").path(0).path("title").asString(),
                "retained execution: " + retainedNote) + "\n").isEqualTo("""
                schedule rename: 201
                new title: 201/例外新名称
                moved original: 200/生活时段
                note: 200 planVersion=2
                remove with facts: 409/NOTE
                void then remove: 200/200 items=1
                versions: 4 latest=REMOVED/false initial title=生活时段
                retained execution: 保留原记录/true
                """);
    }

    @Test
    void lifeExecutionPersistsAcrossBusinessDaysWithoutChangingPlanVersion() throws Exception {
        var draft = lifeDraft(enableAndConfigure());
        var published = write(post("/api/drafts/" + draft.path("draftId").asString() + "/publish"),
                "life-publish", "{\"baseDraftVersion\":0}", false);
        String itemId = read(get(DAY)).data().path("items").path(0).path("planItemId").asString();
        String item = "/api/plan-items/" + itemId;
        var futureNote = write(patch(item + "/execution"), "future-note",
                "{\"baseVersion\":0,\"note\":\"未来备注\"}", false);
        var illegalPatch = write(patch(item + "/execution"), "illegal-status-patch",
                "{\"baseVersion\":1,\"status\":\"COMPLETED\"}", false);
        var futureStatus = write(post(item + "/execution/status"), "future-status",
                "{\"baseVersion\":1,\"status\":\"COMPLETED\"}", false);
        var futureStart = write(post(item + "/timer"), "future-start", "{\"baseVersion\":1}", false);

        clock(caseHome(), "2026-11-20T10:00:00Z");
        var atStart = read(get(DAY)).data().path("items").path(0);
        var started = write(post(item + "/timer"), "life-start", "{\"baseVersion\":1}", false);
        String runningId = started.data().path("segmentId").asString();
        var inconsistent = write(post(item + "/execution/status"), "inconsistent",
                "{\"baseVersion\":2,\"status\":\"NOT_STARTED\"}", false);
        clock(caseHome(), "2026-11-20T10:01:00Z");
        var completionUnbound = write(post(item + "/execution/status"), "complete-unbound",
                "{\"baseVersion\":2,\"status\":\"COMPLETED\"}", false);
        var completed = write(post(item + "/execution/status"), "complete-bound", """
                {"baseVersion":2,"status":"COMPLETED","stopRunningSegmentId":"%s"}
                """.formatted(runningId), false);
        var mustResume = write(post(item + "/timer"), "no-resume", "{\"baseVersion\":3}", false);
        var resumed = write(post(item + "/timer"), "resume", "{\"baseVersion\":3,\"resumeExecution\":true}", false);
        String resumedId = resumed.data().path("segmentId").asString();

        clock(caseHome(), "2026-11-21T05:00:00Z");
        var nextDay = read(get("/api/days/2026-11-21")).data();
        var activePastItem = read(get(DAY)).data().path("items").path(0);
        var stopped = write(post("/api/execution-segments/" + resumedId + "/stop"), "late-stop", """
                {"baseVersion":0,"endedAt":{"local":"2026-11-20T10:10"}}
                """, false);
        var finalDay = read(get(DAY)).data();
        var execution = finalDay.path("items").path(0).path("execution");
        String previousSegment = "/api/execution-segments/" + runningId;
        String resumedSegment = "/api/execution-segments/" + resumedId;
        write(post(previousSegment + "/void"), "void-first", "{\"baseVersion\":1}", false);
        write(post(resumedSegment + "/void"), "void-resumed", "{\"baseVersion\":1}", false);
        var reset = write(post(item + "/execution/status"), "reset",
                "{\"baseVersion\":4,\"status\":\"NOT_STARTED\"}", false);
        var restored = write(post(resumedSegment + "/restore"), "restore-resumed", "{\"baseVersion\":2}", false);
        var restoredDay = read(get(DAY)).data();
        var afterRestore = restoredDay.path("items").path(0).path("execution");
        var expectation = new LinkedHashMap<String, Object>();
        expectation.put("published", published.status());
        expectation.put("futureNote", List.of(futureNote.status(), futureNote.data().path("execution").path("note").path("text").asString()));
        expectation.put("illegalPatch", List.of(illegalPatch.status(), illegalPatch.body().path("code").asString()));
        expectation.put("futureStatus", List.of(futureStatus.status(), futureStatus.body().path("code").asString()));
        expectation.put("futureStart", List.of(futureStart.status(), futureStart.body().path("code").asString()));
        expectation.put("atPlannedStart", List.of(atStart.path("execution").path("status").asString(), atStart.path("hints").path("reachedPlannedTime").asBoolean()));
        expectation.put("started", started.status());
        expectation.put("inconsistent", List.of(inconsistent.status(), inconsistent.body().path("code").asString()));
        expectation.put("completionUnbound", List.of(completionUnbound.status(), completionUnbound.body().path("code").asString()));
        expectation.put("completed", List.of(completed.status(), completed.data().path("execution").path("status").asString()));
        expectation.put("requiresResume", List.of(mustResume.status(), mustResume.body().path("code").asString()));
        expectation.put("resume", resumed.status());
        expectation.put("liveOverrun", List.of(activePastItem.path("hints").path("overPlannedDuration").asBoolean(),
                activePastItem.path("execution").path("actualSeconds").asInt()));
        expectation.put("crossDay", List.of(nextDay.path("runningTimer").path("segmentId").asString().equals(resumedId),
                nextDay.path("runningTimer").path("businessDate").asString(), stopped.status()));
        expectation.put("final", List.of(execution.path("status").asString(), execution.path("actualSeconds").asInt(),
                finalDay.path("formalPlan").path("versionNo").asInt(), finalDay.path("runningTimer").isMissingNode()));
        expectation.put("restoredAfterReset", List.of(reset.status(), restored.status(), afterRestore.path("status").asString(),
                afterRestore.path("version").asInt(), afterRestore.path("actualSeconds").asInt(),
                restoredDay.path("formalPlan").path("versionNo").asInt()));
        assertThat(json.readTree(json.writeValueAsString(expectation))).isEqualTo(json.readTree("""
                {
                  "published":201,
                  "futureNote":[200,"未来备注"],
                  "illegalPatch":[400,"VALIDATION_FAILED"],
                  "futureStatus":[422,"DATE_NOT_OPEN"],
                  "futureStart":[422,"START_OUTSIDE_BUSINESS_DATE"],
                  "atPlannedStart":["NOT_STARTED",true],
                  "started":201,
                  "inconsistent":[409,"EXECUTION_STATUS_INCONSISTENT"],
                  "completionUnbound":[409,"TIMER_RUNNING"],
                  "completed":[200,"COMPLETED"],
                  "requiresResume":[409,"EXECUTION_NOT_RESUMED"],
                  "resume":201,
                  "liveOverrun":[true,60],
                  "crossDay":[true,"2026-11-20",200],
                  "final":["IN_PROGRESS",600,1,true],
                  "restoredAfterReset":[200,200,"IN_PROGRESS",6,540,1]
                }
                """));
    }

    private String tagId(String builtinCode) throws Exception {
        for (var tag : read(get("/api/activity-tags")).data().path("items")) {
            if (builtinCode.equals(tag.path("builtinCode").asString())) {
                return tag.path("activityTagId").asString();
            }
        }
        throw new IllegalStateException("隔离规划空间没有所需的内置标签");
    }

    private JsonNode lifeDraft(String tag) throws Exception {
        return write(put(DRAFT), "life-draft", """
                {"draftId":null,"baseDraftVersion":null,"aiSummary":"安排","unscheduledTasks":[],
                 "items":[{"kind":"LIFE","activityTagId":"%s","timeRange":%s,"aiReason":"第一项"}]}
                """.formatted(tag, range("10:00", "11:00")), true).data();
    }

    private Connection workspaceConnection() throws Exception {
        return DriverManager.getConnection("jdbc:sqlite:" + caseHome().resolve("space/planloom.db"));
    }

    private List<Long> publishFacts() throws Exception {
        try (var connection = workspaceConnection();
             var statement = connection.createStatement();
             var result = statement.executeQuery("""
                     SELECT (SELECT count(*) FROM business_day WHERE published_at IS NOT NULL),
                            (SELECT count(*) FROM day_plan),
                            (SELECT count(*) FROM plan_version),
                            (SELECT count(*) FROM plan_item_execution),
                            (SELECT count(*) FROM operation_record WHERE operation_type = 'PUBLISH_DRAFT'),
                            (SELECT count(*) FROM idempotency_record WHERE idempotency_key = 'publish')
                     """)) {
            result.next();
            return List.of(result.getLong(1), result.getLong(2), result.getLong(3),
                    result.getLong(4), result.getLong(5), result.getLong(6));
        }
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
        bearer = Files.readString(caseHome().resolve("mcp-token")).strip();
        var workspace = Files.createDirectory(caseHome().resolve("space"));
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

    private Path caseHome() {
        return Path.of(environment.getRequiredProperty("PLANLOOM_HOME"));
    }

    private static void clock(Path path, String instant) throws Exception {
        Files.writeString(path.resolve("test-clock.json"), "{\"mode\":\"FIXED\",\"instant\":\"" + instant + "\"}");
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
