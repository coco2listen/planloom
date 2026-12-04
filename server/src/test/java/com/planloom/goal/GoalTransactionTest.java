package com.planloom.goal;

import com.planloom.SqlObservation.Sample;
import com.planloom.IsolatedWorkspace;
import com.planloom.SqlObservation;
import com.planloom.common.exception.BusinessException;
import com.planloom.config.RoutingDataSource;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.service.PhaseGraphService;
import jakarta.servlet.http.Cookie;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;

/**
 * 通过真实 Flyway SQLite、MockMvc 与生产事务观察阶段图的原子写入和聚合读取。
 *
 * @author silas
 * @since 2026-11-20
 */
@SpringBootTest
@Import(SqlObservation.class)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class GoalTransactionTest {
    /** 事务联验使用的本地服务地址。 */
    private static final String HOST = "127.0.0.1:18102";
    /** 规划空间初始化端点。 */
    private static final String HEALTH = "/api/health";
    /** 目标 API 端点。 */
    private static final String GOALS = "/api/goals";
    /** 规则列表端点。 */
    private static final String RULES = "/api/rules";
    /** 删除预览的残留文本匹配列表。 */
    private static final String RESIDUE_MATCHES = "/residue/matches";
    /** 规则列表包含停用状态的查询参数。 */
    private static final String INCLUDE_DISABLED = "includeDisabled";
    /** 列表响应中的条目字段。 */
    private static final String ITEMS = "items";

    /** 长路线的阶段数和里程碑数。 */
    private static final int ROUTE_SIZE = 24;

    /** 写连接池容量，用于为所有连接安装锁交错观察器。 */
    private static final int WRITE_POOL_SIZE = 4;

    /** 并发同步点的等待上限。 */
    private static final int RACE_TIMEOUT_SECONDS = 5;

    /** 阶段聚合查询的 SQL 片段。 */
    private static final String PHASE_READ_SQL = "from phase where";
    /** 完整阶段图校验的 Mapper 方法。 */
    private static final String PHASE_GRAPH_QUERY = "com.planloom.goal.mapper.GoalMapper.findEditedPrecedenceCycle";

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
    PhaseGraphService graphs;
    @Autowired
    GoalMapper goalMapper;
    private String bearer;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        Path home = Files.createDirectory(root.resolve("app"));
        Files.writeString(home.resolve("config.json"), "{\"port\":18102}");
        Files.writeString(home.resolve("test-clock.json"), clock("2026-11-19T03:59:59Z"));
        properties.add("PLANLOOM_HOME", home::toString);
    }

    @Test
    void planningRuleReadBatchesSourceAndScopeAsRuleCountGrows() throws Exception {
        String goal = data(send(create("observe-rule-goal", "{\"name\":\"规则读取事务\"}")))
            .path("goal").path("goal").path("goalId").asString();
        List<String> observed = new ArrayList<>();
        for (int index = 1; index <= ROUTE_SIZE; index++) {
            send(write(post(RULES), "observe-rule-" + index, """
                {
                  "body":"规则读取 %s","goalIds":["%s"],"dateFrom":"2026-11-18","dateTo":"2026-11-30"
                }
                """.formatted(index, goal)));
            if (index == 1 || index == ROUTE_SIZE) {
                Set<String> mode = new LinkedHashSet<>();
                Sample<MvcResult> sample = sql.measure(
                    () -> send(get(RULES).param("date", "2026-11-20").param("goalIds", goal)
                        .header("Authorization", "Bearer " + bearer)),
                    statement -> statement.startsWith("select") || statement.startsWith("with"),
                    row -> mode.add(mode(row)));
                observed.add("HTTP " + sample.response().getResponse().getStatus() + "，"
                    + data(sample.response()).path(ITEMS).size() + " 条，查询 " + sample.statements()
                    + "，连接 " + sample.connections() + "，" + mode);
            }
        }
        assertThat(String.join("\n", observed)).isEqualTo("""
            HTTP 200，1 条，查询 8，连接 1，[DEFERRED/false/true]
            HTTP 200，24 条，查询 8，连接 1，[DEFERRED/false/true]
            """.strip());
    }

    @Test
    void deletionPreviewReadsReferencesOnceForTheWholeRoute() throws Exception {
        List<String> observations = new ArrayList<>();
        for (int count : List.of(1, ROUTE_SIZE)) {
            ObjectNode input = json.createObjectNode().put("name", "整条路线的删除预览 " + count);
            ArrayNode phases = input.putArray("phases");
            for (int index = 0; index < count; index++) {
                phases.addObject().put("clientRef", "p" + index).put("name", "阶段 " + index);
            }
            String goal = data(send(create("deletion-preview-size-" + count, input.toString())))
                .path("goal").path("goal").path("goalId").asString();
            MockHttpServletRequestBuilder preview =
                webPost(GOALS + "/" + goal + "/deletion-preview", "inspect-" + count);
            Sample<MvcResult> result = sql.measure(() -> send(preview),
                statement -> statement.startsWith("select") || statement.startsWith("with"));
            JsonNode body = data(result.response());
            observations.add("HTTP " + result.response().getResponse().getStatus() + "，"
                + body.path("phases").size() + " 个阶段，可删除 " + body.path("deletable").asBoolean()
                + "，读取语句 " + result.statements());
        }
        assertThat(String.join("\n", observations)).isEqualTo("""
            HTTP 200，1 个阶段，可删除 true，读取语句 30
            HTTP 200，24 个阶段，可删除 true，读取语句 30
            """.strip());
    }

    @Test
    void deletionPreviewChecksTheDirectTargetBeforeReadingStoredJson() throws Exception {
        String target = goalForPending("damaged-preview-direct");
        String unrelated = goalForPending("damaged-preview-unrelated");
        sqlite("""
            INSERT INTO pending_change(id, target_type, target_id, change_type, payload, preview,
              bound_versions, status, proposed_operation_id, created_at)
            SELECT 90170011, 'GOAL', %s, 'ROUTE_CHANGE', '{}', 'broken json', '{}', 'PENDING', min(id), 0
            FROM operation_record
            """.formatted(target));
        try {
            MvcResult direct = send(webPost(GOALS + "/" + target + "/deletion-preview", "inspect-direct"));
            MvcResult other = send(webPost(GOALS + "/" + unrelated + "/deletion-preview", "inspect-other"));
            JsonNode blocker = data(direct).path("blockers").path(0);
            assertThat(String.join("\n",
                "主目标 " + direct.getResponse().getStatus() + " " + blocker.path("kind").asString(),
                "其他目标 " + other.getResponse().getStatus() + " " + code(other))).isEqualTo("""
                    主目标 200 PENDING_CHANGES
                    其他目标 500 INTERNAL_ERROR
                    """.strip());
        } finally {
            sqlite("DELETE FROM pending_change WHERE id = 90170011");
        }
    }

    @Test
    void externallyCommittedGoalIsVisibleOnBothPreviouslyReadFilters() throws Exception {
        long id = data(send(create("external-read-snapshot", "{\"name\":\"快照查询旧名称\"}")))
            .path("goal").path("goal").path("goalId").asLong();
        String oldName = "快照查询旧名称";
        String newName = "快照查询新名称";
        List<String> before = goalNamesForQueries(oldName, newName);
        sqlite("UPDATE goal SET name='快照查询新名称' WHERE id=" + id);
        List<String> after = goalNamesForQueries(oldName, newName);
        assertThat(List.of(before, after).toString()).isEqualTo("[[[快照查询旧名称], []], [[], [快照查询新名称]]]");
    }

    private List<String> goalNamesForQueries(String... filters) throws Exception {
        List<String> names = new ArrayList<>();
        for (String name : filters) {
            JsonNode rows = data(send(get(GOALS).param("q", name))).path(ITEMS);
            names.add(rows.valueStream().map(item -> item.path("name").asString()).toList().toString());
        }
        return names;
    }

    @Test
    void deletionShowsBothHistoricalExecutionNamesAndIgnoresSnapshotOnlyFields() throws Exception {
        String goal = data(send(create("retained-execution-text", "{\"name\":\"残留字段名称\"}")))
            .path("goal").path("goal").path("goalId").asString();
        sqlite("""
            INSERT INTO field_revision(id, operation_id, entity_type, entity_id, entity_version, field_name, new_value)
            SELECT 90171200 + r.n, (SELECT min(id) FROM operation_record), r.type, 90171210, 1, r.field,
              json_quote('提到残留字段名称 ' || r.n)
            FROM (SELECT 1 AS n, 'PLAN_ITEM' AS type, 'note' AS field
              UNION ALL SELECT 2, 'PLAN_ITEM_EXECUTION', 'executionPosition'
              UNION ALL SELECT 3, 'PLAN_VERSION_ITEM', 'lifeTitle'
              UNION ALL SELECT 4, 'TASK', 'note') r
            """);
        try {
            MvcResult result = send(webPost(GOALS + "/" + goal + "/deletion-preview", "inspect-retained-text"));
            List<String> observed = new ArrayList<>();
            for (JsonNode match : data(result).at(RESIDUE_MATCHES)) {
                observed.add(match.path("entityType").asString() + " " + match.path("field").asString()
                    + " " + match.path("snippet").asString());
            }
            assertThat(String.join("\n", observed)).isEqualTo("""
                FIELD_REVISION note.after 提到残留字段名称 1
                FIELD_REVISION executionPosition.after 提到残留字段名称 2
                """.strip());
        } finally {
            sqlite("DELETE FROM field_revision WHERE id BETWEEN 90171201 AND 90171204");
        }
    }

    @BeforeEach
    void setup() throws Exception {
        Path home = Path.of(environment.getRequiredProperty("PLANLOOM_HOME"));
        IsolatedWorkspace.setInitialBoundary(home.resolve("Planloom"), "UTC", "04:00");
        bearer = Files.readString(home.resolve("mcp-token")).strip();
    }

    @Test
    void cycleWitnessSelectsSmallestCyclicStageAndSortedEqualLengthPath() {
        long goal = 1L;
        List<PhasePrecedence> edges = List.of(
            new PhasePrecedence(goal, 8L, 8L),
            new PhasePrecedence(goal, 3L, 7L),
            new PhasePrecedence(goal, 7L, 3L),
            new PhasePrecedence(goal, 1L, 3L),
            new PhasePrecedence(goal, 3L, 5L),
            new PhasePrecedence(goal, 5L, 3L));
        assertThat(String.join("\n",
            goalMapper.findPrecedenceCycle(goal, edges, List.of()),
            goalMapper.findPrecedenceCycle(goal, edges.reversed(), List.of()))).isEqualTo("""
                3,5,3
                3,5,3
                """.strip());
    }

    @Test
    void stageGraphUsesOneImmediateTransactionAndAggregateStaysOnItsReadSnapshot() throws Exception {
        List<String> writeDetails = new ArrayList<>();
        Sample<MvcResult> written = sql.measureStatements(() -> send(create("small", """
            {"name":"短路线","deadlineDate":"2026-11-19",
             "phases":[{"clientRef":"a","name":"A"},{"clientRef":"b","name":"B","predecessorRefs":["a"]}],
             "milestones":[{"clientRef":"m","phaseRef":"b","name":"M"}]}
            """)), GoalTransactionTest::stageGraphStatement,
            statement -> writeDetails.add(mode(statement)));
        JsonNode shortRoute = data(written.response()).path("goal");
        String shortId = shortRoute.path("goal").path("goalId").asString();

        String smallRead = measureRead(shortId, false);

        ObjectNode longInput = json.createObjectNode().put("name", "长路线").put("deadlineDate", "2026-11-19");
        ArrayNode phases = longInput.putArray("phases");
        ArrayNode milestones = longInput.putArray("milestones");
        for (int index = 0; index < ROUTE_SIZE; index++) {
            phases.addObject().put("clientRef", "p" + index).put("name", "阶段 " + index);
            milestones.addObject().put("clientRef", "m" + index).put("phaseRef", "p" + index)
                .put("name", "里程碑 " + index)
                .putArray("conditions").addObject().put("content", "成果条件 " + index);
        }
        JsonNode longCreated = data(send(create("long", json.writeValueAsString(longInput))));
        long longId = longCreated.path("goal").path("goal").path("goalId").asLong();
        long phaseA = longCreated.path("idMappings").path(0).path("id").asLong();
        long phaseB = longCreated.path("idMappings").path(1).path("id").asLong();

        String largeRead = measureRead(Long.toString(longId), true);
        String nextDay =
            data(send(get(GOALS + "/" + longId))).path("goal").path("deadlineHint").path("kind").asString();
        String concurrent = race(longId, phaseA, phaseB);

        assertThat(String.join("\n",
            "创建 HTTP " + written.response().getResponse().getStatus() + "，连接 " + written.connections() + "，语句 "
                + writeDetails,
            "短路线 " + smallRead,
            "长路线 " + largeRead,
            "下一请求 " + nextDay,
            concurrent) + "\n").isEqualTo("""
                创建 HTTP 201，连接 1，语句 [图校验:IMMEDIATE/false/false, 关系写入:IMMEDIATE/false/false]
                短路线 阶段 2／里程碑 1，查询 36，连接 1，[DEFERRED/false/true]，还有 1 天
                长路线 阶段 24／里程碑 24，查询 38，连接 1，[DEFERRED/false/true]，还有 1 天
                下一请求 DUE_TODAY
                并发锁交错 1，先提交成功，后提交 GRAPH_INVALID；A 后继 1，B 后继 0
                """);
    }

    @Test
    void newPhaseAndPhaseEditSerializeOnOneImmediateWritePool() throws Exception {
        JsonNode created = data(send(create("edit-race-goal", """
            {"name":"追加路线","phases":[{"clientRef":"start","name":"开始"}]}
            """)));
        String goalId = created.path("goal").path("goal").path("goalId").asString();
        String phaseId = created.path("idMappings").path(0).path("id").asString();
        String path = GOALS + "/" + goalId;
        String append = """
            {"baseVersion":0,"name":"追加","predecessorPhaseIds":["%s"]}
            """.formatted(phaseId);

        CountDownLatch firstHasLock = new CountDownLatch(1);
        CountDownLatch secondBlocked = new CountDownLatch(1);
        CountDownLatch firstFinished = new CountDownLatch(1);
        AtomicInteger collisions = new AtomicInteger();
        List<String> observedSql = new ArrayList<>();
        installBusyHandler(secondBlocked, firstFinished, collisions);
        try (ExecutorService workers = new ThreadPoolExecutor(2, 2, 0, TimeUnit.MILLISECONDS,
            new LinkedBlockingQueue<>(), Thread.ofPlatform().name("goal-edit-race-", 0).factory())) {
            Future<Sample<MvcResult>> added = workers.submit(() -> {
                try {
                    return sql.measureStatements(() -> send(write(post(path + "/phases"), "append", append)),
                        statement -> {
                            if (firstHasLock.getCount() != 0 && holdsImmediateWriteLock(statement.connection())) {
                                firstHasLock.countDown();
                                await(secondBlocked);
                            }
                            return stageGraphStatement(statement);
                        }, statement -> observedSql.add(mode(statement)));
                } finally {
                    firstFinished.countDown();
                }
            });
            await(firstHasLock);
            Future<MvcResult> updated = workers.submit(() -> send(write(patch("/api/phases/" + phaseId), "rename-race",
                """
                    {"baseVersion":0,"name":"已改名"}
                    """)));
            Sample<MvcResult> phase = added.get(8, TimeUnit.SECONDS);
            MvcResult rename = updated.get(8, TimeUnit.SECONDS);
            JsonNode goal = data(send(get(path)));
            JsonNode phases = goal.path("phases");
            assertThat(String.join("\n",
                "追加 HTTP " + phase.response().getResponse().getStatus() + "，连接 " + phase.connections()
                    + "，语句 " + observedSql,
                "并发冲突 " + collisions.get() + "，修改 HTTP " + rename.getResponse().getStatus(),
                "最终目标版本 " + goal.path("goal").path("version").asInt() + "，首阶段 "
                    + phases.path(0).path("name").asString() + "，追加阶段前驱 "
                    + phases.path(1).path("predecessorPhaseIds").size())
                + "\n").isEqualTo("""
                    追加 HTTP 201，连接 1，语句 [图校验:IMMEDIATE/false/false, 关系写入:IMMEDIATE/false/false]
                    并发冲突 1，修改 HTTP 200
                    最终目标版本 1，首阶段 已改名，追加阶段前驱 1
                    """);
        }
    }

    @Test
    void pendingConfirmationRollsBackRouteRevisionsAndResolutionTogether() throws Exception {
        String goalId = goalForPending("atomic-confirm");
        String path = GOALS + "/" + goalId;
        String proposal = routeForPending("追加阶段");
        MvcResult created = send(write(post(path + "/route-changes"), "atomic-propose", proposal));
        String id = data(created).path("pendingChangeId").asString();
        String confirmPath = "/api/pending-changes/" + id + "/confirm";

        sqlite("""
            CREATE TRIGGER abort_pending_resolution BEFORE UPDATE ON pending_change
            WHEN NEW.status = 'APPLIED' AND OLD.id = %s
            BEGIN SELECT RAISE(ABORT, 'TEST_CONFIRM_FAILURE'); END
            """.formatted(id));
        MvcResult failed;
        try {
            failed = send(webPost(confirmPath, "atomic-confirm-key"));
        } finally {
            sqlite("DROP TRIGGER abort_pending_resolution");
        }
        JsonNode unchanged = data(send(get(path)));
        JsonNode stillPending = data(send(get("/api/pending-changes/" + id)));
        MvcResult success = send(webPost(confirmPath, "atomic-confirm-key"));
        JsonNode applied = data(send(get(path)));

        assertThat(String.join("\n",
            "提议 " + created.getResponse().getStatus(),
            "故障 " + failed.getResponse().getStatus() + " " + code(failed),
            "回滚 " + stillPending.path("status").asString() + "，目标版本 " + unchanged.path("goal").path("version").asInt()
                + "，阶段 " + unchanged.path("phases").size() + "，历史 " + unchanged.path("recentHistory").size(),
            "原键重试 " + data(success).path("status").asString() + "，目标版本 " + applied.path("goal").path("version").asInt()
                + "，阶段 " + applied.path("phases").size() + "，历史 " + applied.path("recentHistory").size())
            + "\n")
            .isEqualTo("""
                提议 202
                故障 500 INTERNAL_ERROR
                回滚 PENDING，目标版本 0，阶段 0，历史 2
                原键重试 APPLIED，目标版本 1，阶段 1，历史 2
                """);
    }

    @Test
    void pendingProposalsSerializeAndFailedReplacementRetainsTheOriginal() throws Exception {
        String goalId = goalForPending("pending-race");
        String path = GOALS + "/" + goalId + "/route-changes";
        String proposal = routeForPending("竞态阶段");
        CountDownLatch firstInserting = new CountDownLatch(1);
        CountDownLatch secondIsBusy = new CountDownLatch(1);
        CountDownLatch firstCommitted = new CountDownLatch(1);
        AtomicInteger collisions = new AtomicInteger();
        installBusyHandler(secondIsBusy, firstCommitted, collisions);

        MvcResult winner;
        MvcResult loser;
        try (ExecutorService workers = new ThreadPoolExecutor(2, 2, 0, TimeUnit.MILLISECONDS,
            new LinkedBlockingQueue<>(), Thread.ofPlatform().name("pending-race-", 0).factory())) {
            Future<Sample<MvcResult>> first = workers.submit(() -> {
                try {
                    return sql.measure(() -> send(write(post(path), "pending-first", proposal)),
                        statement -> statement.startsWith("insert into pending_change"), statement -> {
                            firstInserting.countDown();
                            await(secondIsBusy);
                        });
                } finally {
                    firstCommitted.countDown();
                }
            });
            await(firstInserting);
            Future<MvcResult> second = workers.submit(() -> send(write(post(path), "pending-second", proposal)));
            winner = first.get(8, TimeUnit.SECONDS).response();
            loser = second.get(8, TimeUnit.SECONDS);
        }
        String chosen = data(winner).path("pendingChangeId").asString();
        String substitute =
            json.writeValueAsString(json.readTree(proposal).asObject().put("supersedesPendingChangeId", chosen));

        sqlite("""
            CREATE TRIGGER abort_pending_replacement BEFORE INSERT ON pending_change
            WHEN NEW.supersedes_id = %s
            BEGIN SELECT RAISE(ABORT, 'TEST_REPLACEMENT_FAILURE'); END
            """.formatted(chosen));
        MvcResult failed;
        try {
            failed = send(write(post(path), "pending-substitute", substitute));
        } finally {
            sqlite("DROP TRIGGER abort_pending_replacement");
        }
        String filters = "/api/pending-changes?goalId=" + goalId;
        JsonNode unchanged = data(send(get(filters)));
        MvcResult replaced = send(write(post(path), "pending-substitute", substitute));
        JsonNode original = data(send(get("/api/pending-changes/" + chosen)));
        JsonNode current = data(send(get(filters)));
        String replacementId = data(replaced).path("pendingChangeId").asString();

        assertThat(String.join("\n",
            "锁交错 " + collisions.get() + "，创建 " + winner.getResponse().getStatus() + "，冲突 " + code(loser),
            "取代故障 " + failed.getResponse().getStatus() + "，仍是一条 " + unchanged.path("total").asInt() + "/"
                + unchanged.path(ITEMS).path(0).path("pendingChangeId").asString().equals(chosen),
            "原键重试 " + replaced.getResponse().getStatus() + "，旧 " + original.path("status").asString()
                + "，新 " + current.path("total").asInt() + "/" + current.path(ITEMS).path(0)
                    .path("pendingChangeId").asString().equals(replacementId))
            + "\n").isEqualTo("""
                锁交错 1，创建 202，冲突 PENDING_CHANGE_EXISTS
                取代故障 500，仍是一条 1/true
                原键重试 202，旧 SUPERSEDED，新 1/true
                """);
    }

    @Test
    void cancellingGoalRollsBackStatusRevisionAndPendingInvalidationTogether() throws Exception {
        String goalId = goalForPending("cancel-atomic-create");
        String path = GOALS + "/" + goalId;
        MvcResult proposal =
            send(write(post(path + "/route-changes"), "cancel-atomic-propose", routeForPending("新阶段")));
        String id = data(proposal).path("pendingChangeId").asString();
        MvcResult preview = send(webPost(path + "/cancel/preview", "cancel-atomic-preview")
            .contentType(MediaType.APPLICATION_JSON).content("{\"baseVersion\":0}"));
        String body = """
            {"baseVersion":0,"previewBasis":"%s"}
            """.formatted(data(preview).path("previewBasis").asString());
        int before = data(send(get("/api/app-shell"))).path("pendingGoalChangeCount").asInt();
        sqlite("""
            CREATE TRIGGER abort_cancel_invalidation BEFORE UPDATE ON pending_change
            WHEN NEW.status = 'INVALIDATED' AND OLD.id = %s
            BEGIN SELECT RAISE(ABORT, 'TEST_CANCEL_INVALIDATION_FAILURE'); END
            """.formatted(id));
        MvcResult failed;
        try {
            failed = send(webPost(path + "/cancel", "cancel-atomic-write")
                .contentType(MediaType.APPLICATION_JSON).content(body));
        } finally {
            sqlite("DROP TRIGGER abort_cancel_invalidation");
        }
        JsonNode unchanged = data(send(get(path)));
        int rolledBack = data(send(get("/api/app-shell"))).path("pendingGoalChangeCount").asInt();
        MvcResult success = send(webPost(path + "/cancel", "cancel-atomic-write")
            .contentType(MediaType.APPLICATION_JSON).content(body));
        JsonNode applied = data(send(get(path)));
        JsonNode invalid = data(send(get("/api/pending-changes/" + id)));
        int after = data(send(get("/api/app-shell"))).path("pendingGoalChangeCount").asInt();

        assertThat(String.join("\n", "故障 " + failed.getResponse().getStatus() + " " + code(failed),
            "回滚 " + unchanged.path("goal").path("status").asString() + "/"
                + unchanged.path("goal").path("version").asInt()
                + "，提议 " + unchanged.path("pendingChanges").path(0).path("status").asString() + "，计数未变 "
                + (before == rolledBack),
            "原键重试 " + success.getResponse().getStatus() + "，目标 " + applied.path("goal").path("status").asString()
                + "，提议 " + invalid.path("status").asString() + "，计数减少 " + (before - after))
            + "\n")
            .isEqualTo("""
                故障 500 INTERNAL_ERROR
                回滚 ACTIVE/0，提议 PENDING，计数未变 true
                原键重试 200，目标 CANCELLED，提议 INVALIDATED，计数减少 1
                """);
    }

    private String goalForPending(String key) throws Exception {
        return data(send(create(key, "{\"name\":\"待确认变更事务\"}"))).path("goal").path("goal").path("goalId").asString();
    }

    private static String routeForPending(String name) {
        return """
            {"baseVersion":0,"edits":[{"kind":"ADD_PHASE","addPhase":{"clientRef":"new","name":"%s"}}]}
            """.formatted(name);
    }

    private MockHttpServletRequestBuilder webPost(String path, String key) throws Exception {
        Cookie csrf = send(get(HEALTH)).getResponse().getCookie("XSRF-TOKEN");
        return post(path).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()).header("Idempotency-Key", key);
    }

    @Test
    void replacingEvidenceRollsBackWithdrawalWhenNewRowFails() throws Exception {
        JsonNode created = data(send(create("evidence-create", """
            {"name":"证明回滚","milestones":[{"clientRef":"m","name":"发布","conditions":[{"content":"服务上线"}]}]}
            """))).path("goal");
        String goal = GOALS + "/" + created.path("goal").path("goalId").asString();
        String conditionId = created.path("milestones").path(0).path("conditions").path(0)
            .path("conditionId").asString();
        String path = "/api/outcome-conditions/" + conditionId + "/evidence";
        String currentId = data(send(webPut(path, "evidence-record", """
            {"baseVersion":0,"content":"原有证明"}
            """))).path("evidence").path("evidenceId").asString();
        String replacement = """
            {"baseVersion":1,"content":"新证明"}
            """;
        sqlite("""
            CREATE TRIGGER abort_replacement_evidence BEFORE INSERT ON outcome_evidence
            WHEN NEW.outcome_condition_id = %s
              AND (SELECT withdrawn_at FROM outcome_evidence WHERE id = %s) IS NOT NULL
            BEGIN SELECT RAISE(ABORT, 'TEST_EVIDENCE_INSERT_FAILURE'); END
            """.formatted(conditionId, currentId));
        List<String> order = new ArrayList<>();
        Sample<MvcResult> failed;
        try {
            failed = sql.measure(() -> send(webPut(path, "evidence-replace", replacement)),
                statement -> statement.startsWith("update outcome_evidence")
                    || statement.startsWith("insert into outcome_evidence"),
                statement -> order.add(statement.sql().startsWith("update") ? "撤回" : "写入"));
        } finally {
            sqlite("DROP TRIGGER abort_replacement_evidence");
        }
        JsonNode kept = data(send(get(goal))).path("milestones").path(0).path("conditions").path(0);
        MvcResult retried = send(webPut(path, "evidence-replace", replacement));
        JsonNode changed = data(retried);

        assertThat(String.join("\n",
            "故障 " + failed.response().getResponse().getStatus() + " " + code(failed.response())
                + "，一条连接 " + failed.connections() + "，" + order,
            "读回 " + kept.path("version").asInt() + "，" + kept.path("evidence").path("content").asString()
                + "，旧证明 " + kept.path("evidence").path("evidenceId").asString().equals(currentId),
            "原键重试 " + retried.getResponse().getStatus() + "，版本 " + changed.path("version").asInt()
                + "，证明 " + changed.path("evidence").path("content").asString())
            + "\n").isEqualTo("""
                故障 500 INTERNAL_ERROR，一条连接 1，[撤回, 写入]
                读回 1，原有证明，旧证明 true
                原键重试 200，版本 2，证明 新证明
                """);
    }

    @Test
    void deletingPhaseRollsBackCleanupAndRetainsOnlyContentFreeHistoryOnRetry() throws Exception {
        JsonNode route = data(send(create("cascade-create", """
            {"name":"删除联验","phases":[{"clientRef":"a","name":"要删除的阶段","description":"应从历史移除",
              "exitConditions":[{"content":"保留前确认条件"}]},{"clientRef":"b","name":"后继","predecessorRefs":["a"]}]}
            """))).path("goal");
        long goalId = route.path("goal").path("goalId").asLong();
        JsonNode phase = route.path("phases").path(0);
        long id = phase.path("phaseId").asLong();
        long condition = phase.path("exitConditions").path(0).path("conditionId").asLong();
        String path = "/api/phases/" + id;
        String basis = data(send(webPost(path + "/deletion-preview", "cascade-preview")))
            .path("previewBasis").asString();
        Cookie csrf = send(get(HEALTH)).getResponse().getCookie("XSRF-TOKEN");
        MockHttpServletRequestBuilder request = delete(path).cookie(csrf)
            .header("X-XSRF-TOKEN", csrf.getValue()).header("Idempotency-Key", "cascade-delete")
            .param("baseVersion", "0").param("previewBasis", basis);
        sqlite("""
            CREATE TRIGGER abort_route_deletion BEFORE DELETE ON phase WHEN OLD.id = %s
            BEGIN SELECT RAISE(ABORT, 'TEST_DELETE_PHASE_FAILURE'); END
            """.formatted(id));
        MvcResult failed;
        try {
            failed = send(request);
        } finally {
            sqlite("DROP TRIGGER abort_route_deletion");
        }
        String rolledBack = deletionFacts(goalId, id, condition);
        List<String> modes = new ArrayList<>();
        Sample<MvcResult> success = sql.measure(() -> send(request),
            statement -> statement.contains("delete from outcome_condition")
                || statement.contains("delete from phase") || statement.contains("insert into deletion_record"),
            statement -> modes.add(mode(statement)));
        String committed = deletionFacts(goalId, id, condition);
        JsonNode details = data(send(get(GOALS + "/" + goalId)));
        JsonNode history = details.path("recentHistory").path(0);
        assertThat(String.join("\n",
            "回滚 " + failed.getResponse().getStatus() + " " + code(failed) + " " + rolledBack,
            "重试 " + success.response().getResponse().getStatus() + " " + committed
                + "，连接 " + success.connections() + "，事务 " + modes.stream().distinct().toList(),
            "目标历史 " + history.path("operationType").asString() + " " + history.path("deletion").asString()
                + " " + history.path("subject").path("name") + " " + history.path("subject").path("deleted"))
            + "\n").isEqualTo("""
                回滚 500 INTERNAL_ERROR [1, 1, 1, 4, 0, 0]
                重试 200 [0, 0, 0, 0, 2, 1]，连接 1，事务 [IMMEDIATE/false/false]
                目标历史 DELETE_PHASE PERMANENT null true
                """);
    }

    @Test
    void softGoalDeletionRollsBackTaskAndRuleChangesWhenIdempotencyWriteFails() throws Exception {
        String goalId = data(send(create("rollback-delete-goal", "{\"name\":\"跨模块删除回滚\"}")))
            .path("goal").path("goal").path("goalId").asString();
        String taskId = data(send(write(post("/api/tasks"), "rollback-delete-task", """
            {"name":"回滚后仍归属","attributions":[{"goalId":"%s"}]}
            """.formatted(goalId)))).path("taskId").asString();
        String childId = data(send(write(post("/api/tasks"), "rollback-delete-child", """
            {"name":"随目标删除的子任务","parentTaskId":"%s"}
            """.formatted(taskId)))).path("taskId").asString();
        String sharedGoal = data(send(create("rollback-shared-goal", "{\"name\":\"继续工作\"}")))
            .path("goal").path("goal").path("goalId").asString();
        String shared = data(send(write(post("/api/tasks"), "rollback-shared-task", """
            {"name":"保留共享归属","attributions":[{"goalId":"%s"},{"goalId":"%s"}]}
            """.formatted(goalId, sharedGoal)))).path("taskId").asString();
        String ruleId = data(send(write(post(RULES), "rollback-delete-rule", """
            {"body":"回滚后仍生效","goalIds":["%s"],"dateFrom":"2026-11-18","dateTo":"2026-11-30"}
            """.formatted(goalId)))).path("rule").path("ruleId").asString();
        String path = GOALS + "/" + goalId;
        String basis = data(send(webPost(path + "/deletion-preview", "rollback-deletion-preview")))
            .path("previewBasis").asString();
        Cookie csrf = send(get(HEALTH)).getResponse().getCookie("XSRF-TOKEN");
        MockHttpServletRequestBuilder removal = delete(path).cookie(csrf)
            .header("X-XSRF-TOKEN", csrf.getValue()).header("Idempotency-Key", "rollback-deletion")
            .param("baseVersion", "0").param("previewBasis", basis);
        sqlite("""
            CREATE TRIGGER abort_goal_idempotency BEFORE INSERT ON idempotency_record
            WHEN NEW.idempotency_key = 'rollback-deletion'
            BEGIN SELECT RAISE(ABORT, 'TEST_DELETE_GOAL_FAILURE'); END
            """);
        int operationCount = goalDeletionOperations();
        MvcResult failed;
        try {
            failed = send(removal);
        } finally {
            sqlite("DROP TRIGGER abort_goal_idempotency");
        }
        JsonNode rolledBack = data(send(get(path)));
        JsonNode taskBefore = data(send(get("/api/tasks/" + taskId)));
        JsonNode childBefore = data(send(get("/api/tasks/" + childId)));
        JsonNode sharedBefore = data(send(get("/api/tasks/" + shared)));
        JsonNode ruleBefore = ruleById(ruleId);
        int rolledBackOperations = goalDeletionOperations() - operationCount;
        MvcResult applied = send(removal);
        MvcResult repeated = send(removal);
        MvcResult goneGoal = send(get(path));
        MvcResult goneRoot = send(get("/api/tasks/" + taskId));
        MvcResult goneChild = send(get("/api/tasks/" + childId));
        JsonNode sharedAfter = data(send(get("/api/tasks/" + shared)));
        JsonNode ruleAfter = ruleById(ruleId);
        assertThat(String.join("\n",
            "故障 " + failed.getResponse().getStatus() + " " + code(failed),
            "回滚 " + rolledBack.path("goal").path("name").asString() + " "
                + taskBefore.path("attributions").size() + "/" + childBefore.path("attributions").size()
                + "，共享 " + sharedBefore.path("attributions").size() + "，规则 " + ruleBefore.path("status").asString()
                + "，操作 " + rolledBackOperations,
            "同键重试 " + applied.getResponse().getStatus() + "/" + repeated.getResponse().getStatus()
                + "，读回 " + goneGoal.getResponse().getStatus() + "/" + goneRoot.getResponse().getStatus()
                + "/" + goneChild.getResponse().getStatus() + "，共享 " + sharedAfter.path("attributions").size()
                + "，规则 " + ruleAfter.path("status").asString()
                + "，操作 " + (goalDeletionOperations() - operationCount))
            + "\n").isEqualTo("""
                故障 500 INTERNAL_ERROR
                回滚 跨模块删除回滚 1/1，共享 2，规则 ACTIVE，操作 0
                同键重试 200/200，读回 404/404/404，共享 1，规则 DISABLED，操作 1
                """);
    }

    private int goalDeletionOperations() throws SQLException {
        try (Connection connection = routing.getResolvedDataSources().get(true).getConnection();
            java.sql.Statement command = connection.createStatement();
            java.sql.ResultSet result = command.executeQuery(
                "SELECT count(*) FROM operation_record WHERE operation_type = 'DELETE_GOAL'")) {
            result.next();
            return result.getInt(1);
        }
    }

    @Test
    void permanentTaskDeletionRollsBackItsDecisionLinkWhenIdempotencyWriteFails() throws Exception {
        String taskId = data(send(create("rollback-direct-task", """
            {"name":"任务归属","tasks":[{"clientRef":"target","name":"删除回滚的任务","attribution":{}}]}
            """))).at("/idMappings/0/id").asString();
        send(write(post("/api/decisions"), "rollback-direct-task-decision", """
            {"question":"保留任务关联","conclusion":"先确认删除","status":"CONFIRMED",
                "links":[{"targetType":"TASK","targetId":"%s"}]}
            """.formatted(taskId)));
        String path = "/api/tasks/" + taskId;
        String basis = data(send(webPost(path + "/deletion-preview", "rollback-direct-task-preview")))
            .path("previewBasis").asString();
        Cookie csrf = send(get(HEALTH)).getResponse().getCookie("XSRF-TOKEN");
        MockHttpServletRequestBuilder removal = delete(path).cookie(csrf)
            .header("X-XSRF-TOKEN", csrf.getValue()).header("Idempotency-Key", "rollback-direct-task-delete")
            .param("baseVersion", "0").param("previewBasis", basis);
        sqlite("""
            CREATE TRIGGER abort_task_idempotency BEFORE INSERT ON idempotency_record
            WHEN NEW.idempotency_key = 'rollback-direct-task-delete'
            BEGIN SELECT RAISE(ABORT, 'TEST_DELETE_TASK_FAILURE'); END
            """);
        MvcResult failed;
        try {
            failed = send(removal);
        } finally {
            sqlite("DROP TRIGGER abort_task_idempotency");
        }
        MvcResult before = send(get(path));
        int linksBefore = taskDecisions(taskId);
        MvcResult applied = send(removal);
        MvcResult after = send(get(path));
        int linksAfter = taskDecisions(taskId);
        assertThat(String.join("\n",
            "故障 " + failed.getResponse().getStatus() + " " + code(failed),
            "回滚 " + before.getResponse().getStatus() + "，决策关联 " + linksBefore,
            "同键重试 " + applied.getResponse().getStatus() + "，读回 " + after.getResponse().getStatus()
                + "，决策关联 " + linksAfter)
            + "\n").isEqualTo("""
                故障 500 INTERNAL_ERROR
                回滚 200，决策关联 1
                同键重试 200，读回 404，决策关联 0
                """);
    }

    private int taskDecisions(String taskId) throws Exception {
        return data(send(get("/api/decisions").param("targetType", "TASK").param("targetId", taskId)))
            .path(ITEMS).size();
    }

    private JsonNode ruleById(String ruleId) throws Exception {
        for (JsonNode rule : data(send(get(RULES).param(INCLUDE_DISABLED, Boolean.toString(true)))).path(ITEMS)) {
            if (ruleId.equals(rule.path("ruleId").asString())) {
                return rule;
            }
        }
        throw new IllegalStateException("规则未返回：" + ruleId);
    }

    private String deletionFacts(long goal, long phase, long condition) throws SQLException {
        List<Integer> snapshot = new ArrayList<>();
        try (Connection connection = routing.getResolvedDataSources().get(true).getConnection();
            java.sql.Statement command = connection.createStatement();
            var result = command.executeQuery("""
                SELECT
                  (SELECT count(*) FROM phase WHERE id = %s),
                  (SELECT count(*) FROM phase_precedence WHERE predecessor_phase_id = %s),
                  (SELECT count(*) FROM outcome_condition WHERE id = %s),
                  (SELECT count(*) FROM field_revision WHERE entity_id IN (%s, %s)),
                  (SELECT count(*) FROM deletion_record WHERE entity_id IN (%s, %s)),
                  (SELECT count(*) FROM field_revision WHERE entity_type = 'GOAL' AND entity_id = %s
                      AND field_name = 'route' AND entity_version > 0)
                """.formatted(phase, phase, condition, phase, condition, phase, condition, goal))) {
            if (result.next()) {
                for (int index = 1; index <= result.getMetaData().getColumnCount(); index++) {
                    snapshot.add(result.getInt(index));
                }
            }
        }
        return snapshot.toString();
    }

    private MockHttpServletRequestBuilder webPut(String path, String key, String body) throws Exception {
        Cookie csrf = send(get(HEALTH)).getResponse().getCookie("XSRF-TOKEN");
        return put(path).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()).header("Idempotency-Key", key)
            .contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private void sqlite(String statement) throws SQLException {
        try (Connection connection = routing.getResolvedDataSources().get(false).getConnection();
            java.sql.Statement command = connection.createStatement()) {
            command.executeUpdate(statement);
        }
    }

    private String code(MvcResult result) throws Exception {
        return json.readTree(result.getResponse().getContentAsByteArray()).path("code").asString();
    }

    private String measureRead(String id, boolean stepClock) throws Exception {
        Set<String> modes = new LinkedHashSet<>();
        Path clockFile = Path.of(environment.getRequiredProperty("PLANLOOM_HOME")).resolve("test-clock.json");
        Sample<MvcResult> read = sql.measure(() -> send(get(GOALS + "/" + id)), statement -> true, statement -> {
            modes.add(mode(statement));
            if (stepClock && statement.sql().contains(PHASE_READ_SQL)) {
                try {
                    Files.writeString(clockFile, clock("2026-11-19T04:00:00Z"));
                } catch (java.io.IOException error) {
                    throw new java.io.UncheckedIOException(error);
                }
            }
        });
        JsonNode goal = data(read.response());
        long days = goal.path("goal").path("deadlineHint").path("days").asLong();
        return "阶段 " + goal.path("phases").size() + "／里程碑 " + goal.path("milestones").size() + "，查询 "
            + read.statements() + "，连接 " + read.connections() + "，" + modes + "，还有 " + days + " 天";
    }

    private String race(long goalId, long phaseA, long phaseB) throws Exception {
        CountDownLatch firstHasLock = new CountDownLatch(1);
        CountDownLatch secondIsBusy = new CountDownLatch(1);
        CountDownLatch firstCommitted = new CountDownLatch(1);
        AtomicInteger collisions = new AtomicInteger();
        installBusyHandler(secondIsBusy, firstCommitted, collisions);
        TransactionTemplate template = new TransactionTemplate(transactions);
        try (ExecutorService workers = new ThreadPoolExecutor(2, 2, 0, TimeUnit.MILLISECONDS,
            new LinkedBlockingQueue<>(), Thread.ofPlatform().name("goal-route-race-", 0).factory())) {
            Future<?> winner = workers.submit(() -> {
                try {
                    template.executeWithoutResult(status -> {
                        graphs.addPrecedences(goalId, List.of(new PhasePrecedence(goalId, phaseA, phaseB)));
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
                        status -> graphs.addPrecedences(goalId, List.of(new PhasePrecedence(goalId, phaseB, phaseA))));
                    return "提交成功";
                } catch (BusinessException error) {
                    return error.problem().getCode().name();
                }
            });
            winner.get(8, TimeUnit.SECONDS);
            String second = loser.get(8, TimeUnit.SECONDS);
            JsonNode route = data(send(get(GOALS + "/" + goalId))).path("phases");
            return "并发锁交错 " + collisions.get() + "，先提交成功，后提交 " + second + "；A 后继 "
                + route.path(0).path("successorPhaseIds").size() + "，B 后继 "
                + route.path(1).path("successorPhaseIds").size();
        }
    }

    private void installBusyHandler(CountDownLatch secondIsBusy, CountDownLatch firstCommitted,
        AtomicInteger collisions) throws SQLException {
        DataSource write = routing.getResolvedDataSources().get(false);
        IsolatedWorkspace.observeWriteLocks(write, WRITE_POOL_SIZE, () -> {
            collisions.incrementAndGet();
            secondIsBusy.countDown();
            await(firstCommitted);
        });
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

    private static boolean stageGraphStatement(SqlObservation.StatementSample statement) {
        return PHASE_GRAPH_QUERY.equals(statement.statementId()) || statement.sql().contains("into phase_precedence")
            || statement.sql().startsWith("begin");
    }

    private static boolean holdsImmediateWriteLock(Connection connection) {
        try {
            return !connection.getAutoCommit()
                && connection.unwrap(SQLiteConnection.class)
                    .getCurrentTransactionMode() == org.sqlite.SQLiteConfig.TransactionMode.IMMEDIATE;
        } catch (SQLException error) {
            throw new IllegalStateException(error);
        }
    }

    private static String mode(SqlObservation.StatementSample statement) {
        try {
            String operation = PHASE_GRAPH_QUERY.equals(statement.statementId()) ? "图校验:"
                : statement.sql().contains("into phase_precedence") ? "关系写入:"
                    : statement.sql().startsWith("begin") ? "重复 BEGIN:" : "";
            Connection connection = statement.connection();
            return operation + connection.unwrap(SQLiteConnection.class).getCurrentTransactionMode() + "/"
                + connection.getAutoCommit() + "/" + TransactionSynchronizationManager.isCurrentTransactionReadOnly();
        } catch (SQLException error) {
            throw new IllegalStateException(error);
        }
    }
}
