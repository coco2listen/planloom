package com.planloom.execution;

import com.planloom.SqlObservation;
import com.planloom.IsolatedWorkspace;
import jakarta.servlet.http.Cookie;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.Stream;
import java.util.stream.StreamSupport;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.sqlite.SQLiteConnection;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

/**
 * 通过 MockMvc 验证计时切换、计划外活动恢复及执行时段在夏令时重叠中的时间解析。
 *
 * @author silas
 * @since 2026-11-20
 */
@SpringBootTest
@Import(SqlObservation.class)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class ExecutionContractTest {
    /**
     * MockMvc 同源请求使用的 Host。
     */
    private static final String HOST = "127.0.0.1:18094";
    /**
     * 执行测试选定业务日期的日计划路径。
     */
    private static final String DAY = "/api/days/2026-11-19";
    /**
     * 拼接活动标识和操作的计划外活动路径前缀。
     */
    private static final String ACTIVITY = "/api/unplanned-activities/";
    /**
     * 拼接时段标识和操作的执行时段路径前缀。
     */
    private static final String SEGMENT = "/api/execution-segments/";
    /**
     * 包含初始编辑版本的操作请求体。
     */
    private static final String ZERO = """
        {"baseVersion":0}
        """;

    /**
     * 日计划聚合响应中计划外活动列表的字段。
     */
    private static final String UNPLANNED_ACTIVITIES = "unplannedActivities";
    /**
     * 计划外活动响应中时段列表的字段。
     */
    private static final String SEGMENTS = "segments";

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
        Files.writeString(home.resolve("test-clock.json"),
            "{\"mode\":\"FIXED\",\"instant\":\"2026-11-18T12:00:00Z\"}");
        properties.add("PLANLOOM_HOME", home::toString);
    }

    @Test
    void timerSwitchAndActivityRestore() throws Exception {
        clock("12:00:00");
        initializeWorkspace("UTC");
        String tag = firstTag();
        String alphaBody = activityInput("甲", tag, "");
        Reply alpha = send(post(DAY + "/unplanned-activities"), DAY + "/unplanned-activities", "alpha", alphaBody);
        String alphaId = alpha.body().path("data").path("unplannedActivityId").asString();
        String single = measureActivities();
        String betaBody = activityInput("乙", tag, ",\"timeRange\":" + range("10:00", "10:30"));
        Reply beta = send(post(DAY + "/unplanned-activities"), DAY + "/unplanned-activities", "beta", betaBody);
        assertThat(single + " -> " + measureActivities()).isEqualTo("1/3/1 -> 2/3/1");
        JsonNode betaData = beta.body().path("data");
        String betaId = betaData.path("unplannedActivityId").asString();
        String earlier = betaData.path(SEGMENTS).path(0).path("segmentId").asString();

        LinkedHashMap<String, Object> projection = new LinkedHashMap<>();
        String betaTimer = observeTimerSwitch(alphaId, betaId, earlier, projection);
        int conflictActivityStatus = observeActivityRestore(tag, betaId, earlier, betaTimer, projection);
        projection.putFirst("activities", List.of(alpha.status(), beta.status(), conflictActivityStatus));
        projection.put("concurrentStarts", concurrentStarts(alphaId, betaId));
        observeNoteChanges(alphaId, projection);
        List<Object> crossMidnight = observeCrossMidnightCorrection(tag);
        projection.put("runningAfterConcurrentStarts", day().path("runningTimer").path("state").asString());
        projection.put("crossMidnight", crossMidnight);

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
              "crossMidnight":[201,"2026-11-18",16200,200,17100,422,"START_OUTSIDE_BUSINESS_DATE","服务内部错误"]
            }
            """));
    }

    @Test
    void completionAndRollbackKeepRepetitionAndExecutionInOneImmediateTransaction() throws Exception {
        Files.writeString(home.resolve("test-clock.json"),
            "{\"mode\":\"FIXED\",\"instant\":\"2026-11-18T12:00:00Z\"}");
        initializeWorkspace("UTC");
        String task = createReviewTask();
        String item = publishTask(task.substring(task.lastIndexOf('/') + 1));
        String completion = completionInput(task, "/complete", "{\"baseVersion\":1}", 1);
        String execution = "/api/plan-items/" + item;
        Reply started = send(post(execution + "/timer"), execution + "/timer", "start", ZERO);
        String timer = started.body().path("data").path("segmentId").asString();
        clock("12:30:00");
        ObjectNode combo = json.createObjectNode().put("baseVersion", 1).put("taskBaseVersion", 1)
            .put("stopRunningSegmentId", timer)
            .put("taskPreviewBasis", json.readTree(completion).path("previewBasis").asString());

        executeOnIsolatedDatabase("""
            CREATE TRIGGER fail_sequence_open AFTER INSERT ON review_sequence
            BEGIN SELECT RAISE(ABORT, 'TEST_SEQUENCE_ERROR'); END
            """);
        List<Object> open = completionWrite(task + "/complete", "open", completion);
        Object directRollback = completionState(task);
        List<Object> combined = completionWrite(execution + "/execution/complete-with-task", "combined",
            json.writeValueAsString(combo));
        Object combinedRollback = completionState(task);
        executeOnIsolatedDatabase("DROP TRIGGER fail_sequence_open");

        List<Object> success = completionWrite(execution + "/execution/complete-with-task", "combined",
            json.writeValueAsString(combo));
        Object completed = completionState(task);
        String undo = completionInput(task, "/undo-completion", "{\"baseVersion\":2}", 2);
        executeOnIsolatedDatabase("""
            CREATE TRIGGER fail_sequence_void AFTER UPDATE OF status ON review_sequence
            BEGIN SELECT RAISE(ABORT, 'TEST_SEQUENCE_ERROR'); END
            """);
        List<Object> voided = completionWrite(task + "/undo-completion", "undo", undo);
        Object voidRollback = completionState(task);
        executeOnIsolatedDatabase("DROP TRIGGER fail_sequence_void");
        List<Object> undoSuccess = completionWrite(task + "/undo-completion", "undo", undo);

        Object projection = List.of(open, directRollback, combined, combinedRollback, success, completed,
            voided, voidRollback, undoSuccess, completionState(task));
        assertThat(json.readTree(json.writeValueAsString(projection))).isEqualTo(json.readTree(
            """
                [
                  [500, "INTERNAL_ERROR", 1, ["UPDATE/IMMEDIATE/false","INSERT/IMMEDIATE/false"]],
                  ["TODO",1,[],"IN_PROGRESS",1,"RUNNING"],
                  [500, "INTERNAL_ERROR", 1, ["UPDATE/IMMEDIATE/false","UPDATE/IMMEDIATE/false","UPDATE/IMMEDIATE/false","INSERT/IMMEDIATE/false"]],
                  ["TODO",1,[],"IN_PROGRESS",1,"RUNNING"],
                  [200, "SUCCESS", 1, ["UPDATE/IMMEDIATE/false","UPDATE/IMMEDIATE/false","UPDATE/IMMEDIATE/false","INSERT/IMMEDIATE/false"]],
                  ["COMPLETED",2,["ACTIVE"],"COMPLETED",2,"ENDED"],
                  [500, "INTERNAL_ERROR", 1, ["UPDATE/IMMEDIATE/false","UPDATE/IMMEDIATE/false"]],
                  ["COMPLETED",2,["ACTIVE"],"COMPLETED",2,"ENDED"],
                  [200, "SUCCESS", 1, ["UPDATE/IMMEDIATE/false","UPDATE/IMMEDIATE/false"]],
                  ["TODO",3,["VOIDED"],"COMPLETED",2,"ENDED"]
                ]
                """));
    }

    @ParameterizedTest(name = "计划日后 {0} 天执行 {1} 分钟")
    @MethodSource("reviewDeletionTraces")
    void permanentExecutionDeletesUpdateOnlyTheAffectedConfirmedReviews(int daysLater, int durationMinutes)
        throws Exception {
        initializeWorkspace("UTC");
        String task = createReviewTask();
        String item = "/api/plan-items/" + publishTask(task.substring(task.lastIndexOf('/') + 1));
        String execution = item + "/execution";
        JsonNode planNote = send(patch(execution), execution, "plan-note",
            "{\"baseVersion\":0,\"note\":\"将清除的计划备注\"}").body().path("data").path("execution");
        String feedbacks = item + "/quick-feedback";
        JsonNode feedback = send(post(feedbacks), feedbacks, "feedback",
            "{\"kind\":\"TIME_LONG\",\"reasonableMinutes\":30}").body().path("data");
        String collection = DAY + "/unplanned-activities";
        String tag = firstTag();
        JsonNode activity = send(post(collection), collection, "activity",
            activityInput("活动", tag, ",\"note\":\"将清除的活动备注\"")).body().path("data");
        JsonNode cascade = send(post(collection), collection, "cascade",
            activityInput("待删除活动", tag, ",\"timeRange\":" + range("10:00", "10:30"))).body().path("data");
        String cascadePath = ACTIVITY + cascade.path("unplannedActivityId").asString();
        JsonNode voided = send(post(cascadePath + "/void"), cascadePath + "/void", "void-cascade", ZERO)
            .body().path("data");
        String previewPath = cascadePath + "/deletion-preview";
        JsonNode preview = send(post(previewPath), previewPath, "cascade-preview", "").body().path("data");

        LocalDate actualDate = LocalDate.of(2026, 11, 19).plusDays(daysLater);
        String actualDay = "/api/days/" + actualDate;
        String unrelated = "/api/days/2026-11-18";
        JsonNode ended = finishCrossDayTimer(item, planNote.path("version").asLong(), actualDate, durationMinutes);
        String segment = SEGMENT + ended.path("segmentId").asString();

        List<Object> observed = new ArrayList<>();
        observed.add(confirmReviews(List.of(DAY, actualDay, unrelated)));
        observed.add(List.of(reviewState(DAY), reviewState(actualDay), reviewState(unrelated)));
        clockAt(actualDate + "T10:31:00Z");
        long version = ended.path("version").asLong();
        observed.add(deleteResult(segment, version, "delete-cross-day"));
        observed.add(List.of(reviewState(DAY), reviewState(actualDay), reviewState(unrelated)));
        clockAt(actualDate + "T10:32:00Z");
        observed.add(deleteResult(segment, version, "delete-cross-day"));
        observed.add(reviewState(actualDay));

        String feedbackPath = "/api/quick-feedback/" + feedback.path("quickFeedbackId").asString();
        observed.add(deleteResult(feedbackPath, feedback.path("version").asLong(), "delete-feedback"));
        observed.add(reviewState(DAY));
        clockAt(actualDate + "T10:33:00Z");
        long itemVersion = day().path("items").path(0).path("execution").path("version").asLong();
        observed.add(deleteResult(execution + "/note", itemVersion, "delete-plan-note"));
        observed.add(reviewState(DAY));
        clockAt(actualDate + "T10:34:00Z");
        String activityNote = ACTIVITY + activity.path("unplannedActivityId").asString() + "/note";
        observed.add(deleteResult(activityNote, activity.path("version").asLong(), "delete-activity-note"));
        observed.add(reviewState(DAY));
        clockAt(actualDate + "T10:35:00Z");
        observed.add(send(delete(cascadePath).param("baseVersion", voided.path("version").asString())
            .param("previewBasis", preview.path("previewBasis").asString()), cascadePath, "delete-cascade", "")
            .status());
        observed.add(List.of(reviewState(DAY), reviewState(actualDay), reviewState(unrelated)));
        observed.add(executionDeletionDays());

        assertThat(json.readTree(json.writeValueAsString(observed))).isEqualTo(json.readTree("""
            [
              [201,201,201],
              [["%1$sT10:30:00Z",false,"-",0],["%1$sT10:30:00Z",false,"-",%2$d],
               ["%1$sT10:30:00Z",false,"-",0]],
              [200,"SUCCESS"],
              [["%1$sT10:30:00Z",true,"%1$sT10:31:00Z",0],
               ["%1$sT10:30:00Z",true,"%1$sT10:31:00Z",0],["%1$sT10:30:00Z",false,"-",0]],
              [200,"SUCCESS"],["%1$sT10:30:00Z",true,"%1$sT10:31:00Z",0],
              [200,"SUCCESS"],["%1$sT10:30:00Z",true,"%1$sT10:32:00Z",0],
              [200,"SUCCESS"],["%1$sT10:30:00Z",true,"%1$sT10:33:00Z",0],
              [200,"SUCCESS"],["%1$sT10:30:00Z",true,"%1$sT10:34:00Z",0],
              200,[["%1$sT10:30:00Z",true,"%1$sT10:35:00Z",0],
                   ["%1$sT10:30:00Z",true,"%1$sT10:31:00Z",0],["%1$sT10:30:00Z",false,"-",0]],
              ["2026-11-19 DELETE_EXECUTION_SEGMENT","2026-11-19 DELETE_QUICK_FEEDBACK",
               "2026-11-19 DELETE_PLAN_ITEM_NOTE","2026-11-19 DELETE_UNPLANNED_ACTIVITY_NOTE",
               "2026-11-19 DELETE_UNPLANNED_ACTIVITY","%1$s DELETE_EXECUTION_SEGMENT"]
            ]
            """.formatted(actualDate, durationMinutes * 60)));
    }

    private static Stream<Arguments> reviewDeletionTraces() {
        return Stream.of(1, 2, 5)
            .flatMap(daysLater -> Stream.of(7, 30, 43).map(minutes -> Arguments.of(daysLater, minutes)));
    }

    private JsonNode finishCrossDayTimer(String item, long version, LocalDate date, int durationMinutes)
        throws Exception {
        LocalTime start = LocalTime.of(10, 30).minusMinutes(durationMinutes);
        clockAt(date + "T" + start + ":00Z");
        String timerPath = item + "/timer";
        JsonNode timer = send(post(timerPath), timerPath, "start-cross-day", "{\"baseVersion\":" + version + "}")
            .body().path("data");
        String stop = SEGMENT + timer.path("segmentId").asString() + "/stop";
        clockAt(date + "T10:30:00Z");
        return send(post(stop), stop, "stop-cross-day", ZERO).body().path("data");
    }

    private List<Integer> confirmReviews(List<String> days) throws Exception {
        List<Integer> statuses = new ArrayList<>();
        for (String day : days) {
            String path = day + "/review/confirmation";
            statuses.add(send(post(path), path, "confirm-" + day, "").status());
        }
        return statuses;
    }

    private List<Object> reviewState(String dayPath) throws Exception {
        String review = dayPath + "/review";
        JsonNode data = request(get(review), review).body().path("data");
        JsonNode confirmation = data.path("confirmation");
        return List.of(confirmation.path("firstConfirmedAt").asString(),
            confirmation.path("updatedAfterConfirmation").asBoolean(), confirmation.path("lastUpdatedAt").asString("-"),
            data.path("summary").path("plannedActualSeconds").asInt());
    }

    private static List<String> executionDeletionDays() throws SQLException {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + home.resolve("Planloom/planloom.db"));
            Statement statement = connection.createStatement();
            ResultSet row = statement.executeQuery("""
                SELECT affected.business_date, operation.operation_type
                FROM execution_deletion_day AS affected
                JOIN operation_record AS operation ON operation.id = affected.operation_id
                ORDER BY affected.business_date, affected.operation_id
                """)) {
            List<String> observed = new ArrayList<>();
            while (row.next()) {
                observed.add(row.getString(1) + " " + row.getString(2));
            }
            return observed;
        }
    }

    @Test
    void permanentDeletionRollsBackOnIdempotencyWriteFailureAndCanRetry() throws Exception {
        Files.writeString(home.resolve("test-clock.json"),
            "{\"mode\":\"FIXED\",\"instant\":\"2026-11-18T12:00:00Z\"}");
        initializeWorkspace("UTC");
        String task = createReviewTask();
        String item = "/api/plan-items/" + publishTask(task.substring(task.lastIndexOf('/') + 1));
        String execution = item + "/execution";
        Reply plan = send(patch(execution), execution, "plan-note", "{\"baseVersion\":0,\"note\":\"计划备注\"}");
        String feedbacks = item + "/quick-feedback";
        Reply feedback =
            send(post(feedbacks), feedbacks, "feedback", "{\"kind\":\"TIME_LONG\",\"reasonableMinutes\":30}");
        String create = DAY + "/unplanned-activities";
        Reply activity = send(post(create), create, "activity",
            activityInput("活动", firstTag(), ",\"note\":\"活动备注\",\"timeRange\":" + range("10:00", "10:30")));
        JsonNode activityData = activity.body().path("data");
        String activityNote = ACTIVITY + activityData.path("unplannedActivityId").asString() + "/note";
        String activitySegment = SEGMENT + activityData.path(SEGMENTS).path(0).path("segmentId").asString();
        String feedbackPath = "/api/quick-feedback/" + feedback.body().path("data").path("quickFeedbackId").asString();
        long planVersion = plan.body().path("data").path("execution").path("version").asLong();
        List<Integer> initial = deletionFacts();

        executeOnIsolatedDatabase("""
            CREATE TRIGGER test_reject_deletion_before_commit
            BEFORE INSERT ON idempotency_record WHEN NEW.idempotency_key LIKE 'delete-%'
            BEGIN SELECT RAISE(ABORT, 'TEST_DELETION_FAILURE'); END
            """);
        List<List<Object>> failures = List.of(
            deleteResult(activitySegment, 0, "delete-segment"),
            deleteResult(feedbackPath, 0, "delete-feedback"),
            deleteResult(execution + "/note", planVersion, "delete-plan-note"),
            deleteResult(activityNote, 0, "delete-activity-note"));
        List<Integer> rolledBack = deletionFacts();
        executeOnIsolatedDatabase("DROP TRIGGER test_reject_deletion_before_commit");

        List<Object> applied = deleteResult(activityNote, 0, "delete-activity-note");
        List<Object> replay = deleteResult(activityNote, 0, "delete-activity-note");

        Object observation = List.of(failures, initial, rolledBack, applied, replay, deletionFacts());
        assertThat(json.readTree(json.writeValueAsString(observation))).isEqualTo(json.readTree("""
            [
              [[500,"INTERNAL_ERROR"],[500,"INTERNAL_ERROR"],[500,"INTERNAL_ERROR"],[500,"INTERNAL_ERROR"]],
              [1,1,1,1,0,0,0], [1,1,1,1,0,0,0],
              [200,"SUCCESS"], [200,"SUCCESS"], [1,1,1,0,1,1,1]
            ]
            """));
    }

    private List<Object> deleteResult(String path, long version, String key) throws Exception {
        Reply reply = send(delete(path).param("baseVersion", Long.toString(version)), path, key, "");
        return List.of(reply.status(), reply.body().path("code").asString());
    }

    private static List<Integer> deletionFacts() throws SQLException {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:"
            + home.resolve("Planloom/planloom.db"));
            Statement statement = connection.createStatement();
            ResultSet row = statement.executeQuery("""
                SELECT (SELECT COUNT(*) FROM execution_segment),
                       (SELECT COUNT(*) FROM quick_feedback),
                       (SELECT COUNT(*) FROM plan_item_execution WHERE note IS NOT NULL),
                       (SELECT COUNT(*) FROM unplanned_activity WHERE note IS NOT NULL),
                       (SELECT COUNT(*) FROM deletion_record),
                       (SELECT COUNT(*) FROM idempotency_record WHERE idempotency_key LIKE 'delete-%'),
                       (SELECT COUNT(*) FROM execution_deletion_day)
                """)) {
            if (!row.next()) {
                throw new IllegalStateException("删除事务没有可观察的数据库状态");
            }
            return List.of(row.getInt(1), row.getInt(2), row.getInt(3), row.getInt(4), row.getInt(5),
                row.getInt(6), row.getInt(7));
        }
    }

    @Test
    void activityDeletionRollsBackWhenRecordingIdempotencyFails() throws Exception {
        Files.writeString(home.resolve("test-clock.json"),
            "{\"mode\":\"FIXED\",\"instant\":\"2026-11-18T12:00:00Z\"}");
        initializeWorkspace("UTC");
        String task = createReviewTask();
        Reply completed = send(post(task + "/complete"), task + "/complete", "complete",
            completionInput(task, "/complete", "{\"baseVersion\":1}", 1));
        String sequence = completed.body().path("data").path("reviewSequenceId").asString();
        clock("12:00:00");
        String input = """
            {"name":"回滚样本","activityTagId":"%s","taskId":"%s","review":{"reviewSequenceId":"%s","round":1},
            "timeRange":%s,"note":"应保留"}
            """.formatted(firstTag(), task.substring(task.lastIndexOf('/') + 1), sequence, range("10:00", "10:30"));
        String collection = DAY + "/unplanned-activities";
        JsonNode activity = send(post(collection), collection, "activity", input).body().path("data");
        String id = activity.path("unplannedActivityId").asString();
        String carrier = "/api/review-sequences/" + sequence + "/rounds/1/pass";
        send(post(carrier), carrier, "pass", """
            {"baseVersion":0,"carrier":{"unplannedActivityId":"%s"}}
            """.formatted(id));
        send(post(carrier + "/undo"), carrier + "/undo", "undo", "{\"baseVersion\":1}");
        String path = ACTIVITY + id;
        JsonNode voided = send(post(path + "/void"), path + "/void", "void", ZERO).body().path("data");
        String location = path + "/deletion-preview";
        JsonNode preview = send(post(location), location, "preview", "").body().path("data");
        List<Long> before = activityDeletionStorage();
        executeOnIsolatedDatabase("""
            CREATE TRIGGER reject_activity_delete_replay BEFORE INSERT ON idempotency_record
            WHEN NEW.idempotency_key = 'delete-activity'
            BEGIN SELECT RAISE(ABORT, 'TEST_IDEMPOTENCY_ERROR'); END
            """);
        Reply failure = send(delete(path).param("baseVersion", voided.path("version").asString())
            .param("previewBasis", preview.path("previewBasis").asString()), path, "delete-activity", "");
        JsonNode preserved = findActivity(day(), id);
        JsonNode after = send(post(location), location, "preview-rollback", "").body().path("data");

        Object projection = List.of(failure.status(), failure.body().path("code").asString(),
            preserved.path("note").path("text").asString(), before, activityDeletionStorage(),
            after.path("revokedReviewPassCount").asInt(),
            after.path("previewBasis").equals(preview.path("previewBasis")));
        assertThat(json.readTree(json.writeValueAsString(projection))).isEqualTo(json.readTree(
            """
                [500,"INTERNAL_ERROR","应保留",[1,1,1,0,0],[1,1,1,0,0],1,true]
                """));
    }

    private static List<Long> activityDeletionStorage() throws Exception {
        Path database = home.resolve("Planloom").resolve("planloom.db");
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database);
            Statement statement = connection.createStatement();
            ResultSet state = statement.executeQuery("""
                SELECT (SELECT COUNT(*) FROM unplanned_activity),
                       (SELECT COUNT(*) FROM execution_segment),
                       (SELECT COUNT(*) FROM review_pass),
                       (SELECT COUNT(*) FROM deletion_record),
                       (SELECT COUNT(*) FROM operation_record WHERE operation_type = 'DELETE_UNPLANNED_ACTIVITY')
                """)) {
            if (!state.next()) {
                throw new IllegalStateException("缺少隔离删除事务观测");
            }
            return List.of(state.getLong(1), state.getLong(2), state.getLong(3), state.getLong(4), state.getLong(5));
        }
    }

    private String createReviewTask() throws Exception {
        String path = "/api/tasks/independent";
        Reply created = send(post(path), path, "completion-task", "{\"name\":\"复习事务\"}");
        String task = "/api/tasks/" + created.body().path("data").path("taskId").asString();
        Reply edited = send(patch(task + "/details"), task + "/details", "needs-review",
            "{\"baseVersion\":0,\"needsReview\":true}");
        if (edited.status() != HttpStatus.OK.value()) {
            throw new IllegalStateException("需要复习设置失败：" + edited.body());
        }
        return task;
    }

    private String publishTask(String taskId) throws Exception {
        String tags = "/api/activity-tags";
        String tag =
            StreamSupport.stream(request(get(tags), tags).body().path("data").path("items").spliterator(), false)
                .filter(row -> row.path("builtinCode").asString().equals("STUDY"))
                .findFirst().orElseThrow().path("activityTagId").asString();
        String setting = "/api/schedule/template";
        String template = """
            {"baseSlots":[{"startTime":"04:00","endTime":"04:00","activityTagId":"%s","fixedOccupied":false}],
             "weekdayOverrides":[]}
            """.formatted(tag);
        Reply saved = send(put(setting), setting, "schedule", template);
        if (saved.status() != HttpStatus.CREATED.value()) {
            throw new IllegalStateException("作息保存失败：" + saved.body());
        }

        String draft = DAY + "/draft";
        String bearer = Files.readString(home.resolve("mcp-token")).strip();
        String draftInput = """
            {"draftId":null,"baseDraftVersion":null,"aiSummary":null,"unscheduledTasks":[],"items":[{
            "kind":"TASK","taskId":"%s","activityTagId":"%s","aiReason":null,"timeRange":%s}]}
            """.formatted(taskId, tag, range("11:00", "12:00"));
        Reply created = request(put(draft).header("Authorization", "Bearer " + bearer)
            .header("Idempotency-Key", "draft").contentType(MediaType.APPLICATION_JSON).content(draftInput), draft);
        if (created.status() != HttpStatus.CREATED.value()) {
            throw new IllegalStateException("草稿准备失败：" + created.body());
        }
        JsonNode output = created.body().path("data");
        String publish = "/api/drafts/" + output.path("draftId").asString() + "/publish";
        Reply published = send(post(publish), publish, "publish",
            "{\"baseDraftVersion\":" + output.path("draftVersion").asLong() + "}");
        if (published.status() != HttpStatus.CREATED.value()) {
            throw new IllegalStateException("计划发布失败：" + published.body());
        }
        clock("12:00:00");
        return output.path("items").path(0).path("planItemId").asString();
    }

    private String completionInput(String task, String action, String input, long version) throws Exception {
        String preview = task + action + "/preview";
        Reply result = send(post(preview), preview, "preview", input);
        return json.writeValueAsString(json.createObjectNode().put("baseVersion", version)
            .put("previewBasis", result.body().path("data").path("previewBasis").asString()));
    }

    private List<Object> completionWrite(String path, String key, String input) throws Exception {
        List<String> observed = new ArrayList<>();
        SqlObservation.Sample<Reply> sample = queries.measure(() -> send(post(path), path, key, input),
            statement -> statement.startsWith("update task ") || statement.startsWith("update review_sequence ")
                || statement.startsWith("insert into review_sequence")
                || statement.startsWith("update execution_segment ")
                || statement.startsWith("update plan_item_execution ") || statement.startsWith("begin"),
            statement -> observed.add(completionSqlMode(statement)));
        Reply response = sample.response();
        return List.of(response.status(), response.body().path("code").asString(), sample.connections(), observed);
    }

    private static String completionSqlMode(SqlObservation.StatementSample sample) {
        try {
            Connection connection = sample.connection();
            return sample.sql().split(" ", 2)[0].toUpperCase(Locale.ROOT) + "/"
                + connection.unwrap(SQLiteConnection.class).getCurrentTransactionMode() + "/"
                + connection.getAutoCommit();
        } catch (SQLException error) {
            throw new IllegalStateException(error);
        }
    }

    private List<Object> completionState(String task) throws Exception {
        JsonNode aggregate = request(get(task), task).body().path("data");
        JsonNode entity = aggregate.path("task");
        List<String> sequences = StreamSupport.stream(aggregate.path("review").path("sequences").spliterator(), false)
            .map(row -> row.path("status").asString()).toList();
        JsonNode execution = day().path("items").path(0).path("execution");
        return List.of(entity.path("status").asString(), entity.path("version").asInt(), sequences,
            execution.path("status").asString(), execution.path("version").asInt(),
            execution.path(SEGMENTS).path(0).path("state").asString());
    }

    @Test
    void localTimeResolutionDistinguishesBothSidesOfDstOverlap() throws Exception {
        clock("12:00:00");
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
        JsonNode aggregate = request(get(aggregatePath), aggregatePath).body().path("data").path(UNPLANNED_ACTIVITIES);
        send(post(fallDay), fallDay, "boundary", activityInput("跨日界", tag, """
            ,"timeRange":{"start":{"local":"2026-11-01T03:50"},"end":{"local":"2026-11-01T04:10"}}
            """));
        String earlierReview = aggregatePath + "/review";
        String laterReview = "/api/days/2026-11-01/review";
        JsonNode dayWithOverlap = request(get(earlierReview), earlierReview).body().path("data");
        JsonNode afterBoundary = request(get(laterReview), laterReview).body().path("data");
        JsonNode earlierSegment = earlier.body().path("data").path(SEGMENTS).path(0);
        JsonNode laterSegment = later.body().path("data").path(SEGMENTS).path(0);
        List<Object> projection = List.of(
            List.of(earlier.status(), earlierSegment.path("startedAt").asString(),
                earlierSegment.path("endedAt").asString()),
            List.of(later.status(), laterSegment.path("startedAt").asString(), laterSegment.path("endedAt").asString()),
            List.of(incorrect.status(), incorrect.body().path("code").asString()),
            List.of(gap.status(), gap.body().path("code").asString()),
            aggregate.size(),
            dayWithOverlap.path(UNPLANNED_ACTIVITIES).valueStream()
                .map(row -> row.path(SEGMENTS).path(0).path("businessDate").asString()).toList(),
            dayWithOverlap.path("summary").path("unplannedActualSeconds").asInt(),
            afterBoundary.path("summary").path("unplannedActualSeconds").asInt());
        assertThat(json.readTree(json.writeValueAsString(projection))).isEqualTo(json.readTree("""
            [[201,"2026-11-01T05:20:00Z","2026-11-01T05:40:00Z"],
             [201,"2026-11-01T06:20:00Z","2026-11-01T06:40:00Z"],
             [422,"INVALID_LOCAL_TIME"],
             [422,"INVALID_LOCAL_TIME"],
             2,["2026-10-31","2026-10-31","2026-10-31"],3600,0]
            """));
    }

    private String observeTimerSwitch(String alphaId, String betaId, String earlier,
        Map<String, Object> projection) throws Exception {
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

        projection.put("start", List.of(started.status(), startReplay.status(),
            startReplay.body().path("data").path("segmentId").asString().equals(alphaTimer)));
        projection.put("rejectedSwitch", List.of(refused.status(), refused.body().path("code").asString(),
            current.path("segmentId").asString().equals(alphaTimer)));
        projection.put("missingTarget", List.of(wrongTarget.status(), wrongTarget.body().path("code").asString()));
        JsonNode unchangedRunning = afterSwitchFailure.path("runningTimer");
        projection.put("switchStorageRollback",
            List.of(switchRolledBack.status(), switchRolledBack.body().path("code").asString(),
                unchangedRunning.path("segmentId").asString().equals(alphaTimer),
                unchangedRunning.path("version").asLong(),
                findActivity(afterSwitchFailure, betaId).path(SEGMENTS).size()));
        projection.put("successfulSwitch", List.of(switched.status(), stopped.status(),
            alphaAfter.path(SEGMENTS).path(0).path("endedAt").asString()
                .equals(switched.body().path("data").path("startedAt").asString()),
            alphaAfter.path("actualSeconds").asInt()));
        projection.put("preciseEndpoint", List.of(shortened.status(),
            shortened.body().path("data").path("startedAt").asString(),
            shortened.body().path("data").path("endedAt").asString()));
        return betaTimer;
    }

    private int observeActivityRestore(String tag, String betaId, String earlier, String betaTimer,
        Map<String, Object> projection) throws Exception {
        Reply independentlyVoided =
            send(post(SEGMENT + earlier + "/void"), SEGMENT + earlier + "/void", "self-void", ZERO);
        Reply activityVoided =
            send(post(ACTIVITY + betaId + "/void"), ACTIVITY + betaId + "/void", "activity-void", ZERO);

        String conflictingBody = activityInput("丙", tag, ",\"timeRange\":" + range("13:00", "13:30"));
        Reply conflictActivity =
            send(post(DAY + "/unplanned-activities"), DAY + "/unplanned-activities", "conflict", conflictingBody);
        String conflictSegment =
            conflictActivity.body().path("data").path(SEGMENTS).path(0).path("segmentId").asString();
        Reply restoreFailed =
            send(post(ACTIVITY + betaId + "/restore"), ACTIVITY + betaId + "/restore", "restore-collision",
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

        projection.put("void", List.of(independentlyVoided.status(), activityVoided.status(),
            sources(activityVoided.body().path("data"))));
        projection.put("failedRestore", List.of(restoreFailed.status(), restoreFailed.body().path("code").asString(),
            restoreFailed.body().path("segmentConflicts").path(0).path("ownerName").asString(),
            sources(afterFailure), afterFailure.path("voided").asBoolean()));
        projection.put("restoreStorageRollback",
            List.of(restoreRolledBack.status(), restoreRolledBack.body().path("code").asString(),
                afterRestoreFailure.path("version").asLong(), afterRestoreFailure.path("voided").asBoolean(),
                sources(afterRestoreFailure)));
        projection.put("restored", List.of(restored.status(), sources(restored.body().path("data")),
            restored.body().path("data").path("actualSeconds").asInt()));
        return conflictActivity.status();
    }

    /**
     * 并发提交两次计时请求。p3c 将所有 Executors.new* 工厂识别为线程池工厂， 此处每个任务使用独立虚拟线程，无需配置线程池。
     */
    @SuppressWarnings("PMD.ThreadPoolCreationRule")
    private List<Integer> concurrentStarts(String alphaId, String betaId) throws Exception {
        try (ExecutorService workers = Executors.newVirtualThreadPerTaskExecutor()) {
            CountDownLatch ready = new CountDownLatch(1);
            Future<Integer> first;
            Future<Integer> second;
            try {
                first = workers.submit(() -> {
                    ready.await();
                    return send(post(ACTIVITY + alphaId + "/timer"), ACTIVITY + alphaId + "/timer", "concurrent-a",
                        ZERO)
                        .status();
                });
                second = workers.submit(() -> {
                    ready.await();
                    return send(post(ACTIVITY + betaId + "/timer"), ACTIVITY + betaId + "/timer", "concurrent-b",
                        "{\"baseVersion\":2}").status();
                });
            } finally {
                ready.countDown();
            }
            return List.of(first.get(), second.get()).stream().sorted().toList();
        }
    }

    private void observeNoteChanges(String alphaId, Map<String, Object> projection) throws Exception {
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
    }

    private List<Object> observeCrossMidnightCorrection(String tag) throws Exception {
        String pastActivities = "/api/days/2026-11-18/unplanned-activities";
        String crossMidnight = """
            {"start":{"local":"2026-11-18T23:45"},"end":{"local":"2026-11-19T04:15"}}
            """;
        Reply past = send(post(pastActivities), pastActivities, "cross-midnight",
            activityInput("跨日补录", tag, ",\"timeRange\":" + crossMidnight));
        JsonNode pastData = past.body().path("data");
        String pastSegment = SEGMENT + pastData.path(SEGMENTS).path(0).path("segmentId").asString();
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

        return List.of(past.status(), pastData.path("businessDate").asString(),
            pastData.path("actualSeconds").asInt(), corrected.status(), correctedActivity.path("actualSeconds").asInt(),
            invalidStart.status(), invalidStart.body().path("code").asString(),
            invalidStart.body().path("title").asString());
    }

    private String firstTag() throws Exception {
        String path = "/api/activity-tags";
        return request(get(path), path).body().path("data").path("items").path(0).path("activityTagId").asString();
    }

    private static void executeOnIsolatedDatabase(String sql) throws Exception {
        Path database = home.resolve("Planloom").resolve("planloom.db");
        if (!Files.isRegularFile(database)) {
            throw new IllegalStateException("测试规划空间数据库不存在");
        }
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database);
            Statement statement = connection.createStatement()) {
            statement.executeUpdate(sql);
        }
    }

    private void initializeWorkspace(String zone) throws Exception {
        MvcResult begin = mvc.perform(get("/api/health").servletPath("/api/health").header("Host", HOST)).andReturn();
        csrf = begin.getResponse().getCookie("XSRF-TOKEN");
        if (csrf == null) {
            throw new IllegalStateException("健康检查没有发放 CSRF Cookie");
        }
        IsolatedWorkspace.setInitialBoundary(home.resolve("Planloom"), zone, "04:00");
    }

    private String measureActivities() throws Exception {
        SqlObservation.Sample<JsonNode> sample = queries.measure(this::day,
            sql -> sql.contains("unplanned_activity_id in") || sql.contains("from unplanned_activity "));
        return sample.response().path(UNPLANNED_ACTIVITIES).size() + "/" + sample.statements() + "/"
            + sample.connections();
    }

    private JsonNode day() throws Exception {
        return request(get(DAY), DAY).body().path("data");
    }

    private static JsonNode findActivity(JsonNode day, String id) {
        for (JsonNode activity : day.path(UNPLANNED_ACTIVITIES)) {
            if (activity.path("unplannedActivityId").asString().equals(id)) {
                return activity;
            }
        }
        throw new IllegalStateException("日计划缺少已记录的计划外活动");
    }

    private static List<String> sources(JsonNode activity) {
        ArrayList<String> sources = new ArrayList<>();
        for (JsonNode segment : activity.path(SEGMENTS)) {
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
        clockAt("2026-11-19T" + time + "Z");
    }

    private static void clockAt(String timestamp) throws Exception {
        Files.writeString(home.resolve("test-clock.json"),
            "{\"mode\":\"FIXED\",\"instant\":\"" + timestamp + "\"}");
    }

    private Reply send(MockHttpServletRequestBuilder builder, String path, String key, String payload)
        throws Exception {
        return request(builder.contentType(MediaType.APPLICATION_JSON).content(payload)
            .header("Idempotency-Key", key).header("X-XSRF-TOKEN", csrf.getValue()).cookie(csrf), path);
    }

    private Reply request(MockHttpServletRequestBuilder builder, String path) throws Exception {
        MvcResult result =
            mvc.perform(builder.servletPath(path).header("Host", HOST).header("Origin", "http://" + HOST))
                .andReturn();
        MockHttpServletResponse response = result.getResponse();
        return new Reply(response.getStatus(), json.readTree(response.getContentAsByteArray()));
    }

    /**
     * 单次执行请求的 HTTP 状态码与解析后的 JSON 响应体。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record Reply(int status, JsonNode body) {
    }
}
