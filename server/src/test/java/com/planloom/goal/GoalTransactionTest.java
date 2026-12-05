package com.planloom.goal;

import com.planloom.config.FileClockTestConfig;
import com.planloom.SqlObservation.Sample;
import com.planloom.IsolatedWorkspace;
import com.planloom.SqlObservation;
import com.planloom.common.exception.BusinessException;

import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.service.PhaseGraphService;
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
import static org.assertj.core.api.Assertions.catchThrowableOfType;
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
@Import({SqlObservation.class, FileClockTestConfig.class})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class GoalTransactionTest {
    /** 事务联验使用的本地服务地址。 */
    private static final String HOST = "localhost";
    /** 目标 API 端点。 */
    private static final String GOALS = "/api/goals";
    /** 规则列表端点。 */
    private static final String RULES = "/api/rules";
    /** 规则列表包含停用状态的查询参数。 */
    private static final String INCLUDE_DISABLED = "includeDisabled";
    /** 列表响应中的条目字段。 */
    private static final String ITEMS = "items";

    /** 长路线的阶段数和里程碑数。 */
    private static final int ROUTE_SIZE = 24;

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
    DataSource workspaceDataSource;
    @Autowired
    PlatformTransactionManager transactions;
    @Autowired
    PhaseGraphService graphs;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        Path home = Files.createDirectory(root.resolve("app"));
        Files.writeString(home.resolve("test-clock.json"), clock("2026-11-19T03:59:59Z"));
        IsolatedWorkspace.configure(properties, home);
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
                    () -> send(get(RULES).param("date", "2026-11-20").param("goalIds", goal)),
                    statement -> statement.startsWith("select") || statement.startsWith("with"),
                    row -> mode.add(mode(row)));
                observed.add("HTTP " + sample.response().getResponse().getStatus() + "，"
                    + data(sample.response()).path(ITEMS).size() + " 条，查询 " + sample.statements()
                    + "，连接 " + sample.connections() + "，" + mode);
            }
        }
        assertThat(String.join("\n", observed)).isEqualTo("""
            HTTP 200，1 条，查询 5，连接 1，[DEFERRED/false/true]
            HTTP 200，24 条，查询 5，连接 1，[DEFERRED/false/true]
            """.strip());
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

    @BeforeEach
    void setup() throws Exception {
        Path home = Path.of(environment.getRequiredProperty("PLANLOOM_HOME"));
        IsolatedWorkspace.setInitialBoundary(home.resolve("Planloom"), "UTC", "04:00");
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
        TransactionTemplate transaction = new TransactionTemplate(transactions);
        for (List<PhasePrecedence> candidate : List.of(edges, edges.reversed())) {
            BusinessException cycle = catchThrowableOfType(BusinessException.class,
                () -> transaction.executeWithoutResult(status -> graphs.addPrecedences(goal, candidate)));
            assertThat(cycle.problem().getGraphViolation().path()).containsExactly("3", "5", "3");
        }
    }

    @Test
    void stageGraphUsesOneTransactionAndAggregateStaysOnItsReadSnapshot() throws Exception {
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
                创建 HTTP 201，连接 1，语句 [图校验:DEFERRED/false/false, 关系写入:DEFERRED/false/false]
                短路线 阶段 2／里程碑 1，查询 15，连接 1，[DEFERRED/false/true]，还有 1 天
                长路线 阶段 24／里程碑 24，查询 15，连接 1，[DEFERRED/false/true]，还有 1 天
                下一请求 DUE_TODAY
                并发请求，先提交成功，后提交 GRAPH_INVALID；A 后继 1，B 后继 0
                """);
    }

    @Test
    void newPhaseAndPhaseEditSerializeOnOneConnection() throws Exception {
        JsonNode created = data(send(create("edit-race-goal", """
            {"name":"追加路线","phases":[{"clientRef":"start","name":"开始"}]}
            """)));
        String goalId = created.path("goal").path("goal").path("goalId").asString();
        String phaseId = created.path("idMappings").path(0).path("id").asString();
        String path = GOALS + "/" + goalId;
        String append = """
            {"name":"追加","predecessorPhaseIds":["%s"]}
            """.formatted(phaseId);

        CountDownLatch firstHasLock = new CountDownLatch(1);
        List<String> observedSql = new ArrayList<>();
        try (ExecutorService workers = new ThreadPoolExecutor(2, 2, 0, TimeUnit.MILLISECONDS,
            new LinkedBlockingQueue<>(), Thread.ofPlatform().name("goal-edit-race-", 0).factory())) {
            Future<Sample<MvcResult>> added = workers.submit(() -> {
                return sql.measureStatements(() -> send(write(post(path + "/phases"), "append", append)),
                    statement -> {
                        if (firstHasLock.getCount() != 0) {
                            firstHasLock.countDown();
                            IsolatedWorkspace.awaitWaitingConnection(workspaceDataSource);
                        }
                        return stageGraphStatement(statement);
                    }, statement -> observedSql.add(mode(statement)));
            });
            await(firstHasLock);
            Future<MvcResult> updated = workers.submit(() -> send(write(patch("/api/phases/" + phaseId), "rename-race",
                """
                    {"name":"已改名"}
                    """)));
            Sample<MvcResult> phase = added.get(8, TimeUnit.SECONDS);
            MvcResult rename = updated.get(8, TimeUnit.SECONDS);
            JsonNode goal = data(send(get(path)));
            JsonNode phases = goal.path("phases");
            assertThat(String.join("\n",
                "追加 HTTP " + phase.response().getResponse().getStatus() + "，连接 " + phase.connections()
                    + "，语句 " + observedSql,
                "并发请求，修改 HTTP " + rename.getResponse().getStatus(),
                "最终目标版本 " + goal.path("goal").path("version").asInt() + "，首阶段 "
                    + phases.path(0).path("name").asString() + "，追加阶段前驱 "
                    + phases.path(1).path("predecessorPhaseIds").size())
                + "\n").isEqualTo("""
                    追加 HTTP 201，连接 1，语句 [图校验:DEFERRED/false/false, 关系写入:DEFERRED/false/false]
                    并发请求，修改 HTTP 200
                    最终目标版本 1，首阶段 已改名，追加阶段前驱 1
                    """);
        }
    }

    @Test
    void routeChangeRollsBackPhaseCreationWhenGoalUpdateFails() throws Exception {
        String goalId = data(send(create("atomic-route", "{\"name\":\"路线回滚\"}")))
            .at("/goal/goal/goalId").asString();
        String path = GOALS + "/" + goalId;
        MockHttpServletRequestBuilder change = write(post(path + "/route-changes"), "atomic-route", """
            {"edits":[{"kind":"ADD_PHASE","addPhase":{"clientRef":"new-phase","name":"追加阶段"}}]}
            """);
        sqlite("""
            CREATE TRIGGER abort_route_update BEFORE UPDATE OF version ON goal
            WHEN OLD.id = %s
            BEGIN SELECT RAISE(ABORT, 'TEST_ROUTE_UPDATE_FAILURE'); END
            """.formatted(goalId));
        MvcResult failed;
        try {
            failed = send(change);
        } finally {
            sqlite("DROP TRIGGER abort_route_update");
        }
        JsonNode unchanged = data(send(get(path)));
        MvcResult applied = send(change);
        JsonNode readBack = data(send(get(path)));

        assertThat(failed.getResponse().getStatus()).isEqualTo(500);
        assertThat(code(failed)).isEqualTo("INTERNAL_ERROR");
        assertThat(unchanged.path("phases").size()).isZero();
        assertThat(applied.getResponse().getStatus()).isEqualTo(200);
        assertThat(data(applied).at("/phases/0/name").asString()).isEqualTo("追加阶段");
        assertThat(readBack.path("phases").size()).isEqualTo(1);
        assertThat(readBack.at("/phases/0/name").asString()).isEqualTo("追加阶段");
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
            {"content":"原有证明"}
            """))).path("evidence").path("evidenceId").asString();
        String replacement = """
            {"content":"新证明"}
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
    void deletingPhaseRollsBackPrecedenceAndConditionCleanup() throws Exception {
        JsonNode route = data(send(create("cascade-create", """
            {"name":"删除联验","phases":[{"clientRef":"a","name":"要删除的阶段","description":"应从历史移除",
              "exitConditions":[{"content":"保留前确认条件"}]},{"clientRef":"b","name":"后继","predecessorRefs":["a"]}]}
            """))).path("goal");
        JsonNode phase = route.path("phases").path(0);
        long id = phase.path("phaseId").asLong();
        long condition = phase.path("exitConditions").path(0).path("conditionId").asLong();
        String path = "/api/phases/" + id;
        MockHttpServletRequestBuilder request = delete(path);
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
        String rolledBack = deletionFacts(id, condition);
        List<String> modes = new ArrayList<>();
        Sample<MvcResult> success = sql.measure(() -> send(request),
            statement -> statement.contains("delete from outcome_condition")
                || statement.contains("delete from phase"),
            statement -> modes.add(mode(statement)));
        String committed = deletionFacts(id, condition);
        assertThat(String.join("\n",
            "回滚 " + failed.getResponse().getStatus() + " " + code(failed) + " " + rolledBack,
            "重试 " + success.response().getResponse().getStatus() + " " + committed
                + "，连接 " + success.connections() + "，事务 " + modes.stream().distinct().toList())
            + "\n").isEqualTo("""
                回滚 500 INTERNAL_ERROR [1, 1, 1]
                重试 200 [0, 0, 0]，连接 1，事务 [DEFERRED/false/false]
                """);
    }

    @Test
    void softGoalDeletionRollsBackTaskAndRuleChangesWhenGoalWriteFails() throws Exception {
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
        MockHttpServletRequestBuilder removal = delete(path);
        sqlite("""
            CREATE TRIGGER abort_goal_update BEFORE UPDATE OF deleted_at ON goal
            WHEN OLD.id = %s
            BEGIN SELECT RAISE(ABORT, 'TEST_DELETE_GOAL_FAILURE'); END
            """.formatted(goalId));
        MvcResult failed;
        try {
            failed = send(removal);
        } finally {
            sqlite("DROP TRIGGER abort_goal_update");
        }
        JsonNode rolledBack = data(send(get(path)));
        JsonNode taskBefore = data(send(get("/api/tasks/" + taskId)));
        JsonNode childBefore = data(send(get("/api/tasks/" + childId)));
        JsonNode sharedBefore = data(send(get("/api/tasks/" + shared)));
        JsonNode ruleBefore = ruleById(ruleId);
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
                + "，共享 " + sharedBefore.path("attributions").size() + "，规则 " + ruleBefore.path("status").asString(),
            "再次提交 " + applied.getResponse().getStatus() + "/" + repeated.getResponse().getStatus()
                + "，读回 " + goneGoal.getResponse().getStatus() + "/" + goneRoot.getResponse().getStatus()
                + "/" + goneChild.getResponse().getStatus() + "，共享 " + sharedAfter.path("attributions").size()
                + "，规则 " + ruleAfter.path("status").asString())
            + "\n").isEqualTo("""
                故障 500 INTERNAL_ERROR
                回滚 跨模块删除回滚 1/1，共享 2，规则 ACTIVE
                再次提交 200/410，读回 404/404/404，共享 1，规则 DISABLED
                """);
    }

    @Test
    void permanentTaskDeletionRollsBackItsDecisionLinkWhenTaskDeleteFails() throws Exception {
        String taskId = data(send(create("rollback-direct-task", """
            {"name":"任务归属","tasks":[{"clientRef":"target","name":"删除回滚的任务","attribution":{}}]}
            """))).at("/idMappings/0/id").asString();
        send(write(post("/api/decisions"), "rollback-direct-task-decision", """
            {"question":"保留任务关联","conclusion":"先确认删除","status":"CONFIRMED",
                "links":[{"targetType":"TASK","targetId":"%s"}]}
            """.formatted(taskId)));
        String path = "/api/tasks/" + taskId;
        MockHttpServletRequestBuilder removal = delete(path);
        sqlite("""
            CREATE TRIGGER abort_task_delete BEFORE DELETE ON task
            WHEN OLD.id = %s
            BEGIN SELECT RAISE(ABORT, 'TEST_DELETE_TASK_FAILURE'); END
            """.formatted(taskId));
        MvcResult failed;
        try {
            failed = send(removal);
        } finally {
            sqlite("DROP TRIGGER abort_task_delete");
        }
        MvcResult before = send(get(path));
        int linksBefore = taskDecisions(taskId);
        MvcResult applied = send(removal);
        MvcResult after = send(get(path));
        int linksAfter = taskDecisions(taskId);
        assertThat(String.join("\n",
            "故障 " + failed.getResponse().getStatus() + " " + code(failed),
            "回滚 " + before.getResponse().getStatus() + "，决策关联 " + linksBefore,
            "再次提交 " + applied.getResponse().getStatus() + "，读回 " + after.getResponse().getStatus()
                + "，决策关联 " + linksAfter)
            + "\n").isEqualTo("""
                故障 500 INTERNAL_ERROR
                回滚 200，决策关联 1
                再次提交 200，读回 404，决策关联 0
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

    private String deletionFacts(long phase, long condition) throws SQLException {
        List<Integer> snapshot = new ArrayList<>();
        try (Connection connection = workspaceDataSource.getConnection();
            java.sql.Statement command = connection.createStatement();
            var result = command.executeQuery("""
                SELECT
                  (SELECT count(*) FROM phase WHERE id = %s),
                  (SELECT count(*) FROM phase_precedence WHERE predecessor_phase_id = %s),
                  (SELECT count(*) FROM outcome_condition WHERE id = %s)
                """.formatted(phase, phase, condition))) {
            if (result.next()) {
                for (int index = 1; index <= result.getMetaData().getColumnCount(); index++) {
                    snapshot.add(result.getInt(index));
                }
            }
        }
        return snapshot.toString();
    }

    private MockHttpServletRequestBuilder webPut(String path, String key, String body) throws Exception {
        return put(path)
            .contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private void sqlite(String statement) throws SQLException {
        try (Connection connection = workspaceDataSource.getConnection();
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
        TransactionTemplate template = new TransactionTemplate(transactions);
        try (ExecutorService workers = new ThreadPoolExecutor(2, 2, 0, TimeUnit.MILLISECONDS,
            new LinkedBlockingQueue<>(), Thread.ofPlatform().name("goal-route-race-", 0).factory())) {
            Future<?> winner = workers.submit(() -> {
                template.executeWithoutResult(status -> {
                    graphs.addPrecedences(goalId, List.of(new PhasePrecedence(goalId, phaseA, phaseB)));
                    firstHasLock.countDown();
                    IsolatedWorkspace.awaitWaitingConnection(workspaceDataSource);
                });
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
            return "并发请求，先提交成功，后提交 " + second + "；A 后继 "
                + route.path(0).path("successorPhaseIds").size() + "，B 后继 "
                + route.path(1).path("successorPhaseIds").size();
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

    private static boolean stageGraphStatement(SqlObservation.StatementSample statement) {
        return PHASE_GRAPH_QUERY.equals(statement.statementId()) || statement.sql().contains("into phase_precedence")
            || statement.sql().startsWith("begin");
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
