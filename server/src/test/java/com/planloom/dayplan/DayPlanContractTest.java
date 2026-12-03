package com.planloom.dayplan;

import com.planloom.IsolatedWorkspace;
import com.planloom.SqlObservation;
import com.planloom.config.RoutingDataSource;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.stream.IntStream;
import javax.sql.DataSource;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.sqlite.SQLiteConnection;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * 通过 MockMvc 和真实 SQLite 验证日计划草稿、发布、版本历史及跨日执行的外部行为。
 *
 * @author silas
 * @since 2026-11-20
 */
@SpringBootTest
@Import(SqlObservation.class)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class DayPlanContractTest {
    /**
     * MockMvc 同源请求使用的 Host。
     */
    private static final String HOST = "127.0.0.1:18095";
    /**
     * 获取 CSRF Cookie 的健康检查路径。
     */
    private static final String HEALTH = "/api/health";
    /**
     * 选定固定业务日期的日计划请求路径。
     */
    private static final String DAY = "/api/days/2026-11-20";
    /**
     * 该业务日期的草稿请求路径。
     */
    private static final String DRAFT = DAY + "/draft";
    /**
     * 由 MCP 提交的不含计划项的初始草稿请求体。
     */
    private static final String AI_EMPTY = """
        {"draftId":null,"baseDraftVersion":null,"aiSummary":"安排","unscheduledTasks":[],"items":[]}
        """;

    /**
     * 读取活动标签列表使用的请求路径。
     */
    private static final String ACTIVITY_TAGS = "/api/activity-tags";
    /**
     * 列表响应中保存条目的字段。
     */
    private static final String ITEMS = "items";
    /**
     * 发布、新增、移动和移除生成的计划版本数。
     */
    private static final int PLAN_HISTORY_VERSION_COUNT = 4;

    /** 写连接池容量，用于观察两个复习确认的锁交错。 */
    private static final int WRITE_POOL_SIZE = 4;

    /** 等待 SQLite 复习确认同步点的时限。 */
    private static final int REVIEW_LOCK_SECONDS = 8;
    /** 统计属性中同一秒的不同切分数量。 */
    private static final int SECOND_PARTITIONS = 8;
    /** 跨日容量属性的单侧分钟范围。 */
    private static final List<Integer> CROSS_BOUNDARY_MINUTES = List.of(1, 5, 10, 20);
    /** 复盘大批量样本新增的正式计划项。 */
    private static final int REVIEW_ADDITIONAL_ITEMS = 10;

    /** 复盘只读查询所允许的常见 SQL 起始词。 */
    private static final String STATS_PLAN_QUERY = "from day_plan p";
    private static final Pattern EXPLAIN_INDEX = Pattern.compile("INDEX ([a-zA-Z_0-9]+)");
    private static final Pattern READ_SQL = Pattern.compile("^(select|with)\\b");

    /** 读事务中直接前置任务批量查询的 SQL 前缀。 */
    private static final String TASK_PREDECESSOR_READ = "select dep.task_id";

    @TempDir
    static Path home;
    @Autowired
    MockMvc mvc;
    @Autowired
    JsonMapper json;
    @Autowired
    SqlObservation queries;
    @Autowired
    Environment environment;
    @Autowired
    RoutingDataSource routing;
    private Cookie csrf;
    private String bearer;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        Path caseHome = Files.createTempDirectory(home, "dayplan-");
        Files.writeString(caseHome.resolve("config.json"),
            new JsonMapper()
                .writeValueAsString(Map.of("port", 18095, "workspace", caseHome.resolve("space").toString())));
        clock(caseHome, "2026-11-19T12:00:00Z");
        properties.add("PLANLOOM_HOME", caseHome::toString);
    }

    @Test
    void dueReviewRoundReadsUseFixedQueryCountAndOneDeferredSnapshot() throws Exception {
        int batchSize = 24;
        ObjectNode input = json.createObjectNode().put("name", "复习归属");
        ArrayNode definitions = input.putArray("tasks");
        for (int index = 0; index < batchSize; index++) {
            definitions.addObject().put("clientRef", "review-" + index).put("name", "复习 " + index)
                .put("needsReview", true).putObject("attribution");
        }
        JsonNode taskIds = write(post("/api/goals"), "due-review", json.writeValueAsString(input), true)
            .data().path("idMappings");
        completeForReview(taskIds.path(0).path("id").asString());
        String one = measureDueReviews();
        for (int index = 1; index < batchSize; index++) {
            completeForReview(taskIds.path(index).path("id").asString());
        }
        String many = measureDueReviews();

        assertThat("单轮 " + one + "\n多轮 " + many + "\n").isEqualTo("""
            单轮 HTTP 200，1 轮，查询 6，连接 1，[DEFERRED/false/true]
            多轮 HTTP 200，24 轮，查询 6，连接 1，[DEFERRED/false/true]
            """);
    }

    private String completeForReview(String taskId) throws Exception {
        String path = "/api/tasks/" + taskId + "/complete";
        String basis = write(post(path + "/preview"), "preview-" + taskId, "{\"baseVersion\":0}", false)
            .data().path("previewBasis").asString();
        ObjectNode command = json.createObjectNode().put("baseVersion", 0).put("previewBasis", basis);
        Reply response = write(post(path), "complete-" + taskId, json.writeValueAsString(command), false);
        if (response.status() != HttpStatus.OK.value()) {
            throw new IllegalStateException(response.body().toString());
        }
        return response.data().path("reviewSequenceId").asString();
    }

    private String measureDueReviews() throws Exception {
        Set<String> modes = new LinkedHashSet<>();
        SqlObservation.Sample<Reply> read = queries.measure(
            () -> read(get("/api/review-rounds/due").param("date", "2026-11-20")), sql -> true, statement -> {
                Connection connection = statement.connection();
                try {
                    modes.add(connection.unwrap(SQLiteConnection.class).getCurrentTransactionMode() + "/"
                        + connection.getAutoCommit() + "/"
                        + TransactionSynchronizationManager.isCurrentTransactionReadOnly());
                } catch (SQLException failure) {
                    throw new IllegalStateException(failure);
                }
            });
        return "HTTP " + read.response().status() + "，"
            + read.response().data().path("total").asInt() + " 轮，查询 " + read.statements() + "，连接 "
            + read.connections() + "，" + modes;
    }

    @Test
    void concurrentReviewPassWritesAdvanceOnlyOnce() throws Exception {
        String task = write(post("/api/tasks"), "concurrent-pass-task",
            "{\"name\":\"并发达标\",\"needsReview\":true}", true).data().path("taskId").asString();
        String sequence = completeForReview(task);
        clock(caseHome(), "2026-11-20T12:00:00Z");
        String tag = read(get(ACTIVITY_TAGS)).data().path(ITEMS).valueStream()
            .filter(row -> "REVIEW".equals(row.path("builtinCode").asString())).findFirst().orElseThrow()
            .path("activityTagId").asString();
        String activity = write(post(DAY + "/unplanned-activities"), "concurrent-pass-activity", """
            {"name":"达标练习","taskId":"%s","activityTagId":"%s","review":{"reviewSequenceId":"%s","round":1}}
            """.formatted(task, tag, sequence), false).data().path("unplannedActivityId").asString();
        String passPath = "/api/review-sequences/" + sequence + "/rounds/1/pass";
        String pass = "{\"baseVersion\":0,\"carrier\":{\"unplannedActivityId\":\"" + activity + "\"}}";
        CountDownLatch firstOwnedLock = new CountDownLatch(1);
        CountDownLatch secondSawLock = new CountDownLatch(1);
        CountDownLatch firstReturned = new CountDownLatch(1);
        observeReviewPassLock(secondSawLock, firstReturned);
        try (ExecutorService workers = new ThreadPoolExecutor(2, 2, 0, TimeUnit.SECONDS, new LinkedBlockingQueue<>(),
            worker -> new Thread(worker, "review-pass-race"))) {
            Future<Reply> first = workers.submit(() -> {
                try {
                    return queries.measure(() -> write(post(passPath), "first-pass", pass, false),
                        sql -> sql.startsWith("insert into review_pass"), statement -> {
                            firstOwnedLock.countDown();
                            awaitReviewPass(secondSawLock);
                        }).response();
                } finally {
                    firstReturned.countDown();
                }
            });
            if (!firstOwnedLock.await(REVIEW_LOCK_SECONDS, TimeUnit.SECONDS)) {
                throw new IllegalStateException("首个达标请求没有进入写入: " + first.get(1, TimeUnit.SECONDS).body());
            }
            Future<Reply> second = workers.submit(() -> write(post(passPath), "second-pass", pass, false));
            Reply winner = first.get(12, TimeUnit.SECONDS);
            Reply loser = second.get(12, TimeUnit.SECONDS);
            JsonNode sequenceView = read(get("/api/tasks/" + task)).data().path("review").path("sequences").path(0);
            long passes;
            try (
                Connection connection =
                    DriverManager.getConnection("jdbc:sqlite:" + caseHome().resolve("space/planloom.db"));
                PreparedStatement statement = connection.prepareStatement("SELECT count(*) FROM review_pass");
                ResultSet result = statement.executeQuery()) {
                result.next();
                passes = result.getLong(1);
            }
            assertThat("""
                写锁交错 %b
                首次 %d，后续 %d %s
                序列版本 %s，第 1 轮 %s，第 2 轮 %s，达标行 %d
                """.formatted(secondSawLock.getCount() == 0, winner.status(), loser.status(),
                loser.body().path("code").asString(), sequenceView.path("version").asString(),
                sequenceView.path("rounds").path(0).path("passBusinessDate").asString(),
                sequenceView.path("rounds").path(1).path("dueDate").asString(), passes)).isEqualTo("""
                    写锁交错 true
                    首次 201，后续 409 REVIEW_ROUND_ALREADY_PASSED
                    序列版本 1，第 1 轮 2026-11-20，第 2 轮 2026-11-23，达标行 1
                    """);
        }

        verifyDuplicateReviewPassRollsBack(task, sequence, tag);
    }

    private void verifyDuplicateReviewPassRollsBack(String task, String sequence, String tag) throws Exception {
        clock(caseHome(), "2026-11-23T12:00:00Z");
        String next = write(post("/api/days/2026-11-23/unplanned-activities"), "duplicate-pass-activity", """
            {"name":"达标练习第二轮","taskId":"%s","activityTagId":"%s","review":{"reviewSequenceId":"%s","round":2}}
            """.formatted(task, tag, sequence), false).data().path("unplannedActivityId").asString();
        String nextPath = "/api/review-sequences/" + sequence + "/rounds/2/pass";
        String command = "{\"baseVersion\":1,\"carrier\":{\"unplannedActivityId\":\"" + next + "\"}}";
        Reply rejected = queries.measure(() -> write(post(nextPath), "index-conflict-pass", command, false),
            sql -> sql.startsWith("insert into review_pass"),
            statement -> occupySecondPassSlot(statement.connection(), sequence, next)).response();
        JsonNode sequenceView = read(get("/api/tasks/" + task)).data().path("review").path("sequences").path(0);
        try (
            Connection connection =
                DriverManager.getConnection("jdbc:sqlite:" + caseHome().resolve("space/planloom.db"));
            PreparedStatement statement = connection.prepareStatement("""
                SELECT (SELECT count(*) FROM review_pass),
                       (SELECT count(*) FROM operation_record WHERE operation_type = 'CONFIRM_REVIEW_PASS'),
                       (SELECT count(*) FROM idempotency_record WHERE idempotency_key = 'index-conflict-pass')
                """);
            ResultSet result = statement.executeQuery()) {
            result.next();
            assertThat("""
                索引冲突 HTTP %d %s
                序列版本 %s，达标行 %d，确认操作 %d，失败幂等记录 %d
                """.formatted(rejected.status(), rejected.body().path("code").asString(),
                sequenceView.path("version").asString(), result.getLong(1), result.getLong(2), result.getLong(3)))
                .isEqualTo("""
                    索引冲突 HTTP 409 REVIEW_ROUND_ALREADY_PASSED
                    序列版本 1，达标行 1，确认操作 1，失败幂等记录 0
                    """);
        }
    }

    private static void occupySecondPassSlot(Connection connection, String sequence, String activity) {
        try (PreparedStatement statement = connection.prepareStatement("""
            INSERT INTO review_pass (id, review_sequence_id, round_no, unplanned_activity_id,
                completion_business_date, confirmed_at, operation_id)
            SELECT -1, ?, 2, ?, '2026-11-23', occurred_at, id FROM operation_record
            WHERE operation_type = 'CONFIRM_REVIEW_PASS' ORDER BY id DESC LIMIT 1
            """)) {
            statement.setLong(1, Long.parseLong(sequence));
            statement.setLong(2, Long.parseLong(activity));
            statement.executeUpdate();
        } catch (SQLException error) {
            throw new IllegalStateException(error);
        }
    }

    private void observeReviewPassLock(CountDownLatch waited, CountDownLatch released) throws SQLException {
        DataSource source = routing.getResolvedDataSources().get(false);
        IsolatedWorkspace.observeWriteLocks(source, WRITE_POOL_SIZE, () -> {
            waited.countDown();
            awaitReviewPass(released);
        });
    }

    private static void awaitReviewPass(CountDownLatch latch) {
        try {
            if (!latch.await(REVIEW_LOCK_SECONDS, TimeUnit.SECONDS)) {
                throw new IllegalStateException("复习达标同步点超时");
            }
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(error);
        }
    }

    @Test
    void reviewReadsGrowingPlanInOneReadOnlySnapshotAtTheRequestTime() throws Exception {
        String tag = enableAndConfigure();
        String draftId = lifeDraft(tag).path("draftId").asString();
        write(post("/api/drafts/" + draftId + "/publish"), "publish", "{\"baseDraftVersion\":0}", false);
        clock(caseHome(), "2026-11-20T12:00:00Z");
        String path = DAY + "/review";
        SqlObservation.Sample<Reply> one = queries.measure(() -> read(get(path)), sql -> true);
        for (int number = 0; number < REVIEW_ADDITIONAL_ITEMS; number++) {
            int hour = number + 11;
            String from = "%02d:00".formatted(hour);
            String to = "%02d:30".formatted(hour);
            write(post(DAY + "/plan-items"), "review-item-" + number, """
                {"basePlanVersion":%d,"kind":"LIFE","activityTagId":"%s","timeRange":%s}
                """.formatted(number, tag, range(from, to)), false);
        }
        Set<String> modes = new LinkedHashSet<>();
        List<String> writes = new ArrayList<>();
        SqlObservation.Sample<Reply> many = queries.measure(() -> read(get(path)), sql -> true, statement -> {
            Connection connection = statement.connection();
            try {
                boolean first = modes.isEmpty();
                modes.add(connection.unwrap(SQLiteConnection.class).getCurrentTransactionMode() + "/"
                    + connection.getAutoCommit() + "/"
                    + TransactionSynchronizationManager.isCurrentTransactionReadOnly());
                if (first) {
                    clock(caseHome(), "2026-11-21T12:00:00Z");
                }
                if (!READ_SQL.matcher(statement.sql()).find()) {
                    writes.add(statement.sql());
                }
            } catch (SQLException failure) {
                throw new IllegalStateException(failure);
            } catch (IOException failure) {
                throw new UncheckedIOException(failure);
            }
        });
        Reply afterBoundary = read(get(path));
        assertThat("""
            HTTP: %d → %d
            items: %d → %d
            extra queries: %d
            connection/mode: %d/%s
            mutating statements: %s
            relation: %s → %s
            """.formatted(one.response().status(), many.response().status(), one.response().data().path(ITEMS).size(),
            many.response().data().path(ITEMS).size(), many.statements() - one.statements(), many.connections(), modes,
            writes, many.response().data().path("day").path("relation").asString(),
            afterBoundary.data().path("day").path("relation").asString())).isEqualTo("""
                HTTP: 200 → 200
                items: 1 → 11
                extra queries: 0
                connection/mode: 1/[DEFERRED/false/true]
                mutating statements: []
                relation: TODAY → PAST
                """);
    }

    @Test
    void statsShareUsesCombinedDurationAcrossWholeSecondBoundary() throws Exception {
        JsonNode draft = lifeDraft(enableAndConfigure());
        String draftId = draft.path("draftId").asString();
        write(post("/api/drafts/" + draftId + "/publish"), "publish", "{\"baseDraftVersion\":0}", false);
        String itemId = draft.path(ITEMS).path(0).path("planItemId").asString();
        List<Integer> fixedTrace = List.of(1, 5, 99, 250, 600, 44, 1, 999, 1, 1000);
        List<Integer> durations = new ArrayList<>(fixedTrace);
        for (int i = 1; i <= SECOND_PARTITIONS; i++) {
            int prefix = i * 73;
            durations.add(prefix);
            durations.add(1000 - prefix);
        }
        List<String> observed = new ArrayList<>();
        List<String> counterexamples = new ArrayList<>();
        Instant firstStart = Instant.parse("2026-11-20T10:00:00Z");
        long elapsedMillis = 0;
        for (int index = 0; index < durations.size(); index++) {
            int milliseconds = durations.get(index);
            elapsedMillis += milliseconds;
            Instant start = firstStart.plusSeconds(index * 60L);
            clock(caseHome(), start.toString());
            long itemVersion = read(get(DAY)).data().path(ITEMS).path(0).path("execution").path("version").asLong();
            Reply started = write(post("/api/plan-items/" + itemId + "/timer"), "start-" + index,
                "{\"baseVersion\":" + itemVersion + "}", false);
            String segment = started.data().path("segmentId").asString();
            clock(caseHome(), start.plusMillis(milliseconds).toString());
            Reply stopped = write(post("/api/execution-segments/" + segment + "/stop"), "stop-" + index,
                "{\"baseVersion\":0}", false);
            Reply stats = read(get("/api/stats"));
            JsonNode measures = stats.data().path("measures");
            String row = "%d ms: %d/%d/%d segments=%s total=%s share=%s".formatted(milliseconds, started.status(),
                stopped.status(), stats.status(), measures.path("recordedSegmentCount"),
                measures.path("totalActualSeconds"), measures.path("plannedActualShareBasisPoints"));
            long expectedSeconds = elapsedMillis / 1000;
            String expected = "%d ms: 201/200/200 segments=%d total=%d share=%s".formatted(milliseconds, index + 1,
                expectedSeconds, expectedSeconds == 0 ? "null" : "10000");
            if (!expected.equals(row)) {
                counterexamples.add("累计 " + elapsedMillis + " ms / 预期 " + expected + " / 实际 " + row);
            }
            if (index < fixedTrace.size()) {
                observed.add(row);
            }
        }

        observed.add("累计区间 " + durations.size() + " / 反例 " + counterexamples);
        assertThat(String.join("\n", observed) + "\n").isEqualTo("""
            1 ms: 201/200/200 segments=1 total=0 share=null
            5 ms: 201/200/200 segments=2 total=0 share=null
            99 ms: 201/200/200 segments=3 total=0 share=null
            250 ms: 201/200/200 segments=4 total=0 share=null
            600 ms: 201/200/200 segments=5 total=0 share=null
            44 ms: 201/200/200 segments=6 total=0 share=null
            1 ms: 201/200/200 segments=7 total=1 share=10000
            999 ms: 201/200/200 segments=8 total=1 share=10000
            1 ms: 201/200/200 segments=9 total=2 share=10000
            1000 ms: 201/200/200 segments=10 total=3 share=10000
            累计区间 26 / 反例 []
            """);
    }

    @Test
    void statsReadThousandsOfFactsUsingOneSnapshotAndDateIndexes() throws Exception {
        String tag = enableAndConfigure();
        String draftId = lifeDraft(tag).path("draftId").asString();
        write(post("/api/drafts/" + draftId + "/publish"), "publish", "{\"baseDraftVersion\":0}", false);
        populateStats(tag);
        clock(caseHome(), "2026-11-20T12:00:00Z");
        String path = "/api/stats";
        Set<String> statements = new LinkedHashSet<>();
        Set<String> modes = new LinkedHashSet<>();
        long started = System.nanoTime();
        SqlObservation.Sample<Reply> sample = queries.measure(() -> read(get(path)), sql -> true, statement -> {
            Connection connection = statement.connection();
            statements.add(statement.sql());
            try {
                modes.add(connection.unwrap(SQLiteConnection.class).getCurrentTransactionMode() + "/"
                    + connection.getAutoCommit() + "/"
                    + TransactionSynchronizationManager.isCurrentTransactionReadOnly());
                if (statement.sql().contains(STATS_PLAN_QUERY)) {
                    clock(caseHome(), "2026-11-21T12:00:00Z");
                }
            } catch (SQLException failure) {
                throw new IllegalStateException(failure);
            } catch (IOException failure) {
                throw new UncheckedIOException(failure);
            }
        });
        long elapsed = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
        System.getLogger(DayPlanContractTest.class.getName()).log(System.Logger.Level.INFO,
            "统计 4,800 条有效时段：{0} ms，{1} 条 SQL", elapsed, sample.statements());
        List<String> plan = explainStatsRead(statements);
        long writes = statements.stream().filter(sql -> !READ_SQL.matcher(sql).find()).count();
        JsonNode previous = sample.response().data();
        JsonNode next = read(get(path)).data();
        assertThat("""
            status: %d
            facts: %d / %d seconds / %d planned minutes
            queries: %d / %d writes
            connection/mode: %d / %s
            date: %s → %s
            indexes: %s
            """.formatted(sample.response().status(), previous.path("measures").path("recordedSegmentCount").asInt(),
            previous.path("measures").path("totalActualSeconds").asInt(),
            previous.path("measures").path("plannedMinutes").asInt(), sample.statements(), writes, sample.connections(),
            modes, previous.path("currentBusinessDate").asString(), next.path("currentBusinessDate").asString(), plan))
            .isEqualTo(
                """
                    status: 200
                    facts: 4800 / 144000 seconds / 60 planned minutes
                    queries: 9 / 0 writes
                    connection/mode: 1 / [DEFERRED/false/true]
                    date: 2026-11-20 → 2026-11-21
                    indexes: [sqlite_autoindex_day_plan_1, sqlite_autoindex_execution_segment_goal_1, sqlite_autoindex_plan_version_1]
                    """);
    }

    @Test
    void taskHistoryReadsLargeSamplesWithoutQueriesPerDateOrSegment() throws Exception {
        String tag = enableAndConfigure();
        String draftId = lifeDraft(tag).path("draftId").asString();
        write(post("/api/drafts/" + draftId + "/publish"), "history-publish", "{\"baseDraftVersion\":0}", false);
        String taskId = write(post("/api/tasks"), "history-task", "{\"name\":\"长期任务\"}", true)
            .data().path("taskId").asString();
        populateStats(tag);
        try (Connection connection = workspaceConnection(); PreparedStatement link = connection.prepareStatement(
            "UPDATE unplanned_activity SET task_id = ? WHERE id = 1")) {
            link.setString(1, taskId);
            link.executeUpdate();
        }
        String detailPath = "/api/tasks/" + taskId;
        String historyPath = detailPath + "/execution-history";
        SqlObservation.Sample<Reply> smallDetail = queries.measure(() -> read(get(detailPath)), sql -> true);
        SqlObservation.Sample<Reply> smallHistory = queries.measure(() -> read(get(historyPath)), sql -> true);
        try (Connection connection = workspaceConnection(); PreparedStatement link = connection.prepareStatement(
            "UPDATE unplanned_activity SET task_id = ?")) {
            link.setString(1, taskId);
            link.executeUpdate();
        }
        Set<String> statements = new LinkedHashSet<>();
        long detailStart = System.nanoTime();
        SqlObservation.Sample<Reply> detail =
            queries.measure(() -> read(get(detailPath)), sql -> true, statement -> statements.add(statement.sql()));
        long historyStart = System.nanoTime();
        SqlObservation.Sample<Reply> history =
            queries.measure(() -> read(get(historyPath)), sql -> true, statement -> statements.add(statement.sql()));
        long finished = System.nanoTime();
        System.getLogger(DayPlanContractTest.class.getName()).log(System.Logger.Level.INFO,
            "执行历史 4,800 条时段。详情 {0} ms/{1} 字节；分页 {2} ms/{3} 字节。详情 SQL {4}；分页 SQL {5}",
            TimeUnit.NANOSECONDS.toMillis(historyStart - detailStart),
            json.writeValueAsBytes(detail.response().body()).length,
            TimeUnit.NANOSECONDS.toMillis(finished - historyStart),
            json.writeValueAsBytes(history.response().body()).length,
            detail.statements(), history.statements());
        assertThat("""
            status: %d / %d
            detail: %d days of %d / %d seconds
            history: %d days of %d / %d segments on first day
            extra queries: %d / %d
            connections: %d / %d
            indexes: %s
            """.formatted(detail.response().status(), history.response().status(),
            detail.response().data().path("recentExecutionDays").size(),
            detail.response().data().path("executionDayCount").asInt(),
            detail.response().data().path("investment").path("ownActualSeconds").asInt(),
            history.response().data().path(ITEMS).size(), history.response().data().path("total").asInt(),
            history.response().data().path(ITEMS).path(0).path("entries").path(0).path("segments").size(),
            detail.statements() - smallDetail.statements(), history.statements() - smallHistory.statements(),
            detail.connections(), history.connections(), explainTaskHistory(statements, taskId))).isEqualTo("""
                status: 200 / 200
                detail: 7 days of 20 / 144000 seconds
                history: 14 days of 20 / 240 segments on first day
                extra queries: 0 / 0
                connections: 1 / 1
                indexes: [ix_execution_segment_started, ix_unplanned_activity_task]
                """);
    }

    private List<String> explainTaskHistory(Set<String> statements, String taskId) throws Exception {
        Set<String> indexes = new TreeSet<>();
        try (Connection connection = workspaceConnection()) {
            for (String query : statements) {
                boolean activities = query.contains("from unplanned_activity where task_id = ?");
                boolean segments = query.startsWith("select * from execution_segment") && query.contains("json_each");
                if (!activities && !segments) {
                    continue;
                }
                try (PreparedStatement explain = connection.prepareStatement("EXPLAIN QUERY PLAN " + query)) {
                    explain.setString(1, activities ? taskId : "[]");
                    if (segments) {
                        explain.setString(2, "[1,2,3,4,5,6,7]");
                    }
                    try (ResultSet rows = explain.executeQuery()) {
                        while (rows.next()) {
                            Matcher found = EXPLAIN_INDEX.matcher(rows.getString(4));
                            if (found.find() && found.group(1).startsWith("ix_")) {
                                indexes.add(found.group(1));
                            }
                        }
                    }
                }
            }
        }
        return List.copyOf(indexes);
    }

    private void populateStats(String activityTag) throws Exception {
        try (Connection connection = workspaceConnection(); Statement sql = connection.createStatement()) {
            sql.execute("PRAGMA foreign_keys = ON");
            connection.setAutoCommit(false);
            try (PreparedStatement day = connection.prepareStatement(
                """
                    INSERT INTO business_day (business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id)
                    SELECT ?, ?, ?, zone_id, boundary_time, id FROM day_boundary_setting ORDER BY effective_from_date LIMIT 1
                    """)) {
                LocalDate floor = LocalDate.parse("2026-11-01");
                LocalDate current = LocalDate.parse("2026-11-19");
                while (!current.isBefore(floor)) {
                    long start = current.atTime(4, 0).toInstant(ZoneOffset.UTC).toEpochMilli();
                    day.setString(1, current.toString());
                    day.setLong(2, start);
                    day.setLong(3, start + Duration.ofDays(1).toMillis());
                    day.executeUpdate();
                    current = current.minusDays(1);
                }
            }
            sql.executeUpdate("""
                INSERT INTO goal (id, name, created_at, updated_at) VALUES (100, '统计大样本', 0, 0)
                """);
            sql.executeUpdate("""
                INSERT INTO unplanned_activity (id, business_date, name, activity_tag_id, created_at, updated_at)
                SELECT row_number() OVER (ORDER BY business_date), business_date, '样本活动', %s, start_at, start_at
                FROM business_day WHERE business_date BETWEEN '2026-11-01' AND '2026-11-20'
                """.formatted(activityTag));
            sql.executeUpdate("""
                WITH RECURSIVE offsets(n) AS (VALUES(0) UNION ALL SELECT n + 1 FROM offsets WHERE n < 239)
                INSERT INTO execution_segment
                    (id, unplanned_activity_id, business_date, started_at, ended_at, created_at, updated_at)
                SELECT u.id * 1000 + n, u.id, u.business_date, u.created_at + n * 60000,
                    u.created_at + n * 60000 + 30000, u.created_at, u.updated_at
                FROM unplanned_activity u CROSS JOIN offsets
                """);
            sql.executeUpdate("INSERT INTO execution_segment_goal SELECT id, 100 FROM execution_segment");
            sql.execute("ANALYZE");
            connection.commit();
        }
    }

    private List<String> explainStatsRead(Set<String> statements) throws Exception {
        Set<String> indexes = new TreeSet<>();
        try (Connection connection = workspaceConnection()) {
            for (String query : statements) {
                if (!query.contains(STATS_PLAN_QUERY) && !query.contains("from execution_segment s")) {
                    continue;
                }
                try (PreparedStatement explain = connection.prepareStatement("EXPLAIN QUERY PLAN " + query)) {
                    explain.setString(1, "2026-06-01");
                    explain.setString(2, "2026-11-20");
                    try (ResultSet rows = explain.executeQuery()) {
                        while (rows.next()) {
                            Matcher found = EXPLAIN_INDEX.matcher(rows.getString(4));
                            if (found.find()) {
                                indexes.add(found.group(1));
                            }
                        }
                    }
                }
            }
        }
        return List.copyOf(indexes);
    }

    @Test
    void draftReadsTaskFactsInOneSnapshotAsTheItemCountGrows() throws Exception {
        enableAndConfigure();
        Reply empty = write(put(DRAFT), "task-initial", AI_EMPTY, true);
        String draftId = empty.data().path("draftId").asString();
        String items = "/api/drafts/" + draftId + "/items";
        String taskTag = read(get(ACTIVITY_TAGS)).data().path(ITEMS).valueStream()
            .filter(candidate -> "TASK".equals(candidate.path("category").asString()))
            .findFirst().orElseThrow().path("activityTagId").asString();
        String first = createDraftTask("前置任务", taskTag);
        String second = createDraftTask("后续任务", taskTag);

        Reply created = write(post(items), "task-first", taskItem(first, taskTag, 0, "08:00", "09:00"), false);
        SqlObservation.Sample<Reply> one = queries.measure(() -> read(get(DRAFT)), sql -> true);
        Reply appended = write(post(items), "task-second", taskItem(second, taskTag, 1, "09:00", "10:00"), false);
        Set<String> modes = new LinkedHashSet<>();
        SqlObservation.Sample<Reply> two = queries.measure(() -> read(get(DRAFT)), sql -> true, statement -> {
            Connection connection = statement.connection();
            try {
                modes.add(connection.unwrap(SQLiteConnection.class).getCurrentTransactionMode() + "/"
                    + connection.getAutoCommit() + "/"
                    + TransactionSynchronizationManager.isCurrentTransactionReadOnly());
                if (statement.sql().startsWith(TASK_PREDECESSOR_READ)) {
                    clock(caseHome(), "2026-11-21T12:00:00Z");
                }
            } catch (SQLException failure) {
                throw new IllegalStateException(failure);
            } catch (IOException failure) {
                throw new UncheckedIOException(failure);
            }
        });
        Reply next = read(get(DRAFT));
        List<String> titles = two.response().data().path(ITEMS).valueStream()
            .map(row -> row.path("kind").asString() + "/" + row.path("title").asString()
                + "/" + row.path("task").path("goalPath").size())
            .toList();

        assertThat("""
            saves: %d/%d
            task growth: %d → %d
            extra queries: %d
            connections and transaction mode: %d/%s
            expires within the request/next request: %s/%s
            projection: %s
            """.formatted(created.status(), appended.status(), one.response().data().path(ITEMS).size(),
            two.response().data().path(ITEMS).size(), two.statements() - one.statements(), two.connections(), modes,
            two.response().data().path("expired").asBoolean(), next.data().path("expired").asBoolean(), titles))
            .isEqualTo("""
                saves: 201/201
                task growth: 1 → 2
                extra queries: 0
                connections and transaction mode: 1/[DEFERRED/false/true]
                expires within the request/next request: false/true
                projection: [TASK/前置任务/0, TASK/后续任务/0]
                """);
    }

    @Test
    void ordinaryTaskAcrossBoundaryNeedsContinuousMatchingCapacity() throws Exception {
        String study = tagId("STUDY");
        String task = createDraftTask("跨日学习", study);
        saveTemplate(List.of(slot("04:00", "04:00", study, false)));
        String work = tagId("WORK");
        List<String> observed = new ArrayList<>();
        List<String> counterexamples = new ArrayList<>();
        LocalTime boundary = LocalTime.of(4, 0);
        LocalDate date = LocalDate.of(2026, 11, 21);
        for (int minutes : CROSS_BOUNDARY_MINUTES) {
            LocalTime from = boundary.minusMinutes(minutes);
            LocalTime to = boundary.plusMinutes(minutes);
            LocalTime gapEnd = boundary.plusMinutes(Math.max(1, minutes / 2));
            List<BoundarySchedule> schedules = List.of(
                new BoundarySchedule("有空档", gapEnd, study),
                new BoundarySchedule("标签不同", boundary, work),
                new BoundarySchedule("连续匹配", null, null),
                new BoundarySchedule("两侧独立匹配时段", boundary, study));
            for (BoundarySchedule schedule : schedules) {
                // 用分钟集合覆盖检查 UTC 的半开区间，不依赖生产服务如何合并时段。
                boolean canPublish = IntStream.range(0, minutes * 2)
                    .mapToObj(from::plusMinutes).allMatch(minute -> schedule.covers(minute, boundary, study));
                List<String> result = submitBoundaryDraft(date, task, study, from, to, schedule);
                String example = minutes + " 分钟 / " + schedule.label() + ": " + String.join("/", result);
                if (result.getLast().equals("201") != canPublish) {
                    counterexamples.add(example);
                }
                observed.add(example);
                date = date.plusDays(2);
            }
        }
        observed.add("覆盖模型反例 " + counterexamples);
        assertThat(String.join("\n", observed) + "\n").isEqualTo("""
            1 分钟 / 有空档: 201/422/SCHEDULING_CONFLICTS/[CAPACITY_EXCEEDED]
            1 分钟 / 标签不同: 201/422/SCHEDULING_CONFLICTS/[CAPACITY_EXCEEDED]
            1 分钟 / 连续匹配: 201/SUCCESS/[]/201
            1 分钟 / 两侧独立匹配时段: 201/201/SUCCESS/[]/201
            5 分钟 / 有空档: 201/422/SCHEDULING_CONFLICTS/[CAPACITY_EXCEEDED]
            5 分钟 / 标签不同: 201/422/SCHEDULING_CONFLICTS/[CAPACITY_EXCEEDED]
            5 分钟 / 连续匹配: 201/SUCCESS/[]/201
            5 分钟 / 两侧独立匹配时段: 201/201/SUCCESS/[]/201
            10 分钟 / 有空档: 201/422/SCHEDULING_CONFLICTS/[CAPACITY_EXCEEDED]
            10 分钟 / 标签不同: 201/422/SCHEDULING_CONFLICTS/[CAPACITY_EXCEEDED]
            10 分钟 / 连续匹配: 201/SUCCESS/[]/201
            10 分钟 / 两侧独立匹配时段: 201/201/SUCCESS/[]/201
            20 分钟 / 有空档: 201/422/SCHEDULING_CONFLICTS/[CAPACITY_EXCEEDED]
            20 分钟 / 标签不同: 201/422/SCHEDULING_CONFLICTS/[CAPACITY_EXCEEDED]
            20 分钟 / 连续匹配: 201/SUCCESS/[]/201
            20 分钟 / 两侧独立匹配时段: 201/201/SUCCESS/[]/201
            覆盖模型反例 []
            """);
    }

    private List<String> submitBoundaryDraft(LocalDate date, String task, String study, LocalTime from, LocalTime to,
        BoundarySchedule schedule) throws Exception {
        clock(caseHome(), date.minusDays(2) + "T12:00:00Z");
        List<String> observed = new ArrayList<>();
        if (schedule.start() != null) {
            String exception = """
                {"businessDate":"%s","slots":[{"start":{"local":"%sT%s"},"end":{"local":"%sT05:00"},
                "activityTagId":"%s","fixedOccupied":false}]}
                """.formatted(date, date, schedule.start(), date, schedule.tag());
            observed.add(Integer.toString(write(post("/api/schedule/exceptions"), date.toString(), exception, false)
                .status()));
        }
        String input = """
            {"draftId":null,"baseDraftVersion":null,"aiSummary":null,"unscheduledTasks":[],
             "items":[{"kind":"TASK","taskId":"%s","activityTagId":"%s","timeRange":{
             "start":{"local":"%sT%s"},"end":{"local":"%sT%s"}},"aiReason":null}]}
            """.formatted(task, study, date, from, date, to);
        Reply draft = write(put("/api/days/" + date.minusDays(1) + "/draft"), "cross-" + date, input, true);
        observed.add(Integer.toString(draft.status()));
        observed.add(draft.body().path("code").asString());
        observed.add(draft.body().path("schedulingConflicts").valueStream().map(row -> row.path("type").asString())
            .toList().toString());
        if (draft.status() == HttpStatus.CREATED.value()) {
            observed
                .add(Integer.toString(write(post("/api/drafts/" + draft.data().path("draftId").asString() + "/publish"),
                    "publish-" + date, "{\"baseDraftVersion\":0}", false).status()));
        }
        return observed;
    }

    /**
     * 次日例外只覆盖一个小时的模板片段，空开始表示使用默认全天模板。
     *
     * @author silas
     * @since 2026-12-01
     */
    private record BoundarySchedule(String label, LocalTime start, String tag) {
        private boolean covers(LocalTime minute, LocalTime boundary, String study) {
            return minute.isBefore(boundary) || start == null
                || (study.equals(tag) && !minute.isBefore(start) && minute.isBefore(LocalTime.of(5, 0)));
        }
    }

    private String createDraftTask(String name, String tag) throws Exception {
        Reply created = write(post("/api/tasks/independent"), "create-" + name, """
            {"name":"%s","activityTagId":"%s","priority":"MEDIUM"}
            """.formatted(name, tag), false);
        return created.data().path("taskId").asString();
    }

    private static String taskItem(String task, String tag, int version, String start, String end) {
        return """
            {"baseDraftVersion":%d,"kind":"TASK","taskId":"%s","activityTagId":"%s","timeRange":%s}
            """.formatted(version, task, tag, range(start, end));
    }

    @Test
    void staleDraftIdentityDoesNotAffectNewDraftAndPublishProducesVersionHistory() throws Exception {
        ArrayList<String> observations = new ArrayList<>();

        Reply emptyDraft = write(put(DRAFT), "initial", AI_EMPTY, true);
        String rejectedId = emptyDraft.data().path("draftId").asString();
        observations
            .add("initial draft: " + emptyDraft.status() + "/" + emptyDraft.data().path("draftVersion").asInt());
        Reply rejected = write(post("/api/drafts/" + rejectedId + "/reject"), "reject",
            "{\"baseDraftVersion\":0,\"reason\":\"请重新安排\"}", false);
        observations.add("reject: " + rejected.status() + "/" + rejected.data().path("status").asString());

        String tag = enableAndConfigure();
        String proposal = """
            {"draftId":null,"baseDraftVersion":null,"aiSummary":"安排","unscheduledTasks":[],
             "items":[{"kind":"LIFE","activityTagId":"%s","timeRange":%s,"aiReason":"第一项"}]}
            """.formatted(tag, range("10:00", "11:00"));
        Reply created = write(put(DRAFT), "replacement", proposal, true);
        String activeId = created.data().path("draftId").asString();
        observations.add("new draft: " + created.status() + "/" + created.data().path("draftVersion").asInt());
        Reply stale = write(post("/api/drafts/" + rejectedId + "/publish"), "stale", "{\"baseDraftVersion\":0}", false);
        JsonNode details = stale.body().path("draftChanged");
        observations.add("stale publish: " + stale.status() + "/" + stale.body().path("code").asString()
            + " requested=" + rejectedId.equals(details.path("requestedDraftId").asString())
            + " active=" + activeId.equals(details.path("currentDraftId").asString()));
        String single = measureDraftRead();
        write(post("/api/drafts/" + activeId + "/items"), "append",
            "{\"baseDraftVersion\":0,\"kind\":\"LIFE\",\"activityTagId\":\"" + tag + "\",\"timeRange\":"
                + range("08:00", "09:00") + "}",
            false);
        String multiple = measureDraftRead();
        observations.add("draft aggregate growth: " + single + " -> " + multiple);

        String draftItem = created.data().path(ITEMS).path(0).path("planItemId").asString();
        String draftItemPath = "/api/drafts/" + activeId + "/items/" + draftItem;
        Reply edited = write(patch(draftItemPath), "web-edit",
            "{\"baseDraftVersion\":0,\"timeRange\":" + range("10:15", "11:00") + "}", false);
        String aiEdit = """
            {"draftId":"%s","baseDraftVersion":2,"aiSummary":null,"unscheduledTasks":[],
             "items":[{"planItemId":"%s","kind":"LIFE","activityTagId":"%s","timeRange":%s,"aiReason":null}]}
            """.formatted(activeId, draftItem, tag, range("10:30", "11:00"));
        Reply aiUpdated = write(put(DRAFT), "ai-update", aiEdit, true);
        Reply staleField = write(patch(draftItemPath), "web-conflict",
            "{\"baseDraftVersion\":2,\"timeRange\":" + range("10:15", "11:15") + "}", false);
        JsonNode diff = aiUpdated.data().path(ITEMS).path(0);
        observations.add("draft edits: " + edited.status() + "/" + aiUpdated.status() + "/" + staleField.status()
            + " diff=" + diff.path("changes").path(0).path("sources").path(0).asString()
            + " adjudication=" + diff.path("adjudications").path(0).path("outcome").asString()
            + " conflict source=" + staleField.body().path("versionConflict").path("fields").path(0)
                .path("lastChange").path("channel").asString());
        String publishPath = "/api/drafts/" + activeId + "/publish";
        Reply published = write(post(publishPath), "publish", "{\"baseDraftVersion\":3}", false);
        Reply replayed = write(post(publishPath), "publish", "{\"baseDraftVersion\":3}", false);
        observations.add("published: " + published.status() + "/" + replayed.status()
            + " version=" + replayed.data().path("versionNo").asInt() + " items="
            + replayed.data().path("itemCount").asInt());

        observePublishedPlanAndHistory(observations);

        assertThat(String.join("\n", observations) + "\n").isEqualTo("""
            initial draft: 201/0
            reject: 200/REJECTED
            new draft: 201/0
            stale publish: 409/DRAFT_CHANGED requested=true active=true
            draft aggregate growth: items=1 queries=11 -> items=2 queries=11
            draft edits: 200/200/409 diff=AI adjudication=AI_CHANGED_WEB_EDIT conflict source=MCP
            published: 201/201 version=1 items=1
            deferred boundary: 200/SCHEDULED/2026-11-21
            published item: 用餐/NOT_STARTED
            plan writes: 200/200/200
            frozen: 409/PLAN_LAYER_FROZEN total=3 final=true change=MOVED first=PUBLISHED_FROM_DRAFT
            draft history: 2 rejected=请重新安排
            """);
    }

    @Test
    void failedPublishRollsBackAndConcurrentSameKeyCommitsOnlyOnce() throws Exception {
        String tag = enableAndConfigure();
        String draftId = write(put(DRAFT), "life-draft", """
            {"draftId":null,"baseDraftVersion":null,"aiSummary":"安排","unscheduledTasks":[],"items":[
            {"kind":"LIFE","activityTagId":"%s","timeRange":%s,"aiReason":"第一项"},
            {"kind":"LIFE","activityTagId":"%s","timeRange":%s,"aiReason":"第二项"}]}
            """.formatted(tag, range("10:00", "10:30"), tag, range("10:30", "11:00")), true)
            .data().path("draftId").asString();
        String publishPath = "/api/drafts/" + draftId + "/publish";
        String input = "{\"baseDraftVersion\":0}";

        String freeTag = tagId("FREE");
        JsonNode exception = write(post("/api/schedule/exceptions"), "replace-effective-schedule", """
            {"businessDate":"2026-11-20","slots":[{"start":null,"end":null,
              "activityTagId":"%s","fixedOccupied":false}]}
            """.formatted(freeTag), false).data();
        Reply guard = write(post(publishPath), "schedule-conflict", input, false);
        List<Long> initialFacts = publishFacts();
        String exceptionPath = "/api/schedule/exceptions/" + exception.path("exceptionId").asString();
        send(delete(exceptionPath).param("baseVersion", exception.path("version").asString())
            .header("Idempotency-Key", "restore-effective-schedule").cookie(csrf)
            .header("X-XSRF-TOKEN", csrf.getValue()));

        Reply failed;
        try (Connection connection = workspaceConnection(); Statement statement = connection.createStatement()) {
            statement.execute("""
                CREATE TRIGGER test_abort_publish BEFORE INSERT ON plan_version_item
                WHEN EXISTS (SELECT 1 FROM plan_version_item WHERE plan_version_id = NEW.plan_version_id)
                BEGIN SELECT RAISE(ABORT, 'TEST_ABORT_PUBLISH'); END
                """);
            try {
                failed = write(post(publishPath), "publish", input, false);
            } finally {
                statement.execute("DROP TRIGGER test_abort_publish");
            }
        }
        JsonNode draftAfterFailure = read(get(DRAFT)).data();
        List<Long> failedRows = publishFacts();

        List<Reply> concurrent;
        CyclicBarrier start = new CyclicBarrier(2);
        try (ExecutorService threads =
            new ThreadPoolExecutor(2, 2, 0L, TimeUnit.MILLISECONDS, new LinkedBlockingQueue<>(),
                Thread.ofPlatform().name("publish-race-", 0).factory())) {
            Future<Reply> first = threads.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                return write(post(publishPath), "publish", input, false);
            });
            Future<Reply> second = threads.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                return write(post(publishPath), "publish", input, false);
            });
            concurrent = List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS));
        }

        JsonNode history = read(get(DAY + "/draft-revisions")).data().path(ITEMS).path(0);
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
                latest schedule: 409/SCHEDULING_CONFLICTS_UNRESOLVED rows=[0, 0, 0, 0, 0, 0, 0]
                failed: 500/INTERNAL_ERROR
                active after failure: true/0
                publication rows after failure: [0, 0, 0, 0, 0, 0, 0]
                concurrent: [201, 201] versions=[1, 1]
                publication rows after retry: [1, 1, 1, 2, 1, 1, 2]
                draft status: PUBLISHED
                """);
    }

    @Test
    void mcpMoveAndWebMovesUseLatestPlanAndReplayOriginalReceipt() throws Exception {
        String tag = enableAndConfigure();
        write(post(DAY + "/plan"), "formal-reading", """
            {"items":[{"kind":"LIFE","activityTagId":"%s","timeRange":%s,"aiReason":null}]}
            """.formatted(tag, range("09:00", "10:00")), true);
        String reading = read(get(DAY)).data().path(ITEMS).path(0).path("planItemId").asString();
        Reply added = write(post(DAY + "/plan-items"), "add-walk", """
            {"basePlanVersion":0,"kind":"LIFE","activityTagId":"%s","timeRange":%s}
            """.formatted(tag, range("15:00", "16:00")), false);
        String walking = added.data().path("planItemId").asString();
        String changes = DAY + "/plan-item-changes";
        String move = """
            {"kind":"MOVE","planItemId":"%s","timeRange":%s}
            """.formatted(reading, range("10:00", "11:00"));
        Reply pending = write(post(changes + "/result"), "move-reading", move, true);
        Reply moved = write(post(changes), "move-reading", move, true);
        Reply movedOther = write(patch("/api/plan-items/" + walking), "move-walk",
            "{\"timeRange\":" + range("17:00", "18:00") + "}", false);
        JsonNode both = read(get(DAY)).data().path(ITEMS);
        Reply movedAgain = write(patch("/api/plan-items/" + reading), "move-reading-web",
            "{\"basePlanVersion\":1,\"timeRange\":" + range("12:00", "13:00") + "}", false);
        Reply replay = write(post(changes), "move-reading", move, true);
        Reply checked = write(post(changes + "/result"), "move-reading", move, true);
        Reply noChange = write(post(changes), "move-reading-same", """
            {"kind":"MOVE","planItemId":"%s","timeRange":%s}
            """.formatted(reading, range("12:00", "13:00")), true);
        JsonNode versions = read(get(DAY + "/plan-versions")).data();
        JsonNode current = read(get(DAY)).data().path(ITEMS);
        assertThat(String.join("\n",
            "uncommitted: " + pending.status() + "/" + pending.data(),
            "MCP: " + moved.status() + "/v" + moved.data().path("versionNo").asInt(),
            "Web: " + movedOther.status() + "/" + movedAgain.status(),
            "both: " + itemStarts(both),
            "replay: " + replay.status() + "/" + replay.data().equals(moved.data()) + "/"
                + java.util.Objects.equals(replay.operationId(), moved.operationId()),
            "receipt: " + checked.status() + "/" + checked.data().equals(moved.data()) + "/"
                + java.util.Objects.equals(checked.operationId(), moved.operationId()),
            "no-op: " + noChange.status() + "/" + noChange.data().path("versionNo"),
            "versions: " + versions.path("total").asInt(),
            "latest: " + itemStarts(current)) + "\n").isEqualTo("""
                uncommitted: 200/null
                MCP: 200/v3
                Web: 200/200
                both: [10:00, 17:00]
                replay: 200/true/true
                receipt: 200/true/true
                no-op: 200/null
                versions: 5
                latest: [12:00, 17:00]
                """);
    }

    private static List<String> itemStarts(JsonNode items) {
        List<String> times = new ArrayList<>();
        items.forEach(item -> times.add(clockTime(item.path("timeRange").path("startAt"))));
        return times;
    }

    @Test
    void mcpChangesEnforceSchedulingDateAndProtectedRemovalAgainstLatestFacts() throws Exception {
        String study = tagId("STUDY");
        String review = tagId("REVIEW");
        saveTemplate(List.of(slot("04:00", "12:00", study, false), slot("12:00", "14:00", review, false),
            slot("14:00", "15:00", study, true), slot("15:00", "04:00", study, false)));
        write(post(DAY + "/plan"), "empty-schedule", "{\"items\":[]}", true);
        String task = createDraftTask("可排程", study);
        String paused = createDraftTask("已暂停", study);
        write(post("/api/tasks/" + paused + "/pause"), "pause", "{\"baseVersion\":0}", true);
        String dependent = write(post("/api/tasks"), "dependent", """
            {"name":"有未完成前置","activityTagId":"%s","dependencies":[{"dependsOnTaskId":"%s"}]}
            """.formatted(study, task), true).data().path("taskId").asString();
        String reviewTask = write(post("/api/tasks"), "review-source", "{\"name\":\"复习原任务\",\"needsReview\":true}",
            true).data().path("taskId").asString();
        String sequence = completeForReview(reviewTask);

        String changes = DAY + "/plan-item-changes";
        String addTask = placement("TASK", study, task, "", "09:00", "10:00");
        Reply date = write(post("/api/days/2026-11-19/plan-item-changes"), "wrong-date", addTask, true);
        Reply pausedAdd = write(post(changes), "paused", placement("TASK", study, paused, "", "10:00", "11:00"), true);
        Reply dependencyAdd = write(post(changes), "blocked", placement("TASK", study, dependent, "", "10:00", "11:00"),
            true);
        Reply fixed = write(post(changes), "fixed", placement("TASK", study, task, "", "14:00", "15:00"), true);
        String reviewRef = ",\"review\":{\"reviewSequenceId\":\"" + sequence + "\",\"round\":%d}";
        Reply laterReview = write(post(changes), "later-review",
            placement("REVIEW", review, reviewTask, reviewRef.formatted(2), "12:00", "13:00"), true);
        Reply added = write(post(changes), "add-task", addTask, true);
        String plannedTask = added.data().path("planItemId").asString();
        Reply addedReview = write(post(changes), "add-review",
            placement("REVIEW", review, reviewTask, reviewRef.formatted(1), "12:00", "13:00"), true);
        String plannedReview = addedReview.data().path("planItemId").asString();
        String move = """
            {"kind":"MOVE","planItemId":"%s","timeRange":%s}
            """.formatted(plannedTask, range("10:00", "11:00"));
        write(post(changes), "initial-move", move, true);
        Reply outdated = write(post(changes), "outdated-remove", removal(plannedTask, 2), true);
        Reply note = write(patch("/api/plan-items/" + plannedTask + "/execution"), "note",
            "{\"baseVersion\":0,\"note\":\"有执行事实\"}", false);
        int afterNote = read(get(DAY + "/plan-versions")).data().path("total").asInt();
        Reply refusedNote = write(post(changes), "remove-with-note", removal(plannedTask, 3), true);

        seedPlanItemProtections(plannedTask, plannedReview, sequence);
        Reply locked = write(post(changes), "locked", """
            {"kind":"MOVE","planItemId":"%s","timeRange":%s}
            """.formatted(plannedTask, range("11:00", "11:30")), true);
        Reply refusedPass = write(post(changes), "remove-passed-review", removal(plannedReview, 3), true);
        JsonNode current = read(get(DAY)).data();
        assertThat(String.join("\n",
            "wrong date: " + outcome(date),
            "paused: " + outcome(pausedAdd) + "/" + pausedAdd.body().path("schedulingConflicts").path(0)
                .path("notSchedulable").path("reason").asString(),
            "dependency: " + outcome(dependencyAdd) + "/" + dependencyAdd.body().path("schedulingConflicts").path(0)
                .path("type").asString(),
            "fixed: " + outcome(fixed),
            "review: " + outcome(laterReview) + "/" + addedReview.status(),
            "stale removal: " + outcome(outdated),
            "note: " + note.status() + "/versions=" + afterNote,
            "protected note: " + outcome(refusedNote) + "/"
                + refusedNote.body().path("executionFacts").path(0).asString(),
            "locked: " + outcome(locked),
            "passed: " + outcome(refusedPass) + "/" + refusedPass.body().path("detail").asString(),
            "latest: v" + current.path("formalPlan").path("versionNo").asInt()
                + " " + itemStarts(current.path(ITEMS)))
            + "\n").isEqualTo("""
                wrong date: 422/DATE_NOT_OPEN
                paused: 422/SCHEDULING_CONFLICTS/TASK_PAUSED
                dependency: 422/SCHEDULING_CONFLICTS/DEPENDENCY_UNMET
                fixed: 422/FIXED_OCCUPATION_OVERLAP
                review: 422/REFERENCE_INVALID/200
                stale removal: 409/VERSION_CONFLICT
                note: 200/versions=4
                protected note: 409/PLAN_ITEM_HAS_EXECUTION_FACTS/NOTE
                locked: 409/PLAN_ITEM_TIME_RANGE_LOCKED
                passed: 409/PLAN_ITEM_HAS_EXECUTION_FACTS/请先撤销达标，再删除计划项
                latest: v4 [10:00, 12:00]
                """);
    }

    private void seedPlanItemProtections(String plannedTask, String plannedReview, String sequence) throws Exception {
        // 模拟已经留下锁定或达标的工作区在较早业务日期重新启动。
        try (Connection connection = workspaceConnection();
            Statement statement = connection.createStatement();
            PreparedStatement lock = connection.prepareStatement(
                "UPDATE plan_item SET time_range_locked = 1 WHERE id = ?");
            PreparedStatement pass = connection.prepareStatement("""
                INSERT INTO review_pass (review_sequence_id, round_no, plan_item_id, completion_business_date,
                  confirmed_at, operation_id) VALUES (?, 1, ?, '2026-11-20', 1795179600000, 1)
                """)) {
            statement.execute("PRAGMA foreign_keys = ON");
            statement.execute("""
                INSERT INTO operation_record (id, channel, operation_type, occurred_at)
                VALUES (1, 'WEB', 'CONFIRM_REVIEW_PASS', 1795179600000)
                """);
            lock.setLong(1, Long.parseLong(plannedTask));
            lock.executeUpdate();
            pass.setLong(1, Long.parseLong(sequence));
            pass.setLong(2, Long.parseLong(plannedReview));
            pass.executeUpdate();
        }
    }

    private static String placement(String kind, String tag, String task, String review, String start, String end) {
        return """
            {"kind":"ADD","item":{"kind":"%s","activityTagId":"%s","taskId":"%s","aiReason":null,"timeRange":%s%s}}
            """.formatted(kind, tag, task, range(start, end), review);
    }

    private static String removal(String item, int base) {
        return """
            {"kind":"REMOVE","planItemId":"%s","basePlanVersion":%d}
            """.formatted(item, base);
    }

    private static String outcome(Reply reply) {
        return reply.status() + "/" + reply.body().path("code").asString();
    }

    @Test
    void lifeTitleSurvivesTagRenameAndVersionHistoryRetainsRemovedItem() throws Exception {
        Reply createdTag = write(post(ACTIVITY_TAGS), "custom-life-tag", """
            {"name":"读书休息","category":"LIFE","colorKey":"rest","includeInPlan":true}
            """, false);
        String tag = createdTag.data().path("activityTagId").asString();
        saveTemplate(List.of(slot("04:00", "04:00", tag, false)));
        JsonNode draft = lifeDraft(tag);
        String draftId = draft.path("draftId").asString();
        String item = draft.path(ITEMS).path(0).path("planItemId").asString();
        String itemPath = "/api/plan-items/" + item;
        write(post("/api/drafts/" + draftId + "/publish"), "publish", "{\"baseDraftVersion\":0}", false);

        Reply renamed = write(patch(ACTIVITY_TAGS + "/" + tag), "rename-tag", """
            {"baseVersion":0,"name":"休息阅读"}
            """, false);
        String singleRead = measurePlanRead();
        Reply newItem = write(post(DAY + "/plan-items"), "new-plan-item", """
            {"basePlanVersion":0,"kind":"LIFE","activityTagId":"%s","timeRange":%s}
            """.formatted(tag, range("08:00", "09:00")), false);
        String multipleRead = measurePlanRead();
        assertThat(singleRead + " -> " + multipleRead).isEqualTo("1/1/1 -> 2/1/1");
        Reply moved = write(patch(itemPath), "move-original", """
            {"basePlanVersion":0,"timeRange":%s}
            """.formatted(range("11:00", "12:00")), false);

        Reply note = write(patch(itemPath + "/execution"), "execution-note",
            "{\"baseVersion\":0,\"note\":\"保留原记录\"}", false);
        Reply refused = send(delete(itemPath).param("basePlanVersion", "2")
            .header("Idempotency-Key", "refused-remove").cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()));
        Reply voided = write(post(itemPath + "/execution/note/void"), "void-note", "{\"baseVersion\":1}", false);
        Reply removed = send(delete(itemPath).param("basePlanVersion", "2")
            .header("Idempotency-Key", "allowed-remove").cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()));
        JsonNode history = read(get(DAY + "/plan-versions")).data();
        JsonNode latest = history.path(ITEMS).path(0);
        JsonNode removedChange = latest.path("changes").path(0);
        JsonNode first = history.path(ITEMS).path(3);
        JsonNode current = read(get(DAY)).data();
        String retainedNote = retainedExecutionNote(item);

        assertVersionPagination();

        assertThat(String.join("\n",
            "tag rename: " + renamed.status(),
            "new title: " + newItem.status() + "/" + newItem.data().path("title").asString(),
            "moved original: " + moved.status() + "/" + moved.data().path("title").asString(),
            "note: " + note.status() + " planVersion=" + note.data().path("planVersion").asInt(),
            "remove with facts: " + refused.status() + "/" + refused.body().path("executionFacts").path(0).asString(),
            "void then remove: " + voided.status() + "/" + removed.status() + " items=" + current.path(ITEMS).size(),
            "versions: " + history.path("total").asInt() + " latest=" + removedChange.path("kind").asString()
                + "/" + removedChange.path("inCurrentPlan").asBoolean()
                + " initial title=" + first.path(ITEMS).path(0).path("title").asString(),
            "removed item reason: " + first.path(ITEMS).path(0).path("aiReason").asString(),
            "retained execution: " + retainedNote) + "\n").isEqualTo("""
                tag rename: 200
                new title: 201/休息阅读
                moved original: 200/读书休息
                note: 200 planVersion=2
                remove with facts: 409/NOTE
                void then remove: 200/200 items=1
                versions: 4 latest=REMOVED/false initial title=读书休息
                removed item reason: 第一项
                retained execution: 保留原记录/true
                """);
    }

    @Test
    void lifeExecutionPersistsAcrossBusinessDaysWithoutChangingPlanVersion() throws Exception {
        JsonNode draft = lifeDraft(enableAndConfigure());
        Reply published = write(post("/api/drafts/" + draft.path("draftId").asString() + "/publish"),
            "life-publish", "{\"baseDraftVersion\":0}", false);
        String itemId = read(get(DAY)).data().path(ITEMS).path(0).path("planItemId").asString();
        String item = "/api/plan-items/" + itemId;
        LinkedHashMap<String, Object> expectation = new LinkedHashMap<>();
        expectation.put("published", published.status());
        TimerSegments timers = observeExecutionThroughResume(item, expectation);
        observeExecutionAfterBusinessDay(item, timers, expectation);
        assertThat(json.readTree(json.writeValueAsString(expectation))).isEqualTo(json.readTree("""
            {
              "published":201,
              "futureNote":[200,"未来备注"],
              "illegalPatch":[400,"VALIDATION_FAILED"],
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
              "restoredAfterReset":[200,200,"IN_PROGRESS",6,540,1],
              "startedOnLaterDate":[201,"2026-11-21","2026-11-20"]
            }
            """));
    }

    @Test
    void patchesDistinguishOmittedAndNullFields() throws Exception {
        String tag = enableAndConfigure();
        JsonNode draft = lifeDraft(tag);
        String draftPath = "/api/drafts/" + draft.path("draftId").asString();
        JsonNode draftItem = draft.path(ITEMS).path(0);
        String draftItemPath = draftPath + "/items/" + draftItem.path("planItemId").asString();
        String draftRange = range("10:15", "11:00");
        Reply draftNull = write(patch(draftItemPath), "draft-null",
            """
                {"baseDraftVersion":0,"timeRange":%s,"activityTagId":null}
                """.formatted(draftRange), false);
        Reply draftOmitted = write(patch(draftItemPath), "draft-omitted",
            """
                {"baseDraftVersion":0,"timeRange":%s}
                """.formatted(draftRange), false);
        write(post(draftPath + "/publish"), "patch-publish", "{\"baseDraftVersion\":1}", false);
        String itemPath = "/api/plan-items/" + draftItem.path("planItemId").asString();
        Reply planOmitted = write(patch(itemPath), "plan-omitted", "{\"basePlanVersion\":0}", false);
        Reply planNull = write(patch(itemPath), "plan-null", "{\"basePlanVersion\":0,\"timeRange\":null}", false);

        String executionPath = itemPath + "/execution";
        write(patch(executionPath), "note-set", "{\"baseVersion\":0,\"note\":\"当前备注\"}", false);
        Reply executionOmitted = write(patch(executionPath), "execution-omitted", "{\"baseVersion\":1}", false);
        Reply executionNull = write(patch(executionPath), "execution-null",
            "{\"baseVersion\":1,\"note\":null}", false);

        String activities = "/api/days/2026-11-19/unplanned-activities";
        JsonNode activity = write(post(activities), "patch-activity", """
            {"name":"计划外","activityTagId":"%s","note":"活动备注","timeRange":{
              "start":{"local":"2026-11-19T09:00"},"end":{"local":"2026-11-19T10:00"}}}
            """.formatted(tag), false).data();
        String activityPath = "/api/unplanned-activities/" + activity.path("unplannedActivityId").asString();
        Reply activityOmitted = write(patch(activityPath), "activity-omitted",
            "{\"baseVersion\":0,\"name\":\"更改活动\"}", false);
        Reply activityNull = write(patch(activityPath), "activity-null",
            "{\"baseVersion\":1,\"note\":null}", false);
        Reply invalidReview = write(patch(activityPath), "activity-invalid-review",
            "{\"baseVersion\":2,\"review\":{\"reviewSequenceId\":\"bogus\",\"round\":1}}", false);

        String segmentPath =
            "/api/execution-segments/" + activity.path("segments").path(0).path("segmentId").asString();
        Reply segmentOmitted = write(patch(segmentPath), "segment-omitted", "{\"baseVersion\":0}", false);
        Reply segmentNull = write(patch(segmentPath), "segment-null", "{\"baseVersion\":0,\"timeRange\":null}", false);

        JsonNode revisedItem = draftOmitted.data().path(ITEMS).path(0);
        assertThat(String.join("\n",
            "draft null: " + patchError(draftNull),
            "draft omitted: " + draftOmitted.status() + "/"
                + revisedItem.path("activityTag").path("activityTagId")
                    .equals(draftItem.path("activityTag").path("activityTagId")),
            "plan omitted: " + patchError(planOmitted),
            "plan null: " + patchError(planNull),
            "execution omitted: " + patchError(executionOmitted),
            "execution null: " + executionNull.status() + "/"
                + executionNull.data().path("execution").path("note").isMissingNode(),
            "activity omitted: " + activityOmitted.status() + "/"
                + activityOmitted.data().path("note").path("text").asString(),
            "activity null: " + activityNull.status() + "/" + activityNull.data().path("note").isMissingNode(),
            "nested validation: " + patchError(invalidReview),
            "segment omitted: " + patchError(segmentOmitted),
            "segment null: " + patchError(segmentNull)) + "\n").isEqualTo("""
                draft null: 400/VALIDATION_FAILED/activityTagId/不允许为 null
                draft omitted: 200/true
                plan omitted: 400/VALIDATION_FAILED/timeRange/字段不合法
                plan null: 400/VALIDATION_FAILED/timeRange/不允许为 null
                execution omitted: 400/VALIDATION_FAILED/note/至少提交一个可修改字段
                execution null: 200/true
                activity omitted: 200/活动备注
                activity null: 200/true
                nested validation: 400/VALIDATION_FAILED/review.reviewSequenceId/字段不合法
                segment omitted: 400/VALIDATION_FAILED/timeRange/字段不合法
                segment null: 400/VALIDATION_FAILED/timeRange/不允许为 null
                """);
    }

    private void observePublishedPlanAndHistory(List<String> observations) throws Exception {
        Reply changed = saveBoundary("05:00", "change-boundary");
        observations.add("deferred boundary: " + changed.status() + "/" + changed.data().path("outcome").asString()
            + "/" + changed.data().path("effectiveFromDate").asString());
        JsonNode plan = read(get(DAY)).data();
        JsonNode item = plan.path(ITEMS).path(0);
        String itemId = item.path("planItemId").asString();
        observations.add("published item: " + item.path("title").asString() + "/"
            + item.path("execution").path("status").asString());
        String itemPath = "/api/plan-items/" + itemId;
        Reply moved = write(patch(itemPath), "move",
            "{\"basePlanVersion\":0,\"timeRange\":" + range("11:00", "12:00") + "}", false);
        Reply noop = write(patch(itemPath), "noop",
            "{\"basePlanVersion\":1,\"timeRange\":" + range("11:00", "12:00") + "}", false);
        Reply concurrent = write(patch(itemPath), "concurrent",
            "{\"basePlanVersion\":0,\"timeRange\":" + range("12:00", "13:00") + "}", false);
        observations.add("plan writes: " + moved.status() + "/" + noop.status() + "/" + concurrent.status());

        clock(caseHome(), "2026-11-21T12:00:00Z");
        Reply frozen = write(patch(itemPath), "frozen",
            "{\"basePlanVersion\":1,\"timeRange\":" + range("12:00", "13:00") + "}", false);
        JsonNode versions = read(get(DAY + "/plan-versions")).data();
        JsonNode latest = versions.path(ITEMS).path(0);
        JsonNode first = versions.path(ITEMS).path(2);
        observations.add("frozen: " + frozen.status() + "/" + frozen.body().path("code").asString()
            + " total=" + versions.path("total").asInt() + " final=" + latest.path("isFinal").asBoolean()
            + " change=" + latest.path("changes").path(0).path("kind").asString()
            + " first=" + first.path("origin").asString());
        JsonNode history = read(get(DAY + "/draft-revisions")).data();
        observations.add("draft history: " + history.path("total").asInt() + " rejected="
            + history.path(ITEMS).path(1).path("draft").path("rejectedReason").asString());
    }

    private String retainedExecutionNote(String item) throws Exception {
        try (Connection connection = workspaceConnection();
            PreparedStatement statement = connection.prepareStatement("""
                SELECT e.note, e.note_voided_at FROM plan_item_execution e
                JOIN plan_item i ON i.id = e.plan_item_id WHERE i.id = ?
                """)) {
            statement.setLong(1, Long.parseLong(item));
            try (ResultSet rows = statement.executeQuery()) {
                return rows.next() ? rows.getString(1) + "/" + (rows.getObject(2) != null) : "missing";
            }
        }
    }

    private void assertVersionPagination() throws Exception {
        ArrayList<String> pageAnchors = new ArrayList<>();
        ArrayList<Integer> counts = new ArrayList<>();
        String next = null;
        for (int number = PLAN_HISTORY_VERSION_COUNT; number > 0; number--) {
            MockHttpServletRequestBuilder request = get(DAY + "/plan-versions").param("limit", "1");
            if (next != null) {
                request.param("before", next);
            }
            JsonNode page = read(request).data();
            JsonNode entry = page.path(ITEMS).path(0);
            pageAnchors.add(entry.path("versionNo").asInt() + ":"
                + entry.path("changes").path(0).path("kind").asString(entry.path("origin").asString()));
            counts.add(page.path("total").asInt());
            next = page.path("nextCursor").asString(null);
        }
        assertThat(pageAnchors + " totals=" + counts + " finalCursor=" + next).isEqualTo(
            "[4:REMOVED, 3:MOVED, 2:ADDED, 1:PUBLISHED_FROM_DRAFT] totals=[4, 4, 4, 4] finalCursor=null");
    }

    private TimerSegments observeExecutionThroughResume(String item, Map<String, Object> expectation) throws Exception {
        Reply futureNote = write(patch(item + "/execution"), "future-note",
            "{\"baseVersion\":0,\"note\":\"未来备注\"}", false);
        Reply illegalPatch = write(patch(item + "/execution"), "illegal-status-patch",
            "{\"baseVersion\":1,\"status\":\"COMPLETED\"}", false);
        clock(caseHome(), "2026-11-20T10:00:00Z");
        JsonNode atStart = read(get(DAY)).data().path("items").path(0);
        Reply started = write(post(item + "/timer"), "life-start", "{\"baseVersion\":1}", false);
        String runningId = started.data().path("segmentId").asString();
        Reply inconsistent = write(post(item + "/execution/status"), "inconsistent",
            "{\"baseVersion\":2,\"status\":\"NOT_STARTED\"}", false);
        clock(caseHome(), "2026-11-20T10:01:00Z");
        Reply completionUnbound = write(post(item + "/execution/status"), "complete-unbound",
            "{\"baseVersion\":2,\"status\":\"COMPLETED\"}", false);
        Reply completed = write(post(item + "/execution/status"), "complete-bound", """
            {"baseVersion":2,"status":"COMPLETED","stopRunningSegmentId":"%s"}
            """.formatted(runningId), false);
        Reply mustResume = write(post(item + "/timer"), "no-resume", "{\"baseVersion\":3}", false);
        Reply resumed = write(post(item + "/timer"), "resume", "{\"baseVersion\":3,\"resumeExecution\":true}", false);

        expectation.put("futureNote",
            List.of(futureNote.status(), futureNote.data().path("execution").path("note").path("text").asString()));
        expectation.put("illegalPatch", List.of(illegalPatch.status(), illegalPatch.body().path("code").asString()));
        expectation.put("atPlannedStart", List.of(atStart.path("execution").path("status").asString(),
            atStart.path("hints").path("reachedPlannedTime").asBoolean()));
        expectation.put("started", started.status());
        expectation.put("inconsistent", List.of(inconsistent.status(), inconsistent.body().path("code").asString()));
        expectation.put("completionUnbound",
            List.of(completionUnbound.status(), completionUnbound.body().path("code").asString()));
        expectation.put("completed",
            List.of(completed.status(), completed.data().path("execution").path("status").asString()));
        expectation.put("requiresResume", List.of(mustResume.status(), mustResume.body().path("code").asString()));
        expectation.put("resume", resumed.status());
        return new TimerSegments(runningId, resumed.data().path("segmentId").asString());
    }

    private void observeExecutionAfterBusinessDay(String item, TimerSegments timers, Map<String, Object> expectation)
        throws Exception {
        String runningId = timers.initial();
        String resumedId = timers.resumed();
        clock(caseHome(), "2026-11-21T05:00:00Z");
        JsonNode nextDay = read(get("/api/days/2026-11-21")).data();
        JsonNode activePastItem = read(get(DAY)).data().path("items").path(0);
        Reply stopped = write(post("/api/execution-segments/" + resumedId + "/stop"), "late-stop", """
            {"baseVersion":0,"endedAt":{"local":"2026-11-20T10:10"}}
            """, false);
        JsonNode finalDay = read(get(DAY)).data();
        JsonNode execution = finalDay.path("items").path(0).path("execution");
        String previousSegment = "/api/execution-segments/" + runningId;
        String resumedSegment = "/api/execution-segments/" + resumedId;
        write(post(previousSegment + "/void"), "void-first", "{\"baseVersion\":1}", false);
        write(post(resumedSegment + "/void"), "void-resumed", "{\"baseVersion\":1}", false);
        Reply reset = write(post(item + "/execution/status"), "reset",
            "{\"baseVersion\":4,\"status\":\"NOT_STARTED\"}", false);
        Reply restored = write(post(resumedSegment + "/restore"), "restore-resumed", "{\"baseVersion\":2}", false);
        JsonNode restoredDay = read(get(DAY)).data();
        JsonNode afterRestore = restoredDay.path("items").path(0).path("execution");

        expectation.put("liveOverrun", List.of(activePastItem.path("hints").path("overPlannedDuration").asBoolean(),
            activePastItem.path("execution").path("actualSeconds").asInt()));
        expectation.put("crossDay", List.of(nextDay.path("runningTimer").path("segmentId").asString().equals(resumedId),
            nextDay.path("runningTimer").path("businessDate").asString(), stopped.status()));
        expectation.put("final", List.of(execution.path("status").asString(), execution.path("actualSeconds").asInt(),
            finalDay.path("formalPlan").path("versionNo").asInt(), finalDay.path("runningTimer").isMissingNode()));
        expectation.put("restoredAfterReset",
            List.of(reset.status(), restored.status(), afterRestore.path("status").asString(),
                afterRestore.path("version").asInt(), afterRestore.path("actualSeconds").asInt(),
                restoredDay.path("formalPlan").path("versionNo").asInt()));
        Reply startedLater = write(post(item + "/timer"), "start-past-item", "{\"baseVersion\":6}", false);
        expectation.put("startedOnLaterDate", List.of(startedLater.status(),
            startedLater.data().path("businessDate").asString(),
            startedLater.data().path("ownerBusinessDate").asString()));
    }

    @Test
    void fixedOccupationRejectsWebAndMcpWritesAndBlocksPreviouslySavedDraft() throws Exception {
        String tag = enableAndConfigure();
        JsonNode draft = lifeDraft(tag);
        String draftId = draft.path("draftId").asString();
        Reply change = write(post("/api/schedule/exceptions"), "fixed-exception",
            """
                {"businessDate":"2026-11-20","slots":[
                 {"start":{"local":"2026-11-20T10:00"},"end":{"local":"2026-11-20T11:00"},"activityTagId":"%s","fixedOccupied":true},
                 {"start":{"local":"2026-11-20T11:00"},"end":{"local":"2026-11-20T13:00"},"activityTagId":"%s","fixedOccupied":false}]}
                """
                .formatted(tag, tagId("FREE")),
            false);
        String draftPath = "/api/drafts/" + draftId;
        Reply web = write(post(draftPath + "/items"), "fixed-web", """
            {"baseDraftVersion":0,"kind":"LIFE","activityTagId":"%s","timeRange":%s}
            """.formatted(tag, range("10:15", "10:45")), false);
        Reply mcp = write(put(DRAFT), "fixed-mcp", """
            {"draftId":"%s","baseDraftVersion":0,"aiSummary":null,"unscheduledTasks":[],
             "items":[{"kind":"LIFE","activityTagId":"%s","timeRange":%s,"aiReason":null}]}
            """.formatted(draftId, tag, range("10:15", "10:45")), true);
        Reply blocked = write(post(draftPath + "/publish"), "fixed-publish", "{\"baseDraftVersion\":0}", false);
        Reply life = write(post(draftPath + "/items"), "life-web", """
            {"baseDraftVersion":0,"kind":"LIFE","activityTagId":"%s","timeRange":%s}
            """.formatted(tag, range("11:30", "12:00")), false);
        List<String> lifeWarnings = new ArrayList<>();
        life.data().path("schedulingConflicts").forEach(conflict -> lifeWarnings.add(conflict.path("type").asString()));
        assertThat(String.join("\n",
            "exception " + change.status(),
            "web " + fixedResponse(web),
            "mcp " + fixedResponse(mcp),
            "publish " + fixedResponse(blocked),
            "life " + life.status() + "/" + lifeWarnings) + "\n").isEqualTo("""
                exception 201
                web 422/FIXED_OCCUPATION_OVERLAP/FIXED_OCCUPATION/用餐/10:00–11:00
                mcp 422/FIXED_OCCUPATION_OVERLAP/FIXED_OCCUPATION/用餐/10:00–11:00
                publish 409/SCHEDULING_CONFLICTS_UNRESOLVED/FIXED_OCCUPATION/用餐/10:00–11:00
                life 201/[FIXED_OCCUPATION, SLEEP_OR_FREE_TIME]
                """);
    }

    @Test
    void dayPlanExposesScheduleAdjustmentsOnlyToWeb() throws Exception {
        Reply unconfigured = read(get(DAY));
        saveTemplate(List.of());
        Reply emptyTemplate = read(get(DAY));
        String exception = """
            {"businessDate":"2026-11-20","slots":[
             {"start":null,"end":null,"activityTagId":"%s","fixedOccupied":false}]}
            """.formatted(tagId("FREE"));
        Reply created = write(post("/api/schedule/exceptions"), "create-day-exception", exception, false);
        String exceptionId = created.data().path("exceptionId").asString();
        Reply futureWeb = read(get(DAY));
        Reply futureMcp = read(get(DAY).header("Authorization", "Bearer " + bearer));
        clock(caseHome(), "2026-11-20T12:00:00Z");
        Reply today = read(get(DAY));
        clock(caseHome(), "2026-11-21T12:00:00Z");
        Reply past = read(get(DAY));

        assertThat(String.join("\n",
            "未配置 " + scheduleAdjustmentView(unconfigured, exceptionId),
            "空模板 " + scheduleAdjustmentView(emptyTemplate, exceptionId),
            "新建 " + created.status(),
            "Web " + scheduleAdjustmentView(futureWeb, exceptionId),
            "MCP " + scheduleAdjustmentView(futureMcp, exceptionId),
            "今天 " + scheduleAdjustmentView(today, exceptionId),
            "过去 " + scheduleAdjustmentView(past, exceptionId)) + "\n").isEqualTo(
                """
                    未配置 200 FUTURE false [] 省略 []
                    空模板 200 FUTURE true ["ADJUST_SCHEDULE"] 省略 []
                    新建 201
                    Web 200 FUTURE true ["ADJUST_SCHEDULE"] 匹配=true/0/true/自由 [自由 [activityTag, continuedFrom, continuesUntil, fixedOccupation, timeRange]]
                    MCP 200 FUTURE true [] 省略 [自由 [activityTag, continuedFrom, continuesUntil, fixedOccupation, timeRange]]
                    今天 200 TODAY true ["CREATE_UNPLANNED_ACTIVITY","ADJUST_SCHEDULE"] 匹配=true/0/true/自由 [自由 [activityTag, continuedFrom, continuesUntil, fixedOccupation, timeRange]]
                    过去 200 PAST true ["CREATE_UNPLANNED_ACTIVITY"] 匹配=true/0/false/自由 [自由 [activityTag, continuedFrom, continuesUntil, fixedOccupation, timeRange]]
                    """);
    }

    private static String scheduleAdjustmentView(Reply reply, String exceptionId) {
        JsonNode day = reply.data().path("day");
        JsonNode exception = reply.data().path("scheduleException");
        String exceptionView = exception.isMissingNode() ? "省略"
            : "匹配=" + exceptionId.equals(exception.path("exceptionId").asString())
                + "/" + exception.path("version") + "/" + exception.path("editable")
                + "/" + exception.path("slots").path(0).path("activityTag").path("name").asString();
        List<String> timeline = reply.data().path("scheduleTrack").valueStream()
            .map(segment -> segment.path("activityTag").path("name").asString() + " "
                + segment.propertyNames().stream().sorted().toList())
            .toList();
        return reply.status() + " " + day.path("relation").asString() + " " + day.path("scheduleConfigured")
            + " " + day.path("allowedActions") + " " + exceptionView + " " + timeline;
    }

    @Test
    void freeSlotsExcludeFixedAndOccupiedRangesForDayAndDraft() throws Exception {
        String life = tagId("FREE");
        JsonNode tag = read(get(ACTIVITY_TAGS)).data().path(ITEMS).valueStream()
            .filter(item -> life.equals(item.path("activityTagId").asString())).findFirst().orElseThrow();
        write(patch("/api/activity-tags/" + life), "enable-life",
            "{\"baseVersion\":" + tag.path("version").asInt() + ",\"includeInPlan\":true}", false);
        String study = tagId("STUDY");
        saveTemplate(List.of(slot("09:00", "12:00", study, false),
            slot("12:00", "13:00", study, true),
            slot("19:00", "04:00", life, false)));
        String task = write(post("/api/tasks"), "slot-task", """
            {"name":"复习练习","activityTagId":"%s"}
            """.formatted(study), true).data().path("taskId").asString();
        String draft = write(put(DRAFT), "create-free", """
            {"draftId":null,"baseDraftVersion":null,"aiSummary":null,"unscheduledTasks":[],
             "items":[{"kind":"TASK","taskId":"%s","activityTagId":"%s","timeRange":%s,"aiReason":null}]}
            """.formatted(task, study, range("10:00", "11:00")), true).data().path("draftId").asString();
        Reply created = write(post("/api/drafts/" + draft + "/items"), "manual-gap", """
            {"baseDraftVersion":0,"kind":"LIFE","activityTagId":"%s","timeRange":%s}
            """.formatted(life, range("14:00", "15:00")), false);
        Reply mcp = read(get(DRAFT).header("Authorization", "Bearer " + bearer));
        Reply published = write(post("/api/drafts/" + draft + "/publish"), "publish-gap",
            "{\"baseDraftVersion\":1}", false);
        JsonNode plan = read(get(DAY)).data();
        assertThat(String.join("\n",
            "draft Web " + created.status() + " " + freeSlotsView(created.data()),
            "draft MCP " + mcp.status() + " " + freeSlotsView(mcp.data()),
            "plan " + published.status() + " " + freeSlotsView(plan)) + "\n").isEqualTo("""
                draft Web 201 [04:00–09:00 未安排, 09:00–10:00 学习, 11:00–12:00 学习, 13:00–14:00 未安排, 15:00–19:00 未安排]
                draft MCP 200 [04:00–09:00 未安排, 09:00–10:00 学习, 11:00–12:00 学习, 13:00–14:00 未安排, 15:00–19:00 未安排]
                plan 201 [04:00–09:00 未安排, 09:00–10:00 学习, 11:00–12:00 学习, 13:00–14:00 未安排, 15:00–19:00 未安排]
                """);
    }

    private static String fixedResponse(Reply reply) {
        JsonNode conflict = reply.body().path("schedulingConflicts").path(0);
        JsonNode occupation = conflict.path("occupation");
        JsonNode range = occupation.path("timeRange");
        return reply.status() + "/" + reply.body().path("code").asString() + "/" + conflict.path("type").asString()
            + "/" + occupation.path("activityTag").path("name").asString() + "/"
            + clockTime(range.path("startAt")) + "–" + clockTime(range.path("endAt"));
    }

    private static List<String> freeSlotsView(JsonNode view) {
        List<String> values = new ArrayList<>();
        view.path("freeSlots").forEach(slot -> values.add(clockTime(slot.path("startAt")) + "–"
            + clockTime(slot.path("endAt")) + " " + slot.path("activityTag").path("name").asString("未安排")));
        return values;
    }

    private static String clockTime(JsonNode timestamp) {
        String value = timestamp.asString();
        return value.length() < 16 ? value : value.substring(11, 16);
    }

    private static String patchError(Reply reply) {
        JsonNode error = reply.body().path("fieldErrors").path(0);
        return reply.status() + "/" + reply.body().path("code").asString() + "/"
            + error.path("field").asString() + "/" + error.path("message").asString();
    }

    private String tagId(String builtinCode) throws Exception {
        for (JsonNode tag : read(get(ACTIVITY_TAGS)).data().path(ITEMS)) {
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
        try (Connection connection = workspaceConnection();
            Statement statement = connection.createStatement();
            ResultSet result = statement.executeQuery("""
                SELECT (SELECT count(*) FROM business_day WHERE published_at IS NOT NULL),
                       (SELECT count(*) FROM day_plan),
                       (SELECT count(*) FROM plan_version),
                       (SELECT count(*) FROM plan_item_execution),
                       (SELECT count(*) FROM operation_record WHERE operation_type = 'PUBLISH_DRAFT'),
                       (SELECT count(*) FROM idempotency_record WHERE idempotency_key = 'publish'),
                       (SELECT count(*) FROM plan_version_item)
                """)) {
            result.next();
            return List.of(result.getLong(1), result.getLong(2), result.getLong(3),
                result.getLong(4), result.getLong(5), result.getLong(6), result.getLong(7));
        }
    }

    private String measurePlanRead() throws Exception {
        SqlObservation.Sample<Reply> sample = queries.measure(() -> read(get(DAY)),
            sql -> sql.contains("from plan_version_item") || sql.contains("from draft_revision_item"));
        return sample.response().data().path(ITEMS).size() + "/" + sample.statements() + "/" + sample.connections();
    }

    private String measureDraftRead() throws Exception {
        SqlObservation.Sample<Reply> sample = queries.measure(() -> read(get(DRAFT)), sql -> true);
        return "items=" + sample.response().data().path(ITEMS).size() + " queries=" + sample.statements();
    }

    @BeforeEach
    void initialize() throws Exception {
        MvcResult result =
            mvc.perform(get(HEALTH).servletPath(HEALTH).header("Host", HOST).header("Origin", "http://" + HOST))
                .andReturn();
        csrf = result.getResponse().getCookie("XSRF-TOKEN");
        bearer = Files.readString(caseHome().resolve("mcp-token")).strip();
        Reply reply = saveBoundary("04:00", "boundary");
        if (reply.status() != HttpStatus.OK.value()) {
            throw new IllegalStateException("测试环境日界设置失败：" + reply.body());
        }
    }

    private Reply saveBoundary(String boundary, String key) throws Exception {
        String path = "/api/settings/business-day";
        long version = read(get(path)).data().path("version").asLong();
        return write(put(path), key, """
            {"zoneId":"UTC","boundaryTime":"%s","baseVersion":%d}
            """.formatted(boundary, version), false);
    }

    private String enableAndConfigure() throws Exception {
        String tag = tagId("MEAL");
        write(patch("/api/activity-tags/" + tag), "enable", "{\"baseVersion\":0,\"includeInPlan\":true}", false);
        saveTemplate(List.of(slot("04:00", "04:00", tag, false)));
        return tag;
    }

    private static Map<String, Object> slot(String start, String end, String tag, boolean fixed) {
        return Map.of("startTime", start, "endTime", end, "activityTagId", tag, "fixedOccupied", fixed);
    }

    private void saveTemplate(List<Map<String, Object>> slots) throws Exception {
        String body = json.writeValueAsString(Map.of("baseSlots", slots, "weekdayOverrides", List.of()));
        Reply reply = write(put("/api/schedule/template"), "template", body, false);
        if (!HttpStatus.valueOf(reply.status()).is2xxSuccessful()) {
            throw new IllegalStateException("测试作息保存失败：" + reply.body());
        }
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
        MvcResult result = mvc.perform(request.header("Host", HOST).header("Origin", "http://" + HOST)
            .with(servlet -> {
                servlet.setServletPath(servlet.getRequestURI());
                return servlet;
            })).andReturn();
        return new Reply(result.getResponse().getStatus(), json.readTree(result.getResponse().getContentAsByteArray()),
            result.getResponse().getHeader("Operation-Id"));
    }

    private Path caseHome() {
        return Path.of(environment.getRequiredProperty("PLANLOOM_HOME"));
    }

    private static void clock(Path path, String instant) throws IOException {
        Files.writeString(path.resolve("test-clock.json"), "{\"mode\":\"FIXED\",\"instant\":\"" + instant + "\"}");
    }

    private static String range(String start, String end) {
        return """
            {"start":{"local":"2026-11-20T%s"},"end":{"local":"2026-11-20T%s"}}
            """.formatted(start, end);
    }

    /**
     * 同一计划项首次启动和恢复后启动所产生的执行时段标识。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record TimerSegments(String initial, String resumed) {
    }

    /**
     * 单次日计划 HTTP 请求的状态码和 JSON 响应体，供快照提取。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record Reply(int status, JsonNode body, String operationId) {
        JsonNode data() {
            return body.path("data");
        }
    }
}
