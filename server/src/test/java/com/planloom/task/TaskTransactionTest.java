package com.planloom.task;

import com.planloom.SqlObservation.Sample;
import com.planloom.SqlObservation;
import com.planloom.common.exception.BusinessException;
import com.planloom.config.RoutingDataSource;
import com.planloom.task.model.entity.TaskDependency;
import com.planloom.task.service.TaskGraphService;
import jakarta.servlet.http.Cookie;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import javax.sql.DataSource;
import org.junit.jupiter.api.BeforeEach;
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
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.sqlite.BusyHandler;
import org.sqlite.SQLiteConnection;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;

/**
 * 通过真实 Flyway SQLite、MockMvc 与生产事务观察任务图的原子写入和聚合读取。
 *
 * @author silas
 * @since 2026-11-20
 */
@SpringBootTest
@Import(SqlObservation.class)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class TaskTransactionTest {
    /** 事务联验使用的本地服务地址。 */
    private static final String HOST = "127.0.0.1:18103";
    /** 规划空间初始化端点。 */
    private static final String SETUP = "/api/setup";
    /** 目标 API 端点。 */
    private static final String GOALS = "/api/goals";
    /** 任务 API 端点。 */
    private static final String TASKS = "/api/tasks";

    /** 初始化轮询超时。 */
    private static final int SETUP_TIMEOUT_SECONDS = 10;

    /** 初始化状态的轮询间隔。 */
    private static final int SETUP_POLL_MILLIS = 20;

    /** 批量任务数。 */
    private static final int BATCH_SIZE = 24;

    /** 写连接池容量，用于为所有连接安装锁交错观察器。 */
    private static final int WRITE_POOL_SIZE = 4;

    /** 并发同步点的等待上限。 */
    private static final int RACE_TIMEOUT_SECONDS = 5;

    /** 初始化响应中的状态字段。 */
    private static final String SETUP_STATUS = "status";

    /** 规划空间已完成初始化的状态。 */
    private static final String SETUP_COMPLETED = "COMPLETED";

    /** 已执行的待确认变更按操作标识查询的 SQL 特征。 */
    private static final String HISTORY_APPLIED_SOURCE = "p.resolved_operation_id in";

    @TempDir
    static Path root;
    @Autowired
    MockMvc mvc;
    @Autowired
    JsonMapper json;
    @Autowired
    Environment environment;
    @Autowired
    SqlObservation sql;
    @Autowired
    RoutingDataSource routing;
    @Autowired
    PlatformTransactionManager transactions;
    @Autowired
    TaskGraphService graphs;
    private String bearer;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        Path home = Files.createDirectory(root.resolve("app"));
        Files.writeString(home.resolve("config.json"), "{\"port\":18103}");
        Files.writeString(home.resolve("test-clock.json"), clock("2026-11-19T03:59:59Z"));
        properties.add("PLANLOOM_HOME", home::toString);
    }

    @BeforeEach
    void setup() throws Exception {
        Path home = Path.of(environment.getRequiredProperty("PLANLOOM_HOME"));
        Path tokenFile = home.resolve("mcp-token");
        if (SETUP_COMPLETED.equals(data(send(get(SETUP))).path(SETUP_STATUS).asString())) {
            bearer = Files.readString(tokenFile).strip();
            return;
        }
        MvcResult result = send(get(SETUP));
        Cookie csrf = result.getResponse().getCookie("XSRF-TOKEN");
        Path workspace = Files.createDirectory(root.resolve("space"));
        Map<String, String> input =
            Map.of("name", "任务图联验", "location", workspace.toString(), "zoneId", "UTC", "boundaryTime", "04:00");
        send(post(SETUP).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
            .header("Idempotency-Key", "setup").contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsBytes(input)));
        long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(SETUP_TIMEOUT_SECONDS);
        while (!SETUP_COMPLETED.equals(data(send(get(SETUP))).path(SETUP_STATUS).asString())) {
            if (System.nanoTime() > end) {
                throw new IllegalStateException("规划空间初始化超时");
            }
            Thread.sleep(SETUP_POLL_MILLIS);
        }
        bearer = Files.readString(tokenFile).strip();
    }

    @Test
    void taskCreationUsesOneImmediateConnectionAndListUsesFixedQueries() throws Exception {
        List<String> writeDetails = new ArrayList<>();
        Sample<MvcResult> created = sql.measure(() -> send(create("tree", """
            {"name":"树目标","tasks":[
              {"clientRef":"child","name":"小 子","parentRef":"root","dependencies":[{"taskRef":"other"}]},
              {"clientRef":"root","name":"小 根","attribution":{}},
              {"clientRef":"other","name":"小 前置","attribution":{}}]}
            """)), TaskTransactionTest::graphWrite, statement -> writeDetails.add(operation(statement)));
        String small = measureList("小");
        ObjectNode longInput = json.createObjectNode().put("name", "批量目标");
        ArrayNode definitions = longInput.putArray("tasks");
        for (int index = 0; index < BATCH_SIZE; index++) {
            definitions.addObject().put("clientRef", "task" + index).put("name", "多 " + index)
                .putObject("attribution");
        }
        send(create("many", json.writeValueAsString(longInput)));
        String large = measureList("多");

        assertThat(String.join("\n",
            "创建 HTTP " + created.response().getResponse().getStatus() + "，连接 " + created.connections(),
            "图及相关写入 " + writeDetails,
            "小列表 " + small, "大列表 " + large) + "\n").isEqualTo("""
                创建 HTTP 201，连接 1
                图及相关写入 [图校验:IMMEDIATE/false/false, 父子写入:IMMEDIATE/false/false, 依赖写入:IMMEDIATE/false/false]
                小列表 3 行，查询 10，连接 1，[DEFERRED/false/true]
                大列表 24 行，查询 10，连接 1，[DEFERRED/false/true]
                """);
    }

    @Test
    void secondCrossGoalDependencyCannotCloseCycle() throws Exception {
        long first = data(send(create("race-first", """
            {"name":"先提交目标","tasks":[{"clientRef":"a","name":"A","attribution":{}}]}
            """))).path("idMappings").path(0).path("id").asLong();
        long second = data(send(create("race-second", """
            {"name":"后提交目标","tasks":[{"clientRef":"b","name":"B","attribution":{}}]}
            """))).path("idMappings").path(0).path("id").asLong();

        CountDownLatch firstHasLock = new CountDownLatch(1);
        CountDownLatch secondIsBusy = new CountDownLatch(1);
        CountDownLatch firstCommitted = new CountDownLatch(1);
        AtomicInteger collisions = new AtomicInteger();
        installBusyHandler(secondIsBusy, firstCommitted, collisions);
        TransactionTemplate template = new TransactionTemplate(transactions);
        try (ExecutorService workers = new ThreadPoolExecutor(2, 2, 0, TimeUnit.MILLISECONDS,
            new LinkedBlockingQueue<>(), Thread.ofPlatform().name("task-dependency-race-", 0).factory())) {
            Future<?> winner = workers.submit(() -> {
                try {
                    template.executeWithoutResult(status -> {
                        graphs.apply(List.of(), List.of(edge(first, second)), Set.of(first));
                        firstHasLock.countDown();
                        await(secondIsBusy);
                    });
                } finally {
                    firstCommitted.countDown();
                }
            });
            await(firstHasLock);
            Future<String> loser = workers.submit(() -> {
                try {
                    template.executeWithoutResult(
                        status -> graphs.apply(List.of(), List.of(edge(second, first)), Set.of(second)));
                    return "提交成功";
                } catch (BusinessException error) {
                    return error.problem().getCode().name() + "/" + error.problem().getGraphViolation().kind();
                }
            });
            winner.get(8, TimeUnit.SECONDS);
            String outcome = loser.get(8, TimeUnit.SECONDS);
            String directions = directions(first, second);
            assertThat("并发锁交错 " + collisions.get() + "，后提交 " + outcome + "，最终依赖 " + directions)
                .isEqualTo("并发锁交错 1，后提交 GRAPH_INVALID/CYCLE，最终依赖 [A → B]");
        }
    }

    @Test
    void detailUsesOneReadViewAsRelationshipsGrow() throws Exception {
        JsonNode mappings = data(send(create("detail-read", """
            {"name":"详情目标","tasks":[
              {"clientRef":"root","name":"聚合任务","attribution":{}},
              {"clientRef":"child","name":"最初子任务","parentRef":"root"},
              {"clientRef":"pre","name":"最初前置任务"}]}
            """))).path("idMappings");
        String rootId = mappings.path(0).path("id").asString();
        String pre = mappings.path(2).path("id").asString();
        send(write(post(TASKS), "first-successor", """
            {"name":"最初后续任务","dependencies":[{"dependsOnTaskId":"%s"}]}
            """.formatted(rootId)));
        send(write(patch(TASKS + "/" + rootId), "first-predecessor", """
            {"baseVersion":0,"dependencies":[{"dependsOnTaskId":"%s"}]}
            """.formatted(pre)));
        String small = measureDetail(rootId);
        ArrayNode candidates = json.createArrayNode();
        for (int index = 0; index < BATCH_SIZE; index++) {
            candidates.addObject().put("clientRef", "detail-child-" + index).put("name", "更多子任务 " + index)
                .put("parentTaskId", rootId).putArray("dependencies").addObject().put("taskId", pre);
            candidates.addObject().put("clientRef", "detail-after-" + index).put("name", "更多后续任务 " + index)
                .putArray("dependencies").addObject().put("taskId", rootId);
        }
        ObjectNode batch = json.createObjectNode().put("name", "更多关系");
        batch.set("tasks", candidates);
        send(create("more-detail-relations", json.writeValueAsString(batch)));
        String large = measureDetail(rootId);

        assertThat("小聚合 " + small + "\n大聚合 " + large + "\n").isEqualTo("""
            小聚合 1/1/1，查询 32，连接 1，[DEFERRED/false/true]
            大聚合 25/1/25，查询 31，连接 1，[DEFERRED/false/true]
            """);
    }

    @Test
    void changeHistoryReadsOneSqliteSnapshotAtDifferentPageSizes() throws Exception {
        String id = data(send(write(post(TASKS), "task-change-history", """
            {"name":"分页历史"}
            """))).path("taskId").asString();
        try (Connection connection = routing.getResolvedDataSources().get(false).getConnection();
            java.sql.Statement statement = connection.createStatement()) {
            statement.executeUpdate("""
                WITH RECURSIVE sample(i) AS (VALUES (1) UNION ALL SELECT i + 1 FROM sample WHERE i < 1000)
                INSERT INTO operation_record(id, channel, operation_type, occurred_at)
                SELECT 10000 + i, 'MCP', 'UPDATE_TASK', 1800000000000 + i FROM sample
                """);
            statement.executeUpdate(
                """
                    WITH RECURSIVE sample(i) AS (VALUES (1) UNION ALL SELECT i + 1 FROM sample WHERE i < 1000)
                    INSERT INTO field_revision(id, operation_id, entity_type, entity_id, entity_version, field_name, new_value)
                    SELECT 10000 + i, 10000 + i, 'TASK', %s, i, 'name', json_quote('历史名称' || i) FROM sample
                    """
                    .formatted(id));
            statement.executeUpdate("""
                INSERT INTO operation_record(id, channel, operation_type, occurred_at)
                VALUES (20000, 'MCP', 'UPDATE_TASK', 1800000002000)
                """);
            statement.executeUpdate("""
                WITH RECURSIVE sample(i) AS (VALUES (1) UNION ALL SELECT i + 1 FROM sample WHERE i < 15000)
                INSERT INTO pending_change(id, target_type, target_id, change_type, payload, preview, bound_versions,
                    status, proposed_operation_id, resolved_operation_id, resolved_at, created_at)
                SELECT 20000 + i, 'TASK', 20000, 'TASK_UPDATE', '{}', '{}', '{}', 'APPLIED',
                    20000, 20000, 1800000002000, 1800000002000 FROM sample
                """);
        }
        String small = measureChangeHistory(id, "2");
        String large = measureChangeHistory(id, "200");
        assertThat(small + "\n" + large + "\n").isEqualTo(
            """
                HTTP 200，2/1001 条，查询 15，连接 1，[DEFERRED/false/true]，父引用使用 ix_field_revision_parent_old、ix_field_revision_parent_new，确认来源 SCAN p
                HTTP 200，200/1001 条，查询 15，连接 1，[DEFERRED/false/true]，父引用使用 ix_field_revision_parent_old、ix_field_revision_parent_new，确认来源 SCAN p
                """);
    }

    private String measureChangeHistory(String id, String limit) throws Exception {
        Set<String> modes = new LinkedHashSet<>();
        Set<String> plans = new LinkedHashSet<>();
        Sample<MvcResult> result = sql.measure(() -> send(get("/api/history/TASK/" + id).param("limit", limit)),
            sqlText -> sqlText.startsWith("select"), sample -> {
                modes.add(mode(sample));
                if (sample.sql().contains(HISTORY_APPLIED_SOURCE)) {
                    try (java.sql.PreparedStatement query =
                        sample.connection()
                            .prepareStatement("EXPLAIN QUERY PLAN " + sample.sql().replace("'applied'", "'APPLIED'"))) {
                        for (int i = 1; i <= query.getParameterMetaData().getParameterCount(); i++) {
                            query.setLong(i, 10000L + i);
                        }
                        try (java.sql.ResultSet rows = query.executeQuery()) {
                            while (rows.next()) {
                                plans.add(rows.getString(4));
                            }
                        }
                    } catch (SQLException unavailable) {
                        throw new IllegalStateException(unavailable);
                    }
                }
            });
        try (Connection connection = routing.getResolvedDataSources().get(true).getConnection();
            java.sql.PreparedStatement query = connection.prepareStatement("""
                EXPLAIN QUERY PLAN
                SELECT operation_id FROM field_revision
                WHERE entity_type = 'TASK' AND field_name = 'parent' AND old_value = ?
                UNION SELECT operation_id FROM field_revision
                WHERE entity_type = 'TASK' AND field_name = 'parent' AND new_value = ?
                """)) {
            query.setString(1, id);
            query.setString(2, id);
            try (java.sql.ResultSet rows = query.executeQuery()) {
                while (rows.next()) {
                    plans.add(rows.getString(4));
                }
            }
        }
        List<String> parentIndexes = List.of("ix_field_revision_parent_old", "ix_field_revision_parent_new").stream()
            .filter(index -> plans.stream().anyMatch(row -> row.contains(index))).toList();
        String applied = plans.stream().filter(row -> row.startsWith("SCAN p") || row.startsWith("SEARCH p"))
            .findFirst().orElse("未观察到确认来源查询");
        JsonNode page = data(result.response());
        return "HTTP %d，%d/%d 条，查询 %d，连接 %d，%s，父引用使用 %s，确认来源 %s".formatted(
            result.response().getResponse().getStatus(), page.path("items").size(), page.path("total").asInt(),
            result.statements(), result.connections(), modes, String.join("、", parentIndexes), applied);
    }

    @Test
    void executionDetailReadsInOneSnapshotAtDifferentVolumes() throws Exception {
        String id = data(send(create("execution-history-task", """
            {"name":"投入事务目标","tasks":[{"clientRef":"task","name":"事务投入","attribution":{}}]}
            """))).path("idMappings").path(0).path("id").asString();
        JsonNode tags = data(send(get("/api/activity-tags")));
        String tag = tags.path("items").get(0).path("activityTagId").asString();
        for (int index = 0; index < BATCH_SIZE; index++) {
            backfillExecution(id, tag, index);
            if (index == 0) {
                assertThat(measureExecutionDetail(id)).isEqualTo("""
                    HTTP 200，60 秒，1 条，查询 37，连接 1，[DEFERRED/false/true]
                    """.strip());
            }
        }
        assertThat(measureExecutionDetail(id)).isEqualTo("""
            HTTP 200，1440 秒，24 条，查询 37，连接 1，[DEFERRED/false/true]
            """.strip());
    }

    @Test
    void movingAttributedRootRollsBackAllWritesAfterRecordingRevisions() throws Exception {
        JsonNode moved = data(send(create("move-fault-source", """
            {"name":"移动源目标","tasks":[
              {"clientRef":"root","name":"移动根","attribution":{}},
              {"clientRef":"child","name":"移动子任务","parentRef":"root"}]}
            """))).path("idMappings");
        String rootId = moved.path(0).path("id").asString();
        String parentId = data(send(create("move-fault-target", """
            {"name":"移动目标","tasks":[{"clientRef":"parent","name":"新根","attribution":{}}]}
            """))).path("idMappings").path(0).path("id").asString();
        List<String> staged = new ArrayList<>();
        Sample<MvcResult> failed = sql.measure(() -> send(write(patch(TASKS + "/" + rootId), "move-fault", """
            {"baseVersion":0,"parentTaskId":"%s","clearOwnAttributions":true}
            """.formatted(parentId))), statement -> statement.startsWith("insert into idempotency_record"), sample -> {
            staged.add(mode(sample));
            staged.addAll(attributionMoveFacts(sample.connection(), rootId));
            throw new IllegalStateException("在写入幂等记录前模拟失败");
        });
        DataSource read = routing.getResolvedDataSources().get(true);
        List<String> committed;
        try (Connection connection = read.getConnection()) {
            committed = attributionMoveFacts(connection, rootId);
        }
        assertThat(String.join("\n", "HTTP " + failed.response().getResponse().getStatus()
            + "，连接 " + failed.connections(), "事务内 " + staged, "回滚后 " + committed)).isEqualTo("""
                HTTP 500，连接 1
                事务内 [IMMEDIATE/false/false, 任务 移动根:新根:1, 修订 attributions, 修订 parent, 区间 移动子任务:移动目标, 区间 移动根:移动目标]
                回滚后 [任务 移动根:无:0, 区间 移动子任务:移动源目标, 区间 移动根:移动源目标, 归属 移动源目标]
                """.strip());
    }

    private static List<String> attributionMoveFacts(Connection connection, String rootId) {
        try (var statement = connection.prepareStatement("""
            SELECT '任务 ' || m.name || ':' || COALESCE(p.name, '无') || ':' || m.version AS observation
              FROM task m LEFT JOIN task p ON p.id = m.parent_id WHERE m.id = :root
            UNION ALL
            SELECT '归属 ' || g.name FROM task_goal_link l JOIN goal g ON g.id = l.goal_id WHERE l.task_id = :root
            UNION ALL
            SELECT '区间 ' || t.name || ':' || g.name
              FROM task_goal_period a JOIN task t ON t.id = a.task_id JOIN goal g ON g.id = a.goal_id
              WHERE (t.id = :root OR t.parent_id = :root) AND a.valid_to_at IS NULL
            UNION ALL
            SELECT '修订 ' || field_name
              FROM field_revision WHERE entity_type = 'TASK' AND entity_id = :root AND entity_version = 1
            ORDER BY observation
            """)) {
            statement.setLong(1, Long.parseLong(rootId));
            try (var result = statement.executeQuery()) {
                List<String> observations = new ArrayList<>();
                while (result.next()) {
                    observations.add(result.getString(1));
                }
                return observations;
            }
        } catch (SQLException error) {
            throw new IllegalStateException(error);
        }
    }

    private void backfillExecution(String task, String tag, int index) throws Exception {
        Cookie csrf = send(get(SETUP)).getResponse().getCookie("XSRF-TOKEN");
        String data = """
            {"name":"投入 %d","taskId":"%s","activityTagId":"%s","timeRange":{
              "start":{"local":"2026-11-18T10:%02d"},"end":{"local":"2026-11-18T10:%02d"}}}
            """.formatted(index, task, tag, index * 2, index * 2 + 1);
        MvcResult response = send(post("/api/days/2026-11-18/unplanned-activities")
            .cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()).header("Idempotency-Key", "execution-" + index)
            .contentType(MediaType.APPLICATION_JSON).content(data));
        if (response.getResponse().getStatus() != HttpStatus.CREATED.value()) {
            throw new IllegalStateException(response.getResponse().getContentAsString());
        }
    }

    private String measureExecutionDetail(String id) throws Exception {
        Set<String> modes = new LinkedHashSet<>();
        Sample<MvcResult> read = sql.measure(() -> send(get(TASKS + "/" + id)), statement -> true,
            statement -> modes.add(mode(statement)));
        JsonNode response = data(read.response());
        return "HTTP " + read.response().getResponse().getStatus() + "，"
            + response.path("investment").path("ownActualSeconds").asLong() + " 秒，"
            + response.path("recentExecutionDays").path(0).path("entries").size() + " 条，查询 "
            + read.statements() + "，连接 " + read.connections() + "，" + modes;
    }

    private String measureDetail(String id) throws Exception {
        Set<String> modes = new LinkedHashSet<>();
        Sample<MvcResult> read = sql.measure(() -> send(get(TASKS + "/" + id)), statement -> true,
            statement -> modes.add(mode(statement)));
        JsonNode detail = data(read.response());
        return detail.path("subtasks").size() + "/" + detail.path("predecessors").size() + "/"
            + detail.path("successors").size() + "，查询 " + read.statements() + "，连接 " + read.connections() + "，" + modes;
    }

    private String measureList(String value) throws Exception {
        Set<String> modes = new LinkedHashSet<>();
        Sample<MvcResult> read = sql.measure(() -> send(get(TASKS).param("q", value)), statement -> true,
            statement -> modes.add(mode(statement)));
        return data(read.response()).path("total").asInt() + " 行，查询 " + read.statements() + "，连接 "
            + read.connections() + "，" + modes;
    }

    private String directions(long first, long second) throws SQLException {
        DataSource read = routing.getResolvedDataSources().get(true);
        try (Connection connection = read.getConnection();
            var statement = connection.prepareStatement(
                "SELECT task_id, depends_on_task_id FROM task_dependency WHERE task_id IN (?,?) ORDER BY task_id")) {
            statement.setLong(1, first);
            statement.setLong(2, second);
            try (var records = statement.executeQuery()) {
                List<String> rows = new ArrayList<>();
                while (records.next()) {
                    rows.add((records.getLong(1) == first ? "A" : "B")
                        + " → " + (records.getLong(2) == first ? "A" : "B"));
                }
                return rows.toString();
            }
        }
    }

    private static TaskDependency edge(long from, long to) {
        return new TaskDependency(from, to, null, null, 0);
    }

    private static boolean graphWrite(String sql) {
        return sql.startsWith("with recursive") && sql.contains("changed_parents")
            || sql.startsWith("update task") && sql.contains("parent_id")
            || sql.contains("into task_dependency") || sql.startsWith("begin");
    }

    private static String operation(SqlObservation.StatementSample statement) {
        String sql = statement.sql();
        String operation = sql.startsWith("with recursive") ? "图校验"
            : sql.startsWith("update task") ? "父子写入"
                : sql.contains("into task_dependency") ? "依赖写入" : "重复 BEGIN";
        return operation + ":" + mode(statement);
    }

    private void installBusyHandler(CountDownLatch secondIsBusy, CountDownLatch firstCommitted,
        AtomicInteger collisions) throws SQLException {
        DataSource write = routing.getResolvedDataSources().get(false);
        List<Connection> connections = new ArrayList<>();
        try {
            for (int index = 0; index < WRITE_POOL_SIZE; index++) {
                Connection connection = write.getConnection();
                connections.add(connection);
                BusyHandler.setHandler(connection.unwrap(SQLiteConnection.class), new BusyHandler() {
                    @Override
                    protected int callback(int attempts) {
                        collisions.incrementAndGet();
                        secondIsBusy.countDown();
                        await(firstCommitted);
                        return 1;
                    }
                });
            }
        } finally {
            for (Connection connection : connections) {
                connection.close();
            }
        }
    }

    private static void await(CountDownLatch latch) {
        try {
            if (latch.await(RACE_TIMEOUT_SECONDS, TimeUnit.SECONDS)) {
                return;
            }
            throw new IllegalStateException("并发同步点超时");
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(error);
        }
    }

    private MockHttpServletRequestBuilder create(String key, String body) {
        return write(post(GOALS), key, body);
    }

    private MockHttpServletRequestBuilder write(MockHttpServletRequestBuilder request, String key, String body) {
        return request.header("Authorization", "Bearer " + bearer)
            .header("Idempotency-Key", key).contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private MvcResult send(MockHttpServletRequestBuilder request)
        throws Exception {
        return mvc.perform(request.header("Host", HOST).header("Origin", "http://" + HOST)
            .with(servlet -> {
                servlet.setServletPath(servlet.getRequestURI());
                return servlet;
            })).andReturn();
    }

    private JsonNode data(MvcResult response) throws Exception {
        return json.readTree(response.getResponse().getContentAsByteArray()).path("data");
    }

    private static String clock(String instant) {
        return "{\"mode\":\"FIXED\",\"instant\":\"" + instant + "\"}";
    }

    private static String mode(SqlObservation.StatementSample statement) {
        try {
            Connection connection = statement.connection();
            return connection.unwrap(SQLiteConnection.class).getCurrentTransactionMode() + "/"
                + connection.getAutoCommit() + "/" + TransactionSynchronizationManager.isCurrentTransactionReadOnly();
        } catch (SQLException error) {
            throw new IllegalStateException(error);
        }
    }
}
