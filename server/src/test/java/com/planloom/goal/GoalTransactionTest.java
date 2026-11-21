package com.planloom.goal;

import com.planloom.SqlObservation.Sample;
import com.planloom.SqlObservation;
import com.planloom.common.exception.BusinessException;
import com.planloom.config.RoutingDataSource;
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
    private static final String SETUP = "/api/setup";
    /** 目标 API 端点。 */
    private static final String GOALS = "/api/goals";

    /** 初始化轮询超时。 */
    private static final int SETUP_TIMEOUT_SECONDS = 10;

    /** 初始化状态的轮询间隔。 */
    private static final int SETUP_POLL_MILLIS = 20;

    /** 长路线的阶段数和里程碑数。 */
    private static final int ROUTE_SIZE = 24;

    /** 写连接池容量，用于为所有连接安装锁交错观察器。 */
    private static final int WRITE_POOL_SIZE = 4;

    /** 并发同步点的等待上限。 */
    private static final int RACE_TIMEOUT_SECONDS = 5;

    /** 阶段聚合查询的 SQL 片段。 */
    private static final String PHASE_READ_SQL = "from phase where";
    /** 完整阶段图校验的 SQL 前缀。 */
    private static final String PHASE_GRAPH_SQL = "with recursive edges";

    /** 初始化响应中的状态字段。 */
    private static final String SETUP_STATUS = "status";

    /** 规划空间已完成初始化的状态。 */
    private static final String SETUP_COMPLETED = "COMPLETED";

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
    private String bearer;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        Path home = Files.createDirectory(root.resolve("app"));
        Files.writeString(home.resolve("config.json"), "{\"port\":18102}");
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
            Map.of("name", "目标路线联验", "location", workspace.toString(), "zoneId", "UTC", "boundaryTime", "04:00");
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
    void stageGraphUsesOneImmediateTransactionAndAggregateStaysOnItsReadSnapshot() throws Exception {
        List<String> writeDetails = new ArrayList<>();
        Sample<MvcResult> written = sql.measure(() -> send(create("small", """
            {"name":"短路线","deadlineDate":"2026-11-19",
             "phases":[{"clientRef":"a","name":"A"},{"clientRef":"b","name":"B","predecessorRefs":["a"]}],
             "milestones":[{"clientRef":"m","phaseRef":"b","name":"M"}]}
            """)), statement -> statement.startsWith(PHASE_GRAPH_SQL)
            || statement.contains("into phase_precedence") || statement.startsWith("begin"),
            statement -> writeDetails.add(mode(statement)));
        JsonNode shortRoute = data(written.response()).path("goal");
        String shortId = shortRoute.path("goal").path("goalId").asString();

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

        String smallRead = measureRead(shortId, false);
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
                短路线 阶段 2／里程碑 1，查询 15，连接 1，[DEFERRED/false/true]，还有 1 天
                长路线 阶段 24／里程碑 24，查询 15，连接 1，[DEFERRED/false/true]，还有 1 天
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

        CountDownLatch graphReading = new CountDownLatch(1);
        CountDownLatch secondBlocked = new CountDownLatch(1);
        CountDownLatch firstFinished = new CountDownLatch(1);
        AtomicInteger collisions = new AtomicInteger();
        List<String> observedSql = new ArrayList<>();
        installBusyHandler(secondBlocked, firstFinished, collisions);
        try (ExecutorService workers = new ThreadPoolExecutor(2, 2, 0, TimeUnit.MILLISECONDS,
            new LinkedBlockingQueue<>(), Thread.ofPlatform().name("goal-edit-race-", 0).factory())) {
            Future<Sample<MvcResult>> added = workers.submit(() -> {
                try {
                    return sql.measure(() -> send(write(post(path + "/phases"), "append", append)),
                        statement -> statement.startsWith(PHASE_GRAPH_SQL)
                            || statement.contains("into phase_precedence") || statement.startsWith("begin"),
                        statement -> {
                            observedSql.add(mode(statement));
                            if (statement.sql().startsWith(PHASE_GRAPH_SQL)) {
                                graphReading.countDown();
                                await(secondBlocked);
                            }
                        });
                } finally {
                    firstFinished.countDown();
                }
            });
            await(graphReading);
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
            String operation = statement.sql().startsWith(PHASE_GRAPH_SQL) ? "图校验:"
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
