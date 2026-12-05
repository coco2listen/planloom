package com.planloom.task;

import com.planloom.config.FileClockTestConfig;
import com.planloom.SqlObservation.Sample;
import com.planloom.IsolatedWorkspace;
import com.planloom.SqlObservation;
import com.planloom.common.exception.BusinessException;

import com.planloom.task.model.entity.TaskDependency;
import com.planloom.task.service.TaskGraphService;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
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
@Import({SqlObservation.class, FileClockTestConfig.class})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class TaskTransactionTest {
    /** 事务内已保存的新父任务修订。 */
    private static final String MOVED_ROOT_OBSERVATION = "任务 移动根:新根:1";

    /** 事务联验使用的本地服务地址。 */
    private static final String HOST = "localhost";
    /** 规划空间初始化端点。 */
    private static final String HEALTH = "/api/health";
    /** 目标 API 端点。 */
    private static final String GOALS = "/api/goals";
    /** 任务 API 端点。 */
    private static final String TASKS = "/api/tasks";

    /** 批量任务数。 */
    private static final int BATCH_SIZE = 24;

    /** 并发同步点的等待上限。 */
    private static final int RACE_TIMEOUT_SECONDS = 5;

    /** 已执行的待确认变更按操作标识查询的 SQL 特征。 */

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
    DataSource workspaceDataSource;
    @Autowired
    PlatformTransactionManager transactions;
    @Autowired
    TaskGraphService graphs;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        Path home = Files.createDirectory(root.resolve("app"));
        Files.writeString(home.resolve("test-clock.json"), clock("2026-11-19T03:59:59Z"));
        IsolatedWorkspace.configure(properties, home);
    }

    @BeforeEach
    void setup() throws Exception {
        Path home = Path.of(environment.getRequiredProperty("PLANLOOM_HOME"));
        IsolatedWorkspace.setInitialBoundary(home.resolve("Planloom"), "UTC", "04:00");
    }

    @Test
    void taskCreationUsesOneConnectionAndListUsesFixedQueries() throws Exception {
        List<String> writeDetails = new ArrayList<>();
        Sample<MvcResult> created = sql.measure(
            () -> send(create("tree",
                """
                    {"name":"树目标","tasks":[
                      {"clientRef":"child","name":"小 子","parentRef":"root","dependencies":[{"taskRef":"other","unmetReason":"子任务需要前置成果"}]},
                      {"clientRef":"root","name":"小 根","attribution":{}},
                      {"clientRef":"other","name":"小 前置","attribution":{}}]}
                    """)),
            TaskTransactionTest::graphWrite, statement -> writeDetails.add(operation(statement)));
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
                图及相关写入 [图校验:DEFERRED/false/false, 父子写入:DEFERRED/false/false, 依赖写入:DEFERRED/false/false]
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
        TransactionTemplate template = new TransactionTemplate(transactions);
        try (ExecutorService workers = new ThreadPoolExecutor(2, 2, 0, TimeUnit.MILLISECONDS,
            new LinkedBlockingQueue<>(), Thread.ofPlatform().name("task-dependency-race-", 0).factory())) {
            Future<?> winner = workers.submit(() -> {
                template.executeWithoutResult(status -> {
                    graphs.apply(List.of(), List.of(edge(first, second)), Set.of(first));
                    firstHasLock.countDown();
                    IsolatedWorkspace.awaitWaitingConnection(workspaceDataSource);
                });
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
            assertThat("并发请求，后提交 " + outcome + "，最终依赖 " + directions)
                .isEqualTo("并发请求，后提交 GRAPH_INVALID/CYCLE，最终依赖 [A → B]");
        }
    }

    @Test
    void detailUsesOneReadViewAsRelationshipsGrow() throws Exception {
        JsonNode created = data(send(create("detail-read", """
            {"name":"详情目标","tasks":[
              {"clientRef":"root","name":"聚合任务","attribution":{}},
              {"clientRef":"child","name":"最初子任务","parentRef":"root"},
              {"clientRef":"pre","name":"最初前置任务","attribution":{}}]}
            """)));
        JsonNode mappings = created.path("idMappings");
        String rootId = mappings.path(0).path("id").asString();
        String pre = mappings.path(2).path("id").asString();
        send(write(post(TASKS), "first-successor",
            """
                {"name":"最初后续任务","attributions":[{"goalId":"%s"}],"dependencies":[{"dependsOnTaskId":"%s","unmetReason":"需要前置任务的成果"}]}
                """
                .formatted(created.at("/goal/goal/goalId").asString(), rootId)));
        send(write(patch(TASKS + "/" + rootId), "first-predecessor", """
            {"baseVersion":0,"dependencies":[{"dependsOnTaskId":"%s","unmetReason":"需要前置任务的成果"}]}
            """.formatted(pre)));
        String small = measureDetail(rootId);
        ArrayNode candidates = json.createArrayNode();
        for (int index = 0; index < BATCH_SIZE; index++) {
            candidates.addObject().put("clientRef", "detail-child-" + index).put("name", "更多子任务 " + index)
                .put("parentTaskId", rootId).putArray("dependencies").addObject().put("taskId", pre)
                .put("unmetReason", "需要已准备的输入");
            ObjectNode successor = candidates.addObject().put("clientRef", "detail-after-" + index)
                .put("name", "更多后续任务 " + index);
            successor.putObject("attribution");
            successor.putArray("dependencies").addObject().put("taskId", rootId)
                .put("unmetReason", "需要聚合任务的结果");
        }
        ObjectNode batch = json.createObjectNode().put("name", "更多关系");
        batch.set("tasks", candidates);
        send(create("more-detail-relations", json.writeValueAsString(batch)));
        String large = measureDetail(rootId);

        assertThat("小聚合 " + small + "\n大聚合 " + large + "\n").isEqualTo("""
            小聚合 1/1/1，查询 30，连接 1，[DEFERRED/false/true]
            大聚合 25/1/25，查询 29，连接 1，[DEFERRED/false/true]
            """);
    }

    @Test
    void filteredTaskListIncludesStartedParentAndKeepsOwnInvestmentSeparate() throws Exception {
        JsonNode mappings = data(send(create("filtered-started", """
            {"name":"投入筛选目标","tasks":[
              {"clientRef":"parent","name":"匹配的已开始根","attribution":{}},
              {"clientRef":"child","name":"不同名称的子任务","parentRef":"parent"}]}
            """))).path("idMappings");
        String child = mappings.get(1).path("id").asString();
        String tag = data(send(get("/api/activity-tags"))).path("items").get(0).path("activityTagId").asString();
        backfillExecution(child, tag, BATCH_SIZE);
        JsonNode parent = data(send(get(TASKS).param("q", "匹配的已开始根").param("started", "STARTED"))).path("items");
        JsonNode children = data(send(get(TASKS).param("q", "不同名称的子任务").param("started", "STARTED"))).path("items");
        List<String> observed = new ArrayList<>();
        for (JsonNode list : List.of(parent, children)) {
            for (JsonNode task : list) {
                observed.add("%s：开始 %s，投入 %s 秒，最近执行 %s".formatted(
                    task.path("name").asString(), task.path("started"), task.path("ownActualSeconds"),
                    task.path("lastExecutedAt")));
            }
        }
        assertThat(String.join("\n", observed)).isEqualTo("""
            匹配的已开始根：开始 true，投入 null 秒，最近执行 null
            不同名称的子任务：开始 true，投入 60 秒，最近执行 "2026-11-18T10:48:00Z"
            """.strip());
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
                    HTTP 200，60 秒，1 条，查询 36，连接 1，[DEFERRED/false/true]
                    """.strip());
            }
        }
        assertThat(measureExecutionDetail(id)).isEqualTo("""
            HTTP 200，1440 秒，24 条，查询 36，连接 1，[DEFERRED/false/true]
            """.strip());
    }

    @Test
    void movingAttributedRootRollsBackParentAndAttributionsOnReadbackFailure() throws Exception {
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
            """.formatted(parentId))),
            statement -> statement.contains("with recursive") && statement.contains("from task"), sample -> {
                List<String> facts = attributionMoveFacts(sample.connection(), rootId);
                if (facts.contains(MOVED_ROOT_OBSERVATION)) {
                    staged.add(mode(sample));
                    staged.addAll(facts);
                    throw new IllegalStateException("模拟事务内读取结果失败");
                }
            });
        DataSource read = workspaceDataSource;
        List<String> committed;
        try (Connection connection = read.getConnection()) {
            committed = attributionMoveFacts(connection, rootId);
        }
        assertThat(String.join("\n", "HTTP " + failed.response().getResponse().getStatus()
            + "，连接 " + failed.connections(), "事务内 " + staged, "回滚后 " + committed)).isEqualTo("""
                HTTP 500，连接 1
                事务内 [DEFERRED/false/false, 任务 移动根:新根:1, 区间 移动子任务:移动目标, 区间 移动根:移动目标]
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
        String data = """
            {"name":"投入 %d","taskId":"%s","activityTagId":"%s","timeRange":{
              "start":{"local":"2026-11-18T10:%02d"},"end":{"local":"2026-11-18T10:%02d"}}}
            """.formatted(index, task, tag, index * 2, index * 2 + 1);
        MvcResult response = send(post("/api/days/2026-11-18/unplanned-activities")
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
        DataSource read = workspaceDataSource;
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
        return request
            .contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private MvcResult send(MockHttpServletRequestBuilder request)
        throws Exception {
        return mvc
            .perform(request.header("Host", HOST).header("X-Planloom-Request", "1").header("Origin", "http://" + HOST)
                .with(servlet -> {
                    servlet.setServletPath(servlet.getRequestURI());
                    return servlet;
                }))
            .andReturn();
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
