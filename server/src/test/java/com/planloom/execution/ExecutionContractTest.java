package com.planloom.execution;

import com.atlassian.oai.validator.OpenApiInteractionValidator;
import com.atlassian.oai.validator.report.LevelResolver;
import com.atlassian.oai.validator.report.ValidationReport;
import com.planloom.SqlObservation;
import jakarta.servlet.http.Cookie;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static com.atlassian.oai.validator.mockmvc.OpenApiValidationMatchers.openApi;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@Import(SqlObservation.class)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class ExecutionContractTest {
    private static final String HOST = "127.0.0.1:18094";
    private static final String DAY = "/api/days/2026-11-19";
    private static final String ACTIVITY = "/api/unplanned-activities/";
    private static final String SEGMENT = "/api/execution-segments/";
    private static final String ZERO = """
            {"baseVersion":0}
            """;
    private OpenApiInteractionValidator validator;

    @TempDir
    static Path isolated;
    private static Path home;
    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    private Cookie csrf;
    @Autowired
    private SqlObservation queries;

    @DynamicPropertySource
    static void configure(DynamicPropertyRegistry properties) throws Exception {
        home = Files.createTempDirectory(isolated, "app-");
        Files.writeString(home.resolve("config.json"), "{\"port\":18094}");
        clock("12:00:00");
        properties.add("PLANLOOM_HOME", home::toString);
    }

    @Test
    void timerSwitchAndActivityRestore() throws Exception {
        validator = OpenApiInteractionValidator
                .createForSpecificationUrl(new ClassPathResource("openapi.yaml").getURL().toExternalForm())
                .withLevelResolver(LevelResolver.create().withLevel("validation.request", ValidationReport.Level.IGNORE).build())
                .build();
        initializeWorkspace("UTC");
        String tag = firstTag();
        String alphaBody = activityInput("甲", tag, "");
        Reply alpha = send(post(DAY + "/unplanned-activities"), DAY + "/unplanned-activities", "alpha", alphaBody);
        String alphaId = alpha.body().path("data").path("unplannedActivityId").asString();
        String single = measureActivities();
        String betaBody = activityInput("乙", tag, ",\"timeRange\":" + range("10:00", "10:30"));
        Reply beta = send(post(DAY + "/unplanned-activities"), DAY + "/unplanned-activities", "beta", betaBody);
        assertThat(single + " -> " + measureActivities()).isEqualTo("1/2/1 -> 2/2/1");
        JsonNode betaData = beta.body().path("data");
        String betaId = betaData.path("unplannedActivityId").asString();
        String earlier = betaData.path("segments").path(0).path("segmentId").asString();

        clock("12:00:37");
        Reply started = send(post(ACTIVITY + alphaId + "/timer"), ACTIVITY + alphaId + "/timer", "start", ZERO);
        Reply startReplay = send(post(ACTIVITY + alphaId + "/timer"), ACTIVITY + alphaId + "/timer", "start", ZERO);
        String alphaTimer = started.body().path("data").path("segmentId").asString();
        Reply refused = send(post(ACTIVITY + betaId + "/timer"), ACTIVITY + betaId + "/timer", "stale-switch",
                "{\"baseVersion\":0,\"stopRunningSegmentId\":\"" + earlier + "\"}");
        Reply wrongTarget = send(post(ACTIVITY + "1/timer"), ACTIVITY + "1/timer", "missing-switch",
                "{\"baseVersion\":0,\"stopRunningSegmentId\":\"" + alphaTimer + "\"}");
        JsonNode current = day().path("runningTimer");
        clock("13:00:00");
        String betaTimerPath = ACTIVITY + betaId + "/timer";
        String switchBody = "{\"baseVersion\":0,\"stopRunningSegmentId\":\"" + alphaTimer + "\"}";
        executeOnIsolatedDatabase("""
                CREATE TRIGGER test_reject_new_timer BEFORE INSERT ON execution_segment
                WHEN NEW.unplanned_activity_id = %s AND NEW.ended_at IS NULL
                BEGIN SELECT RAISE(ABORT, 'SEGMENT_OVERLAP'); END
                """.formatted(Long.parseLong(betaId)));
        Reply switchRolledBack = send(post(betaTimerPath), betaTimerPath, "switch", switchBody);
        JsonNode afterSwitchFailure = day();
        executeOnIsolatedDatabase("DROP TRIGGER test_reject_new_timer");
        Reply switched = send(post(betaTimerPath), betaTimerPath, "switch", switchBody);
        String betaTimer = switched.body().path("data").path("segmentId").asString();

        clock("14:00:00");
        Reply stopped = send(post(SEGMENT + betaTimer + "/stop"), SEGMENT + betaTimer + "/stop", "stop", ZERO);
        JsonNode alphaAfter = findActivity(day(), alphaId);
        String alphaSegmentPath = SEGMENT + alphaTimer;
        Reply shortened = send(patch(alphaSegmentPath), alphaSegmentPath, "shorten", """
                {"baseVersion":1,"timeRange":{
                  "start":{"local":"2026-11-19T12:00"},"end":{"local":"2026-11-19T12:59"}
                }}
                """);
        Reply independentlyVoided = send(post(SEGMENT + earlier + "/void"), SEGMENT + earlier + "/void", "self-void", ZERO);
        Reply activityVoided = send(post(ACTIVITY + betaId + "/void"), ACTIVITY + betaId + "/void", "activity-void", ZERO);

        String conflictingBody = activityInput("丙", tag, ",\"timeRange\":" + range("13:00", "13:30"));
        Reply conflictActivity = send(post(DAY + "/unplanned-activities"), DAY + "/unplanned-activities", "conflict", conflictingBody);
        String conflictSegment = conflictActivity.body().path("data").path("segments").path(0).path("segmentId").asString();
        Reply restoreFailed = send(post(ACTIVITY + betaId + "/restore"), ACTIVITY + betaId + "/restore", "restore-collision",
                "{\"baseVersion\":1}");
        JsonNode afterFailure = findActivity(day(), betaId);
        send(post(SEGMENT + conflictSegment + "/void"), SEGMENT + conflictSegment + "/void", "remove-conflict", ZERO);
        executeOnIsolatedDatabase("""
                CREATE TRIGGER test_reject_segment_restore BEFORE UPDATE OF voided_at ON execution_segment
                WHEN OLD.id = %s AND NEW.voided_at IS NULL
                BEGIN SELECT RAISE(ABORT, 'SEGMENT_OVERLAP'); END
                """.formatted(Long.parseLong(betaTimer)));
        String restorePath = ACTIVITY + betaId + "/restore";
        Reply restoreRolledBack = send(post(restorePath), restorePath, "restored", "{\"baseVersion\":1}");
        JsonNode afterRestoreFailure = findActivity(day(), betaId);
        executeOnIsolatedDatabase("DROP TRIGGER test_reject_segment_restore");
        Reply restored = send(post(restorePath), restorePath, "restored", "{\"baseVersion\":1}");

        List<Integer> concurrentStatuses;
        try (ExecutorService workers = Executors.newVirtualThreadPerTaskExecutor()) {
            CountDownLatch ready = new CountDownLatch(1);
            Future<Integer> first = workers.submit(() -> {
                ready.await();
                return send(post(ACTIVITY + alphaId + "/timer"), ACTIVITY + alphaId + "/timer", "concurrent-a", ZERO).status();
            });
            Future<Integer> second = workers.submit(() -> {
                ready.await();
                return send(post(ACTIVITY + betaId + "/timer"), ACTIVITY + betaId + "/timer", "concurrent-b",
                        "{\"baseVersion\":2}").status();
            });
            ready.countDown();
            concurrentStatuses = List.of(first.get(), second.get()).stream().sorted().toList();
        }

        String alphaPath = ACTIVITY + alphaId;
        Reply noted = send(patch(alphaPath), alphaPath, "note", """
                {"baseVersion":0,"note":"下次记录"}
                """);
        Reply staleNote = send(patch(alphaPath), alphaPath, "note-conflict", """
                {"baseVersion":0,"note":"其他内容"}
                """);
        Reply noteVoided = send(post(alphaPath + "/note/void"), alphaPath + "/note/void", "note-void",
                "{\"baseVersion\":1}");
        Reply noteEditWhileVoid = send(patch(alphaPath), alphaPath, "voided-note", """
                {"baseVersion":2,"note":"不允许绕过作废"}
                """);
        Reply noteRestored = send(post(alphaPath + "/note/restore"), alphaPath + "/note/restore", "note-restored",
                "{\"baseVersion\":2}");
        Reply noteCleared = send(patch(alphaPath), alphaPath, "note-cleared", """
                {"baseVersion":3,"note":null}
                """);
        JsonNode conflictField = staleNote.body().path("versionConflict").path("fields").path(0);

        String pastActivities = "/api/days/2026-11-18/unplanned-activities";
        String crossMidnight = """
                {"start":{"local":"2026-11-18T23:45"},"end":{"local":"2026-11-19T04:15"}}
                """;
        Reply past = send(post(pastActivities), pastActivities, "cross-midnight",
                activityInput("跨日补录", tag, ",\"timeRange\":" + crossMidnight));
        JsonNode pastData = past.body().path("data");
        String pastSegment = SEGMENT + pastData.path("segments").path(0).path("segmentId").asString();
        Reply corrected = send(patch(pastSegment), pastSegment, "corrected", """
                {"baseVersion":0,"timeRange":{
                  "start":{"local":"2026-11-18T23:45"},"end":{"local":"2026-11-19T04:30"}
                }}
                """);
        Reply invalidStart = send(patch(pastSegment), pastSegment, "invalid-start", """
                {"baseVersion":1,"timeRange":{
                  "start":{"local":"2026-11-19T04:00"},"end":{"local":"2026-11-19T04:30"}
                }}
                """);
        JsonNode pastDay = request(get("/api/days/2026-11-18"), "/api/days/2026-11-18").body().path("data");
        JsonNode correctedActivity = findActivity(pastDay, pastData.path("unplannedActivityId").asString());

        LinkedHashMap<String, Object> projection = new LinkedHashMap<>();
        projection.put("activities", List.of(alpha.status(), beta.status(), conflictActivity.status()));
        projection.put("start", List.of(started.status(), startReplay.status(),
                startReplay.body().path("data").path("segmentId").asString().equals(alphaTimer)));
        projection.put("rejectedSwitch", List.of(refused.status(), refused.body().path("code").asString(),
                current.path("segmentId").asString().equals(alphaTimer)));
        projection.put("missingTarget", List.of(wrongTarget.status(), wrongTarget.body().path("code").asString()));
        JsonNode unchangedRunning = afterSwitchFailure.path("runningTimer");
        projection.put("switchStorageRollback", List.of(switchRolledBack.status(), switchRolledBack.body().path("code").asString(),
                unchangedRunning.path("segmentId").asString().equals(alphaTimer), unchangedRunning.path("version").asLong(),
                findActivity(afterSwitchFailure, betaId).path("segments").size()));
        projection.put("successfulSwitch", List.of(switched.status(), stopped.status(),
                alphaAfter.path("segments").path(0).path("endedAt").asString().equals(switched.body().path("data").path("startedAt").asString()),
                alphaAfter.path("actualSeconds").asInt()));
        projection.put("preciseEndpoint", List.of(shortened.status(),
                shortened.body().path("data").path("startedAt").asString(),
                shortened.body().path("data").path("endedAt").asString()));
        projection.put("void", List.of(independentlyVoided.status(), activityVoided.status(),
                sources(activityVoided.body().path("data"))));
        projection.put("failedRestore", List.of(restoreFailed.status(), restoreFailed.body().path("code").asString(),
                restoreFailed.body().path("segmentConflicts").path(0).path("ownerName").asString(),
                sources(afterFailure), afterFailure.path("voided").asBoolean()));
        projection.put("restoreStorageRollback", List.of(restoreRolledBack.status(), restoreRolledBack.body().path("code").asString(),
                afterRestoreFailure.path("version").asLong(), afterRestoreFailure.path("voided").asBoolean(),
                sources(afterRestoreFailure)));
        projection.put("restored", List.of(restored.status(), sources(restored.body().path("data")),
                restored.body().path("data").path("actualSeconds").asInt()));

        projection.put("concurrentStarts", concurrentStatuses);
        projection.put("noteWrites", List.of(noted.status(), staleNote.status(), noteVoided.status(),
                noteEditWhileVoid.status(), noteRestored.status(), noteCleared.status()));
        projection.put("noteConflict", List.of(conflictField.path("field").asString(),
                conflictField.path("currentValue").path("text").asString(),
                conflictField.path("proposedValue").path("text").asString(),
                conflictField.path("lastChange").path("channel").asString(),
                conflictField.path("lastChange").path("changedAt").asString()));
        projection.put("noteVoidRestoreClear", List.of(
                noteVoided.body().path("data").path("note").path("voided").asBoolean(),
                noteRestored.body().path("data").path("note").path("voided").asBoolean(),
                noteCleared.body().path("data").path("note").isMissingNode()));
        projection.put("runningAfterConcurrentStarts", day().path("runningTimer").path("state").asString());
        projection.put("crossMidnight", List.of(past.status(), pastData.path("businessDate").asString(),
                pastData.path("actualSeconds").asInt(), corrected.status(), correctedActivity.path("actualSeconds").asInt(),
                invalidStart.status(), invalidStart.body().path("code").asString()));

        assertThat(json.readTree(json.writeValueAsString(projection))).isEqualTo(json.readTree("""
                {
                  "activities":[201,201,201],
                  "start":[201,201,true],
                  "rejectedSwitch":[409,"RUNNING_TIMER_CHANGED",true],
                  "missingTarget":[404,"NOT_FOUND"],
                  "switchStorageRollback":[409,"SEGMENT_OVERLAP",true,0,1],
                  "successfulSwitch":[201,200,true,3563],
                  "preciseEndpoint":[200,"2026-11-19T12:00:37Z","2026-11-19T12:59:00Z"],
                  "void":[200,200,["SELF","ACTIVITY"]],
                  "failedRestore":[409,"SEGMENT_OVERLAP","丙",["SELF","ACTIVITY"],true],
                  "restoreStorageRollback":[409,"SEGMENT_OVERLAP",1,true,["SELF","ACTIVITY"]],
                  "restored":[200,["SELF","ACTIVE"],3600],
                  "concurrentStarts":[201,409],
                  "noteWrites":[200,409,200,409,200,200],
                  "noteConflict":["note","下次记录","其他内容","WEB","2026-11-19T14:00:00Z"],
                  "noteVoidRestoreClear":[true,false,true],
                  "runningAfterConcurrentStarts":"RUNNING",
                  "crossMidnight":[201,"2026-11-18",16200,200,17100,422,"START_OUTSIDE_BUSINESS_DATE"]
                }
                """));
    }

    @Test
    void localTimeResolutionDistinguishesBothSidesOfDstOverlap() throws Exception {
        validator = OpenApiInteractionValidator
                .createForSpecificationUrl(new ClassPathResource("openapi.yaml").getURL().toExternalForm())
                .withLevelResolver(LevelResolver.create().withLevel("validation.request", ValidationReport.Level.IGNORE).build())
                .build();
        initializeWorkspace("America/New_York");
        String tag = firstTag();
        String fallDay = "/api/days/2026-10-31/unplanned-activities";
        String springDay = "/api/days/2026-03-07/unplanned-activities";
        Reply earlier = send(post(fallDay), fallDay, "earlier", activityInput("较早偏移", tag, """
                ,"timeRange":{"start":{"local":"2026-11-01T01:20"},"end":{"local":"2026-11-01T01:40"}}
                """));
        Reply later = send(post(fallDay), fallDay, "later", activityInput("较晚偏移", tag, """
                ,"timeRange":{"start":{"local":"2026-11-01T01:20","offsetMinutes":-300},
                              "end":{"local":"2026-11-01T01:40","offsetMinutes":-300}}
                """));
        Reply incorrect = send(post(fallDay), fallDay, "incorrect", activityInput("无效偏移", tag, """
                ,"timeRange":{"start":{"local":"2026-11-01T01:20","offsetMinutes":-360},"end":{"local":"2026-11-01T01:40"}}
                """));
        Reply gap = send(post(springDay), springDay, "gap", activityInput("夏令时缺口", tag, """
                ,"timeRange":{"start":{"local":"2026-03-08T02:20"},"end":{"local":"2026-03-08T03:00"}}
                """));
        String aggregatePath = "/api/days/2026-10-31";
        JsonNode aggregate = request(get(aggregatePath), aggregatePath).body().path("data").path("unplannedActivities");
        JsonNode earlierSegment = earlier.body().path("data").path("segments").path(0);
        JsonNode laterSegment = later.body().path("data").path("segments").path(0);
        List<Object> projection = List.of(
                List.of(earlier.status(), earlierSegment.path("startedAt").asString(), earlierSegment.path("endedAt").asString()),
                List.of(later.status(), laterSegment.path("startedAt").asString(), laterSegment.path("endedAt").asString()),
                List.of(incorrect.status(), incorrect.body().path("code").asString()),
                List.of(gap.status(), gap.body().path("code").asString()),
                aggregate.size());
        assertThat(json.readTree(json.writeValueAsString(projection))).isEqualTo(json.readTree("""
                [[201,"2026-11-01T05:20:00Z","2026-11-01T05:40:00Z"],
                 [201,"2026-11-01T06:20:00Z","2026-11-01T06:40:00Z"],
                 [422,"INVALID_LOCAL_TIME"],
                 [422,"INVALID_LOCAL_TIME"],
                 2]
                """));
    }

    private String firstTag() throws Exception {
        String path = "/api/activity-tags";
        return request(get(path), path).body().path("data").path("items").path(0).path("activityTagId").asString();
    }

    private static void executeOnIsolatedDatabase(String sql) throws Exception {
        Path database = home.resolve("workspace").resolve("planloom.db");
        if (!Files.isRegularFile(database)) {
            throw new IllegalStateException("测试规划空间数据库不存在");
        }
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database);
             Statement statement = connection.createStatement()) {
            statement.executeUpdate(sql);
        }
    }

    private void initializeWorkspace(String zone) throws Exception {
        MvcResult begin = mvc.perform(get("/api/setup").servletPath("/api/setup").header("Host", HOST)
                .header("Origin", "http://" + HOST)).andReturn();
        csrf = begin.getResponse().getCookie("XSRF-TOKEN");
        if (csrf == null) {
            throw new IllegalStateException("初始化页面没有发放 CSRF Cookie");
        }
        Path workspace = Files.createDirectory(home.resolve("workspace"));
        String payload = json.writeValueAsString(Map.of("name", "执行测试", "location", workspace.toString(),
                "zoneId", zone, "boundaryTime", "04:00"));
        Reply started = send(post("/api/setup"), "/api/setup", "setup", payload);
        if (started.status() != 200) {
            throw new IllegalStateException("初始化请求失败 " + started.body());
        }
        long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (System.nanoTime() < deadline) {
            String state = request(get("/api/setup"), "/api/setup").body().path("data").path("status").asString();
            if (state.equals("COMPLETED")) {
                return;
            }
            Thread.sleep(25);
        }
        throw new IllegalStateException("隔离规划空间初始化超时");
    }

    private String measureActivities() throws Exception {
        SqlObservation.Sample<JsonNode> sample = queries.measure(this::day,
                sql -> sql.contains("unplanned_activity_id in") || sql.contains("from unplanned_activity "));
        return sample.response().path("unplannedActivities").size() + "/" + sample.statements() + "/" + sample.connections();
    }

    private JsonNode day() throws Exception {
        return request(get(DAY), DAY).body().path("data");
    }

    private static JsonNode findActivity(JsonNode day, String id) {
        for (JsonNode activity : day.path("unplannedActivities")) {
            if (activity.path("unplannedActivityId").asString().equals(id)) {
                return activity;
            }
        }
        throw new IllegalStateException("日计划缺少已记录的计划外活动");
    }

    private static List<String> sources(JsonNode activity) {
        ArrayList<String> sources = new ArrayList<>();
        for (JsonNode segment : activity.path("segments")) {
            sources.add(segment.path("voidSource").asString("ACTIVE"));
        }
        return sources;
    }

    private static String activityInput(String name, String tag, String additional) {
        return "{\"name\":\"" + name + "\",\"activityTagId\":\"" + tag + "\"" + additional + "}";
    }

    private static String range(String start, String end) {
        return """
                {"start":{"local":"2026-11-19T%s"},"end":{"local":"2026-11-19T%s"}}
                """.formatted(start, end);
    }

    private static void clock(String time) throws Exception {
        Files.writeString(home.resolve("test-clock.json"),
                "{\"mode\":\"FIXED\",\"instant\":\"2026-11-19T" + time + "Z\"}");
    }

    private Reply send(MockHttpServletRequestBuilder builder, String path, String key, String payload) throws Exception {
        return request(builder.contentType(MediaType.APPLICATION_JSON).content(payload)
                .header("Idempotency-Key", key).header("X-XSRF-TOKEN", csrf.getValue()).cookie(csrf), path);
    }

    private Reply request(MockHttpServletRequestBuilder builder, String path) throws Exception {
        MvcResult result = mvc.perform(builder.servletPath(path).header("Host", HOST).header("Origin", "http://" + HOST))
                .andReturn();
        result.getRequest().setPathInfo(path);
        openApi().isValid(validator).match(result);
        MockHttpServletResponse response = result.getResponse();
        return new Reply(response.getStatus(), json.readTree(response.getContentAsByteArray()));
    }

    private record Reply(int status, JsonNode body) {}
}
