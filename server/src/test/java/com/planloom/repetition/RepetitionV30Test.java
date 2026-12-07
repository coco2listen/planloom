package com.planloom.repetition;

import com.planloom.IsolatedWorkspace;
import com.planloom.config.FileClockTestConfig;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

@SpringBootTest
@Import(FileClockTestConfig.class)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class RepetitionV30Test {
    private static final String TODAY = "2026-11-19";
    private static final String YESTERDAY = "2026-11-18";
    private static final String TASK = "/api/tasks/120";
    private static final String SEQUENCES = "/api/review-sequences/";
    private static final long NOW = Instant.parse(TODAY + "T12:00:00Z").toEpochMilli();
    private static final long DAY_MILLIS = 86_400_000L;
    private static final int LAST_DEFAULT_ROUND = 5;

    @TempDir
    static Path root;
    private static Path home;
    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcTemplate db;
    @Autowired
    JsonMapper json;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        home = Files.createTempDirectory(root, "repetition-");
        Files.writeString(home.resolve("test-clock.json"), """
            {"mode":"FIXED","instant":"2026-11-19T12:00:00Z"}
            """);
        IsolatedWorkspace.configure(properties, home);
    }

    @BeforeEach
    void seed() {
        long start = Instant.parse(TODAY + "T00:00:00Z").toEpochMilli();
        for (String date : List.of(YESTERDAY, TODAY)) {
            long boundary = TODAY.equals(date) ? start : start - DAY_MILLIS;
            db.update(
                """
                    INSERT INTO business_day (business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id)
                    SELECT ?, ?, ?, 'UTC', '00:00', id FROM day_boundary_setting ORDER BY effective_from_date LIMIT 1
                    """,
                date, boundary, boundary + DAY_MILLIS);
        }
        db.update("""
            INSERT INTO task (id, name, due_date, activity_tag_id, needs_review, created_at, updated_at)
            SELECT 120, '温习原理', '2026-11-17', id, 1, ?, ? FROM activity_tag WHERE builtin_code = 'STUDY'
            """, NOW, NOW);
    }

    @Test
    void learningAndManualControlsReadCurrentDefaultsAndKeepIndependentScopes() throws Exception {
        JsonNode settings = data(patch("/api/repetition/settings"), """
            {"baseVersion":65,"round1Days":4,"round2Days":6}
            """, 200);
        assertThat(settings.path("round2Days").asInt()).isEqualTo(6);
        JsonNode whole = learning(null, YESTERDAY, 201);
        String id = sequenceId(whole);
        assertThat(learning(null, YESTERDAY, 200)).isEqualTo(whole);
        String topicId = sequenceId(learning(" Read View ", YESTERDAY, 201));
        assertThat(topicId).isNotEqualTo(id);
        assertThat(whole.path("baseBusinessDate").asString()).isEqualTo(YESTERDAY);
        assertThat(whole.path("version").isMissingNode()).isTrue();
        assertThat(whole.path("rounds").path(0).path("dueDate").asString()).isEqualTo("2026-11-22");
        assertThat(whole.path("rounds").path(1).path("dueDate").isNull()).isTrue();

        assertThat(data(get(SEQUENCES + id + "/rounds/1/placement-preview")
            .param("estimatedRemainingMinutes", "20").param("availableMinutes", "10"), null, 200)
            .path("shortfallMinutes").asInt()).isEqualTo(10);
        assertThat(data(post(SEQUENCES + id + "/pause"), null, 200).path("status").asString()).isEqualTo("PAUSED");
        JsonNode adjusted = data(patch(SEQUENCES + id + "/intervals"), """
            {"intervals":[{"round":1,"days":0}]}
            """, 200);
        assertThat(adjusted.path("rounds").path(0).path("dueDate").asString()).isEqualTo(YESTERDAY);
        data(post(SEQUENCES + id + "/resume"), null, 200);
        assertThat(due()).containsExactly(id);
        data(post(SEQUENCES + id + "/end"), null, 200);
        send(post(SEQUENCES + id + "/append-round"), "{\"days\":2}", 409);
        assertThat(due()).isEmpty();
        assertThat(data(get(TASK), null, 200).path("review").path("sequences").size()).isEqualTo(2);
    }

    @Test
    void crossDayMultiScopeBatchDeletesOnlyPassFactsAndProtectsRoundOrder() throws Exception {
        String whole = sequenceId(learning(null, "2026-11-15", 201));
        String topic = sequenceId(learning("Read View", YESTERDAY, 201));
        activity(140L, YESTERDAY, whole, 1);
        activity(141L, TODAY, topic, 2);
        db.update("""
            INSERT INTO execution_segment (id, unplanned_activity_id, business_date, started_at, ended_at,
                created_at, updated_at) VALUES (150, 140, ?, ?, ?, ?, ?)
            """, YESTERDAY, NOW - DAY_MILLIS, NOW - 60_000, NOW, NOW);
        db.update("UPDATE business_day SET published_at = ? WHERE business_date = ?", NOW, TODAY);
        db.update("""
            INSERT INTO plan_item (id, business_date, kind, task_id, activity_tag_id, review_sequence_id,
                review_round, start_at, end_at, created_at, updated_at)
            SELECT 142, ?, 'REVIEW', 120, id, ?, 3, ?, ?, ?, ? FROM activity_tag WHERE builtin_code = 'STUDY'
            """, TODAY, Long.parseLong(whole), NOW, NOW + 3_600_000, NOW, NOW);
        long crossDayStart = NOW - DAY_MILLIS - 60_000;
        db.update("""
            INSERT INTO execution_segment (id, plan_item_id, business_date, started_at, ended_at,
                created_at, updated_at) VALUES (152, 142, ?, ?, ?, ?, ?)
            """, YESTERDAY, crossDayStart, crossDayStart + 30_000, NOW, NOW);
        String request = """
            {"carrier":{"unplannedActivityId":"140"},"execution":{},
             "additionalCoverage":[{"reviewSequenceId":"%s","round":1}]}
            """.formatted(topic);
        JsonNode preview = data(post(passPath(whole, 1) + "/preview"), "{\"unplannedActivityId\":\"140\"}", 200);
        assertThat(preview.path("completionBusinessDate").asString()).isEqualTo(TODAY);
        JsonNode passed = data(post(passPath(whole, 1)), request, 201);
        assertThat(passed.path("rounds").path(0).path("dueDate").asString()).isEqualTo("2026-11-16");
        assertThat(passed.path("rounds").path(0).path("passBusinessDate").asString()).isEqualTo(TODAY);
        assertThat(passed.path("rounds").path(1).path("dueDate").asString()).isEqualTo("2026-11-22");
        assertThat(integer("SELECT COUNT(*) FROM review_pass")).isEqualTo(2);
        assertThat(integer("SELECT COUNT(DISTINCT batch_id) FROM review_pass")).isEqualTo(1);
        assertThat(integer("SELECT COUNT(*) FROM review_pass WHERE actual_completion_business_date = '" + TODAY + "'"))
            .isEqualTo(2);
        JsonNode earlierReview = data(get("/api/days/" + YESTERDAY + "/review"), null, 200);
        assertThat(earlierReview.path("summary").path("reviewActualSeconds").asLong()).isEqualTo(86_370);
        assertThat(earlierReview.path("summary").path("totalActualSeconds").asLong()).isEqualTo(86_370);
        assertThat(earlierReview.path("actualSegments")).hasSize(2);
        JsonNode crossDay = earlierReview.path("actualSegments").path(0);
        JsonNode sameDay = earlierReview.path("actualSegments").path(1);
        assertThat(crossDay.path("segmentId").asString()).isEqualTo("152");
        assertThat(crossDay.path("ownerBusinessDate").asString()).isEqualTo(TODAY);
        assertThat(sameDay.path("segmentId").asString()).isEqualTo("150");
        assertThat(sameDay.has("ownerBusinessDate")).isFalse();
        JsonNode completionDay = data(get("/api/days/" + TODAY + "/review"), null, 200);
        assertThat(completionDay.path("summary").path("reviewActualSeconds").isNull()).isTrue();
        JsonNode scopes = data(get(TASK), null, 200).path("review").path("sequences");
        assertThat(scopes).allMatch(scope -> scope.path("rounds").path(0).path("investments").size() == 1);

        data(post(passPath(topic, 2)), "{\"carrier\":{\"unplannedActivityId\":\"141\"}}", 201);
        assertThat(send(post(passPath(whole, 1) + "/undo"), null, 409).path("code").asString())
            .isEqualTo("LATER_ROUND_PASSED");
        assertThat(integer("SELECT COUNT(*) FROM review_pass")).isEqualTo(3);
        data(post(passPath(topic, 2) + "/undo"), null, 200);
        List<Map<String, Object>> slots = db.queryForList("SELECT * FROM execution_segment");
        List<Map<String, Object>> carriers = db.queryForList("SELECT * FROM unplanned_activity");
        JsonNode undone = data(post(passPath(topic, 1) + "/undo"), null, 200);
        assertThat(undone.path("rounds").path(1).path("dueDate").isNull()).isTrue();
        assertThat(integer("SELECT COUNT(*) FROM review_pass")).isZero();
        assertThat(db.queryForList("SELECT * FROM execution_segment")).isEqualTo(slots);
        assertThat(db.queryForList("SELECT * FROM unplanned_activity")).isEqualTo(carriers);
        assertThat(carriers.getFirst().get("execution_result")).isEqualTo("COMPLETED");
        data(post(passPath(whole, 1)), request, 201);
        assertThat(integer("SELECT COUNT(*) FROM review_pass")).isEqualTo(2);

        db.update("""
            INSERT INTO execution_segment (id, unplanned_activity_id, business_date, started_at, ended_at,
                created_at, updated_at) VALUES (151, 141, ?, ?, ?, ?, ?)
            """, TODAY, NOW - 500, NOW, NOW, NOW);
        JsonNode roundedEffort = data(get("/api/days/" + TODAY + "/review"), null, 200)
            .path("summary").path("reviewActualSeconds");
        assertThat(roundedEffort.isIntegralNumber()).isTrue();
        assertThat(roundedEffort.asLong()).isZero();
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void confirmedCompletionDateIsProtectedForBothCarrierTypes(boolean planned) throws Exception {
        String sequence = sequenceId(learning(null, "2026-11-15", 201));
        if (planned) {
            db.update("UPDATE business_day SET published_at = ? WHERE business_date = ?", NOW, YESTERDAY);
            db.update("""
                INSERT INTO plan_item (id, business_date, kind, task_id, activity_tag_id, review_sequence_id,
                    review_round, start_at, end_at, created_at, updated_at)
                SELECT 142, ?, 'REVIEW', 120, id, ?, 1, ?, ?, ?, ? FROM activity_tag WHERE builtin_code = 'STUDY'
                """, YESTERDAY, Long.parseLong(sequence), NOW - DAY_MILLIS, NOW - DAY_MILLIS + 60_000, NOW, NOW);
        } else {
            activity(140L, YESTERDAY, sequence, 1);
        }
        db.update("""
            INSERT INTO execution_segment (id, plan_item_id, unplanned_activity_id, business_date, started_at,
                ended_at, created_at, updated_at) VALUES (150, ?, ?, ?, ?, ?, ?, ?)
            """, planned ? 142L : null, planned ? null : 140L, YESTERDAY, NOW - DAY_MILLIS, NOW - 60_000, NOW, NOW);
        String carrier = planned ? "{\"planItemId\":\"142\"}" : "{\"unplannedActivityId\":\"140\"}";
        data(post(passPath(sequence, 1)), "{\"carrier\":" + carrier + "}", 201);

        String segment = "/api/execution-segments/150";
        data(patch(segment), """
            {"baseVersion":0,"timeRange":{"start":{"local":"%sT12:00"},"end":{"local":"%sT11:30"}}}
            """.formatted(YESTERDAY, TODAY), 200);
        assertThat(send(post(segment + "/void"), "{\"baseVersion\":1}", 409).path("code").asString())
            .isEqualTo("ACTIVITY_HAS_REVIEW_PASS");
        assertThat(db.queryForObject("SELECT actual_completion_business_date FROM review_pass", String.class))
            .isEqualTo(TODAY);
        assertThat(integer("SELECT COUNT(*) FROM execution_segment WHERE id=150 AND voided_at IS NULL")).isOne();
    }

    @Test
    void concurrentPassRequestsAdvanceTheCurrentRoundOnlyOnce() throws Exception {
        String sequence = sequenceId(learning(null, YESTERDAY, 201));
        activity(140L, TODAY, sequence, 1);
        activity(141L, TODAY, sequence, 1);
        String path = passPath(sequence, 1);
        CyclicBarrier start = new CyclicBarrier(2);
        try (ExecutorService workers = new ThreadPoolExecutor(2, 2, 0, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(2), Thread.ofPlatform().name("pass-round-", 0).factory())) {
            Future<MockHttpServletResponse> first = workers.submit(() -> passAfter(start, path, 140));
            Future<MockHttpServletResponse> second = workers.submit(() -> passAfter(start, path, 141));
            MockHttpServletResponse alpha = first.get(10, TimeUnit.SECONDS);
            MockHttpServletResponse beta = second.get(10, TimeUnit.SECONDS);
            assertThat(List.of(alpha.getStatus(), beta.getStatus())).containsExactlyInAnyOrder(201, 409);
            MockHttpServletResponse loser = alpha.getStatus() == 409 ? alpha : beta;
            assertThat(json.readTree(loser.getContentAsByteArray()).path("code").asString())
                .isEqualTo("REVIEW_ROUND_ALREADY_PASSED");
            assertThat(integer("SELECT count(*) FROM review_pass")).isEqualTo(1);
            assertThat(integer("SELECT count(*) FROM unplanned_activity WHERE execution_result='COMPLETED'"))
                .isEqualTo(1);
        }
    }

    private MockHttpServletResponse passAfter(CyclicBarrier start, String path, long activity) throws Exception {
        start.await(5, TimeUnit.SECONDS);
        return mvc.perform(post(path).header("Host", "localhost").header("X-Planloom-Request", "1")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"carrier\":{\"unplannedActivityId\":\"%d\"},\"execution\":{}}".formatted(activity)))
            .andReturn().getResponse();
    }

    @Test
    void naturalEndUsesEffectivePassesAndTaskDeletionKeepsHistory() throws Exception {
        String whole = sequenceId(learning(null, YESTERDAY, 201));
        activity(140L, TODAY, whole, 5);
        activity(141L, TODAY, whole, 6);
        String body = "{\"carrier\":{\"unplannedActivityId\":\"140\"}}";
        assertThat(send(post(passPath(whole, 5)), body, 409).path("code").asString())
            .isEqualTo("REVIEW_ROUND_NOT_CURRENT");
        for (int round = 1; round < LAST_DEFAULT_ROUND; round++) {
            long carrier = 130L + round;
            activity(carrier, YESTERDAY, whole, round);
            data(post(passPath(whole, round)),
                "{\"carrier\":{\"unplannedActivityId\":\"%s\"}}".formatted(carrier), 201);
        }
        JsonNode ended = data(post(passPath(whole, 5)), body, 201);
        assertThat(ended.path("status").asString()).isEqualTo("ENDED");
        assertThat(ended.path("allowedActions").size()).isEqualTo(1);
        assertThat(ended.path("allowedActions").path(0).asString()).isEqualTo("APPEND_ROUND");
        assertThat(db.queryForObject("SELECT status FROM review_sequence", String.class)).isEqualTo("ACTIVE");
        send(post(SEQUENCES + whole + "/pause"), null, 409);
        JsonNode undone = data(post(passPath(whole, 5) + "/undo"), null, 200);
        assertThat(undone.path("status").asString()).isEqualTo("ACTIVE");
        data(post(passPath(whole, 5)), body, 201);
        JsonNode continued = data(post(SEQUENCES + whole + "/append-round"), "{\"days\":0}", 200);
        assertThat(continued.path("status").asString()).isEqualTo("ACTIVE");
        assertThat(continued.path("rounds").path(5).path("dueDate").asString()).isEqualTo(TODAY);
        assertThat(due()).containsExactly(whole);

        send(delete(TASK), null, 200);
        assertThat(due()).isEmpty();
        assertThat(integer("SELECT COUNT(*) FROM review_pass")).isEqualTo(5);
        assertThat(db.queryForObject("SELECT task_name FROM review_sequence WHERE task_id IS NULL", String.class))
            .isEqualTo("温习原理");
        JsonNode history = data(get("/api/days/" + TODAY), null, 200);
        assertThat(history.toString()).contains("温习原理");
    }

    private JsonNode learning(String topic, String date, int expected) throws Exception {
        ObjectNode body = json.createObjectNode().put("businessDate", date).put("content", "已学习");
        if (topic != null) {
            body.put("topic", topic);
        }
        return data(put(TASK + "/learning-completion"), body.toString(), expected);
    }

    private List<String> due() throws Exception {
        return data(get("/api/review-rounds/due").param("date", TODAY), null, 200).path("items").valueStream()
            .map(RepetitionV30Test::sequenceId).toList();
    }

    private static String sequenceId(JsonNode sequence) {
        return sequence.path("reviewSequenceId").asString();
    }

    private void activity(long id, String date, String sequence, int round) {
        db.update("""
            INSERT INTO unplanned_activity (id, business_date, name, task_id, activity_tag_id, review_sequence_id,
                review_round, created_at, updated_at)
            SELECT ?, ?, '复习投入', 120, id, ?, ?, ?, ? FROM activity_tag WHERE builtin_code = 'STUDY'
            """, id, date, Long.parseLong(sequence), round, NOW, NOW);
    }

    private static String passPath(String sequence, int round) {
        return SEQUENCES + sequence + "/rounds/" + round + "/pass";
    }

    private int integer(String sql) {
        return db.queryForObject(sql, Integer.class);
    }

    private JsonNode data(MockHttpServletRequestBuilder request, String body, int expected) throws Exception {
        return send(request, body, expected).path("data");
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
