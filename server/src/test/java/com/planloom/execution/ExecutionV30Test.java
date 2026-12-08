package com.planloom.execution;

import com.planloom.IsolatedWorkspace;
import com.planloom.config.FileClockTestConfig;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.Statement;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.web.context.request.RequestContextHolder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

@ExtendWith(OutputCaptureExtension.class)
@SpringBootTest
@Import(FileClockTestConfig.class)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class ExecutionV30Test {
    private static final String DATE = "2026-11-19";
    private static final String ITEM = "/api/plan-items/130";
    private static final String ACTIVITY = "/api/unplanned-activities/140";
    private static final String SEGMENTS = "/api/execution-segments/";
    private static final String ZERO = "{\"baseVersion\":0}";
    private static final String DEADLINE_TIME = "12:05";
    private static final Instant DEADLINE = Instant.parse(DATE + "T" + DEADLINE_TIME + ":00Z");
    private static final Duration NOTIFICATION_OBSERVATION_WINDOW = Duration.ofSeconds(3);

    @TempDir
    static Path root;
    private static Path home;
    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcTemplate db;
    @Autowired
    JsonMapper json;
    @MockitoBean
    TaskScheduler scheduler;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        home = Files.createTempDirectory(root, "execution-");
        clock("12:00");
        IsolatedWorkspace.configure(properties, home);
        Files.createFile(home.resolve("notification.log"));
        Path helper = Files.writeString(home.resolve("notify"), """
            #!/bin/sh
            if [ "$1" = status ]; then
                echo 2
                exit 0
            fi
            printf '%s\\n' "$*" >> "${0%/*}/notification.log"
            if [ -f "${0%/*}/deny-notifications" ]; then
                exit 11
            fi
            """);
        assertThat(helper.toFile().setExecutable(true)).isTrue();
        properties.add("planloom.notification.executable", helper::toString);
    }

    @BeforeEach
    void seed() {
        long start = Instant.parse(DATE + "T00:00:00Z").toEpochMilli();
        db.update("""
            INSERT INTO business_day (business_date, start_at, end_at, zone_id, boundary_time,
                day_boundary_setting_id, published_at)
            SELECT ?, ?, ?, 'UTC', '00:00', id, ? FROM day_boundary_setting ORDER BY effective_from_date LIMIT 1
            """, DATE, start, start + Duration.ofDays(1).toMillis(), start);
        Long tag = db.queryForObject("SELECT id FROM activity_tag WHERE builtin_code = 'STUDY'", Long.class);
        db.update("""
            INSERT INTO task (id, name, activity_tag_id, status, created_at, updated_at)
            VALUES (120, '任务', ?, 'TODO', ?, ?)
            """, tag, start, start);
        db.update("""
            INSERT INTO plan_item (id, business_date, kind, task_id, activity_tag_id, start_at, end_at,
                estimated_progress, note, created_at, updated_at)
            VALUES (130, ?, 'TASK', 120, ?, ?, ?, 40, '已有备注', ?, ?)
            """, DATE, tag, start + Duration.ofHours(8).toMillis(), start + Duration.ofHours(9).toMillis(),
            start, start);
        db.update("""
            INSERT INTO unplanned_activity (id, business_date, name, task_id, activity_tag_id, created_at, updated_at)
            VALUES (140, ?, '计划外投入', 120, ?, ?, ?), (141, ?, '另一投入', 120, ?, ?, ?)
            """, DATE, tag, start, start, DATE, tag, start, start);
    }

    @Test
    void scheduleRestTimerCanStopWithoutCompletingTheActivity() throws Exception {
        long start = Instant.parse(DATE + "T11:50:00Z").toEpochMilli();
        db.update("""
            INSERT INTO unplanned_activity (id, business_date, name, activity_tag_id,
                schedule_start_at, schedule_end_at, created_at, updated_at)
            SELECT 150, ?, '休息', id, ?, ?, ?, ? FROM activity_tag WHERE builtin_code = 'REST'
            """, DATE, start, start + Duration.ofMinutes(5).toMillis(), start, start);
        JsonNode segment = send(post("/api/unplanned-activities/150/timer"), ZERO, 201).path("data");
        assertThat(segment.path("ownerName").asString()).isEqualTo("休息");
        clock("12:05");
        send(post(SEGMENTS + segment.path("segmentId").asString() + "/stop"), ZERO, 200);
        assertThat(db.queryForObject(
            "SELECT SUM(ended_at - started_at) FROM execution_segment WHERE unplanned_activity_id=150",
            Long.class)).isEqualTo(300_000L);
        assertThat(db.queryForObject("SELECT execution_result FROM unplanned_activity WHERE id=150", String.class))
            .isNull();
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void committedTimerSchedulesOneNoticeUnlessStoppedBeforeDeadline(boolean stopped) throws Exception {
        long start = Instant.parse(DATE + "T11:50:00Z").toEpochMilli();
        db.update("""
            UPDATE unplanned_activity SET task_id=NULL, schedule_start_at=?, schedule_end_at=? WHERE id=140
            """, start, DEADLINE.toEpochMilli());

        String segment = send(post(ACTIVITY + "/timer"), ZERO, 201).at("/data/segmentId").asString();
        Runnable callback = captureDeadlineCallback();
        if (stopped) {
            clock("12:04");
            send(post(SEGMENTS + segment + "/stop"), ZERO, 200);
        }

        triggerDeadlineTwice(callback);
        assertThat(db.queryForObject("SELECT notice_used FROM unplanned_activity WHERE id=140", Integer.class))
            .isEqualTo(stopped ? 0 : 1);
        if (stopped) {
            assertDeliveredNotices();
        } else {
            assertDeliveredNotices("deliver schedule-140 " + DEADLINE.toEpochMilli() + " 计划外投入");
            assertThat(db.queryForObject("SELECT ended_at FROM execution_segment WHERE id=?", Long.class, segment))
                .isNull();
        }
    }

    @Test
    void planItemTimerClaimsAndDeliversDeadlineNoticeWhileTimerKeepsRunning() throws Exception {
        db.update("UPDATE plan_item SET end_at=? WHERE id=130", DEADLINE.toEpochMilli());

        String segment = send(post(ITEM + "/timer"), ZERO, 201).at("/data/segmentId").asString();
        triggerDeadlineTwice(captureDeadlineCallback());

        assertThat(db.queryForObject("SELECT notice_used FROM plan_item WHERE id=130", Integer.class)).isEqualTo(1);
        assertDeliveredNotices("deliver plan-130 " + DEADLINE.toEpochMilli() + " 任务");
        assertThat(db.queryForObject("SELECT ended_at FROM execution_segment WHERE id=?", Long.class, segment))
            .isNull();
    }

    @Test
    void contentionRetryAfterDeliveryWindowLeavesNoticeUnclaimed() throws Exception {
        db.update("UPDATE plan_item SET end_at=? WHERE id=130", DEADLINE.toEpochMilli());
        send(post(ITEM + "/timer"), ZERO, 201);
        Runnable callback = captureDeadlineCallback();
        RequestContextHolder.resetRequestAttributes();
        when(scheduler.getClock()).thenReturn(Clock.fixed(DEADLINE, ZoneOffset.UTC));
        clock(DEADLINE_TIME);

        try (Connection connection = db.getDataSource().getConnection();
             Statement statement = connection.createStatement()) {
            statement.execute("BEGIN IMMEDIATE");
            try {
                callback.run();
            } finally {
                statement.execute("ROLLBACK");
            }
        }

        ArgumentCaptor<Runnable> retry = ArgumentCaptor.forClass(Runnable.class);
        verify(scheduler).schedule(retry.capture(), eq(DEADLINE.plusMillis(100)));
        Files.writeString(home.resolve("test-clock.json"), """
            {"mode":"FIXED","instant":"%s"}
            """.formatted(DEADLINE.plusMillis(2_001)));
        when(scheduler.getClock()).thenReturn(Clock.fixed(DEADLINE.plusMillis(2_001), ZoneOffset.UTC));
        retry.getValue().run();

        assertThat(db.queryForObject("SELECT notice_used FROM plan_item WHERE id=130", Integer.class)).isZero();
        assertDeliveredNotices();
    }

    @Test
    void rejectedDeliveryLogsPermissionFailureAndKeepsTimerRunning(CapturedOutput output) throws Exception {
        db.update("UPDATE plan_item SET end_at=? WHERE id=130", DEADLINE.toEpochMilli());
        Files.createFile(home.resolve("deny-notifications"));
        String segment = send(post(ITEM + "/timer"), ZERO, 201).at("/data/segmentId").asString();
        triggerDeadlineTwice(captureDeadlineCallback());

        assertDeliveredNotices("deliver plan-130 " + DEADLINE.toEpochMilli() + " 任务");
        assertThat(output.getOut()).contains("macOS 原定结束通知权限被拒绝，请在系统设置中允许 Planloom 通知: plan-130");
        assertThat(db.queryForObject("SELECT ended_at FROM execution_segment WHERE id=?", Long.class, segment)).isNull();
    }

    private Runnable captureDeadlineCallback() {
        ArgumentCaptor<Runnable> callback = ArgumentCaptor.forClass(Runnable.class);
        verify(scheduler).schedule(callback.capture(), eq(DEADLINE));
        return callback.getValue();
    }

    private void triggerDeadlineTwice(Runnable callback) throws Exception {
        when(scheduler.getClock()).thenReturn(Clock.fixed(DEADLINE, ZoneOffset.UTC));
        clock(DEADLINE_TIME);
        callback.run();
        callback.run();
    }

    private static void assertDeliveredNotices(String... expected) throws Exception {
        Thread.sleep(NOTIFICATION_OBSERVATION_WINDOW);
        assertThat(Files.readAllLines(home.resolve("notification.log"))).containsExactly(expected);
    }

    @Test
    void rolledBackPlanItemTimerDoesNotScheduleDeadline() throws Exception {
        db.update("UPDATE plan_item SET end_at=? WHERE id=130", DEADLINE.toEpochMilli());
        db.execute("""
            CREATE TRIGGER fail_timer_start BEFORE UPDATE OF status ON plan_item
            WHEN OLD.id = 130 AND NEW.status = 'IN_PROGRESS'
            BEGIN SELECT RAISE(ABORT, 'TEST_TIMER_START_ERROR'); END
            """);

        assertThat(send(post(ITEM + "/timer"), ZERO, 500).path("code").asString()).isEqualTo("INTERNAL_ERROR");
        assertThat(db.queryForObject("SELECT count(*) FROM execution_segment WHERE plan_item_id=130", Integer.class))
            .isZero();
        verifyNoInteractions(scheduler);

        db.execute("DROP TRIGGER fail_timer_start");
        send(post(ITEM + "/timer"), ZERO, 201);
        verify(scheduler).schedule(any(Runnable.class), eq(DEADLINE));
    }

    @Test
    void combinedCompletionRollsBackTimerTaskAndReviewBeforeSuccessfulRetry() throws Exception {
        db.update("UPDATE task SET needs_review=1 WHERE id=120");
        String timer = send(post(ITEM + "/timer"), ZERO, 201).at("/data/segmentId").asString();
        clock("12:05");
        String completion = """
            {"baseVersion":0,"taskBaseVersion":0,"stopRunningSegmentId":"%s"}
            """.formatted(timer);
        List<Map<String, Object>> before = db.queryForList(
            "SELECT status, ended_at FROM plan_item JOIN execution_segment ON plan_item.id=plan_item_id");
        db.execute("""
            CREATE TRIGGER fail_sequence_open AFTER INSERT ON review_sequence
            BEGIN SELECT RAISE(ABORT, 'TEST_SEQUENCE_ERROR'); END
            """);
        try {
            assertThat(send(post(ITEM + "/execution/complete-with-task"), completion, 500).path("code").asString())
                .isEqualTo("INTERNAL_ERROR");
            assertThat(db.queryForObject("SELECT status FROM task WHERE id=120", String.class)).isEqualTo("TODO");
            assertThat(db.queryForList(
                "SELECT status, ended_at FROM plan_item JOIN execution_segment ON plan_item.id=plan_item_id"))
                .isEqualTo(before);
            assertThat(db.queryForObject("SELECT count(*) FROM review_sequence WHERE task_id=120", Integer.class))
                .isZero();
        } finally {
            db.execute("DROP TRIGGER fail_sequence_open");
        }

        send(post(ITEM + "/execution/complete-with-task"), completion, 200);
        assertThat(db.queryForObject("SELECT status FROM task WHERE id=120", String.class)).isEqualTo("COMPLETED");
        assertThat(db.queryForObject("SELECT status FROM plan_item WHERE id=130", String.class))
            .isEqualTo("COMPLETED");
        assertThat(db.queryForObject("SELECT ended_at FROM execution_segment WHERE id=?", Long.class, timer))
            .isEqualTo(Instant.parse(DATE + "T12:05:00Z").toEpochMilli());
        assertThat(db.queryForObject("SELECT count(*) FROM review_sequence WHERE task_id=120", Integer.class))
            .isEqualTo(1);
    }

    @Test
    void mergedFieldsClearWithoutChangingIndependentFeedbackOrHistoricalProgress() throws Exception {
        send(patch(ITEM + "/execution"), """
            {"note":"新备注","disposition":{"kind":"DEFER","notBeforeDate":"2026-11-20"}}
            """, 200);
        send(patch(ITEM + "/execution"), """
            {"note":null,"disposition":{"kind":"PAUSE"}}
            """, 200);
        assertThat(db.queryForObject("SELECT not_before_date FROM plan_item WHERE id=130", String.class)).isNull();
        JsonNode item = send(patch(ITEM + "/execution"), "{\"disposition\":null}", 200).path("data");
        assertThat(item.path("execution").path("estimatedProgress").asInt()).isEqualTo(40);
        assertThat(item.path("execution").path("note").isMissingNode()).isTrue();
        assertThat(item.path("execution").path("disposition").isMissingNode()).isTrue();

        send(patch(ACTIVITY + "/disposition"), """
            {"disposition":{"kind":"DEFER","notBeforeDate":"2026-11-20"}}
            """, 200);
        send(patch(ACTIVITY), "{\"taskId\":null,\"disposition\":null}", 200);
        assertThat(db.queryForObject("SELECT not_before_date FROM unplanned_activity WHERE id=140", String.class))
            .isNull();
        assertThat(db.queryForObject("SELECT disposition_kind FROM unplanned_activity WHERE id=140", String.class))
            .isNull();

        send(post(ITEM + "/quick-feedback"), "{\"kind\":\"TIME_SHORT\"}", 201);
        send(post(ITEM + "/quick-feedback"), """
            {"kind":"NOT_NOW","reconsiderDate":"2026-11-20"}
            """, 201);
        JsonNode conflict = send(post(ITEM + "/quick-feedback"),
            "{\"kind\":\"TIME_LONG\",\"reasonableMinutes\":15}", 409);
        assertThat(conflict.path("code").asString()).isEqualTo("QUICK_FEEDBACK_EXCLUSIVE");
        String previous = conflict.path("conflictingQuickFeedback").path("quickFeedbackId").asString();
        JsonNode replaced = send(post(ITEM + "/quick-feedback"), """
            {"kind":"TIME_LONG","reasonableMinutes":15,"replaces":{"quickFeedbackId":"%s","baseVersion":0}}
            """.formatted(previous), 201).path("data");
        String current = replaced.path("quickFeedbackId").asString();
        send(patch("/api/quick-feedback/" + current), "{\"baseVersion\":0,\"reconsiderDate\":null}", 422);
        send(patch("/api/quick-feedback/" + current), "{\"baseVersion\":0,\"reasonableMinutes\":null}", 200);
        send(delete("/api/quick-feedback/" + current).param("baseVersion", "0"), null, 200);
        assertThat(
            db.queryForList("SELECT time_short, time_long, not_now, reasonable_minutes FROM plan_item WHERE id=130"))
            .singleElement().satisfies(row -> {
                assertThat(row.get("time_short")).isEqualTo(0);
                assertThat(row.get("time_long")).isEqualTo(0);
                assertThat(row.get("not_now")).isEqualTo(1);
                assertThat(row.get("reasonable_minutes")).isNull();
            });
        JsonNode activity = send(post("/api/unplanned-activities/141/quick-feedback"),
            "{\"kind\":\"NOT_NOW\"}", 201).path("data");
        assertThat(activity.path("unplannedActivityId").asString()).isEqualTo("141");
        send(patch("/api/unplanned-activities/141/quick-feedback/NOT_NOW"),
            "{\"baseVersion\":0,\"reconsiderDate\":\"2026-11-25\"}", 200);
        JsonNode history = send(get("/api/tasks/120/execution-history"), null, 200);
        assertThat(history.toString()).contains("2026-11-25");
        send(delete("/api/unplanned-activities/141/quick-feedback/NOT_NOW"), null, 200);
        assertThat(send(get("/api/tasks/120/execution-history"), null, 200).toString()).doesNotContain("2026-11-25");
    }

    @Test
    void overlapRejectionsPreserveExistingTimerAndWholeActivityRestore() throws Exception {
        JsonNode initial = send(post(ACTIVITY + "/execution-segments"), range("10:00", "10:30"), 201).path("data");
        String initialId = initial.path("segmentId").asString();
        send(post(ACTIVITY + "/execution-segments"), range("10:30", "11:00"), 201);
        JsonNode overlappingCreate =
            send(post("/api/unplanned-activities/141/execution-segments"), range("10:29", "10:31"), 409);
        assertConflict(overlappingCreate, initialId);
        assertThat(overlappingCreate.path("segmentConflicts")).hasSize(2);
        JsonNode overlappingEdit =
            send(patch(SEGMENTS + initialId), range("10:00", "10:31", "\"baseVersion\":0,"), 409);
        assertThat(overlappingEdit.path("code").asString()).isEqualTo("SEGMENT_OVERLAP");
        send(post(ACTIVITY + "/void"), ZERO, 200);
        JsonNode replacement = send(post("/api/unplanned-activities/141/execution-segments"),
            range("10:00", "10:30"), 201).path("data");
        assertConflict(send(post(ACTIVITY + "/restore"), ZERO, 409), replacement.path("segmentId").asString());
        assertThat(db.queryForObject(
            "SELECT COUNT(*) FROM execution_segment WHERE unplanned_activity_id=140 AND voided_at IS NULL",
            Long.class)).isZero();

        String running = send(post(ITEM + "/timer"), ZERO, 201).path("data").path("segmentId").asString();
        clock("12:01");
        assertConflict(send(post("/api/unplanned-activities/141/timer"), ZERO, 409), running);
        send(post(SEGMENTS + running + "/stop"), "{\"baseVersion\":0,\"pause\":true}", 200);
        clock("12:02");
        String resumed = send(post(ITEM + "/timer"), ZERO, 201).path("data").path("segmentId").asString();
        clock("12:03");
        String switched = send(post("/api/unplanned-activities/141/timer"),
            "{\"baseVersion\":0,\"stopRunningSegmentId\":\"" + resumed + "\"}", 201)
            .path("data").path("segmentId").asString();
        clock("12:04");
        send(post("/api/unplanned-activities/141/execution-result"),
            "{\"baseVersion\":0,\"result\":\"COMPLETED\",\"stopRunningSegmentId\":\"" + switched + "\"}", 200);
        assertThat(db.queryForList("""
            SELECT ended_at - started_at FROM execution_segment WHERE plan_item_id=130 ORDER BY started_at
            """, Long.class)).isEqualTo(List.of(60_000L, 60_000L));
        assertThat(db.queryForObject("SELECT COUNT(*) FROM execution_segment WHERE ended_at IS NULL", Long.class))
            .isZero();
    }

    @Test
    void permanentActivityDeletionRollsBackItsDependentSegments() throws Exception {
        String segment = send(post(ACTIVITY + "/execution-segments"), range("10:00", "10:30"), 201)
            .at("/data/segmentId").asString();
        send(post(ACTIVITY + "/void"), ZERO, 200);
        db.execute("""
            CREATE TRIGGER reject_activity_delete BEFORE DELETE ON unplanned_activity
            WHEN OLD.id = 140
            BEGIN SELECT RAISE(ABORT, 'TEST_ACTIVITY_DELETE_FAILURE'); END
            """);
        try {
            assertThat(send(delete(ACTIVITY), null, 500).path("code").asString()).isEqualTo("INTERNAL_ERROR");
            assertThat(db.queryForObject("SELECT unplanned_activity_id FROM execution_segment WHERE id=?",
                Long.class, segment)).isEqualTo(140L);
            assertThat(db.queryForObject("SELECT name FROM unplanned_activity WHERE id=140", String.class))
                .isEqualTo("计划外投入");
        } finally {
            db.execute("DROP TRIGGER reject_activity_delete");
        }
        send(delete(ACTIVITY), null, 200);
        assertThat(db.queryForObject("SELECT count(*) FROM execution_segment WHERE id=?", Integer.class, segment))
            .isZero();
        assertThat(db.queryForObject("SELECT count(*) FROM unplanned_activity WHERE id=140", Integer.class)).isZero();
    }

    @Test
    void reviewKeepsActualDayTotalsAndShowsTheCrossDayTimerOnItsOwnerDay() throws Exception {
        String previousDate = "2026-11-18";
        long today = Instant.parse(DATE + "T00:00:00Z").toEpochMilli();
        long previous = today - Duration.ofDays(1).toMillis();
        db.update("""
            INSERT INTO business_day (business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id)
            SELECT ?, ?, ?, 'UTC', '00:00', id FROM day_boundary_setting ORDER BY effective_from_date LIMIT 1
            """, previousDate, previous, today);
        db.update("""
            INSERT INTO execution_segment (id, plan_item_id, business_date, started_at, ended_at, voided_at,
                void_source, created_at, updated_at)
            VALUES (150, 130, ?, ?, ?, NULL, NULL, ?, ?),
                   (151, 130, ?, ?, ?, ?, 'SELF', ?, ?),
                   (152, 130, ?, ?, NULL, NULL, NULL, ?, ?)
            """, previousDate, previous, previous + 62_500, previous, previous,
            previousDate, previous + 90_000, previous + 150_000, today, today, today,
            previousDate, previous + 180_000, previous, previous);

        String previousPath = "/api/days/" + previousDate;
        send(put(previousPath + "/notes"), "{\"kind\":\"FACT\",\"content\":\"提前执行\"}", 200);
        JsonNode actual = send(get(previousPath + "/review"), null, 200).path("data");
        assertThat(actual.path("dayNotes").path(0).path("content").asString()).isEqualTo("提前执行");
        assertThat(actual.path("summary").path("plannedMinutes").isNull()).isTrue();
        assertThat(actual.path("summary").path("plannedActualSeconds").asLong()).isEqualTo(62);
        assertThat(actual.path("summary").path("totalActualSeconds").asLong()).isEqualTo(62);
        assertThat(actual.path("summary").path("itemsWithRecords").asLong()).isEqualTo(1);
        assertThat(actual.path("summary").path("unfinishedSegmentCount").asLong()).isEqualTo(1);
        assertThat(actual.path("summary").path("reviewActualSeconds").isNull()).isTrue();
        assertThat(actual.path("actualSegments")).hasSize(3);
        assertThat(actual.path("actualSegments").path(0).path("ownerBusinessDate").asString()).isEqualTo(DATE);
        assertThat(actual.path("actualSegments").path(1).path("voidSource").asString()).isEqualTo("SELF");
        assertThat(actual.path("runningTimer").path("segmentId").asString()).isEqualTo("152");
        assertThat(actual.has("historicalConfirmedAt")).isFalse();

        JsonNode owner = send(get("/api/days/" + DATE + "/review"), null, 200).path("data");
        assertThat(owner.path("summary").path("plannedMinutes").asLong()).isEqualTo(60);
        assertThat(owner.path("summary").path("totalActualSeconds").asLong()).isZero();
        assertThat(owner.path("summary").path("unfinishedSegmentCount").asLong()).isZero();
        assertThat(owner.path("actualSegments")).isEmpty();
        assertThat(owner.path("runningTimer").path("segmentId").asString()).isEqualTo("152");
        assertThat(owner.path("items").path(0).path("actualMinusPlannedSeconds").asLong()).isEqualTo(-3_538);
        assertThat(owner.path("items").path(0).path("item").path("execution").path("segments")).hasSize(3);

        String futurePath = "/api/days/2026-11-20";
        send(put(futurePath + "/notes"), "{\"kind\":\"DATE_REQUIREMENT\",\"content\":\"预留复习\u65f6间\"}", 200);
        JsonNode future = send(get(futurePath + "/review"), null, 200).path("data");
        assertThat(future.path("dayNotes").path(0).path("content").asString()).isEqualTo("预留复习时间");
        assertThat(future.path("actualSegments")).isEmpty();
        assertThat(future.path("summary").path("reviewActualSeconds").isNull()).isTrue();
        assertThat(future.path("summary").path("plannedMinutes").isNull()).isTrue();

        send(put(previousPath + "/notes"), "{\"kind\":\"FACT\",\"content\":\"\"}", 200);
        assertThat(send(get(previousPath + "/review"), null, 200).path("data").has("dayNotes")).isFalse();
    }

    private void assertConflict(JsonNode problem, String segment) {
        assertThat(problem.path("code").asString()).isEqualTo("SEGMENT_OVERLAP");
        assertThat(problem.path("segmentConflicts")).anyMatch(row -> row.path("segmentId").asString().equals(segment));
    }

    private static String range(String start, String end) {
        return range(start, end, "");
    }

    private static String range(String start, String end, String fields) {
        return """
            {%s"timeRange":{"start":{"local":"%sT%s"},"end":{"local":"%sT%s"}}}
            """.formatted(fields, DATE, start, DATE, end);
    }

    private static void clock(String time) throws Exception {
        Files.writeString(home.resolve("test-clock.json"), """
            {"mode":"FIXED","instant":"%sT%s:00Z"}
            """.formatted(DATE, time));
    }

    private JsonNode send(MockHttpServletRequestBuilder request, String body, int expected) throws Exception {
        request.header("Host", "localhost").header("X-Planloom-Request", "1");
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        MockHttpServletResponse response = mvc.perform(request).andReturn().getResponse();
        assertThat(response.getStatus()).as(response.getContentAsString()).isEqualTo(expected);
        return json.readTree(response.getContentAsByteArray());
    }
}
