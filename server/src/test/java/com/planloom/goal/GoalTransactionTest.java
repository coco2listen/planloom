package com.planloom.goal;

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
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.sqlite.BusyHandler;
import org.sqlite.SQLiteConnection;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/** 通过真实 Flyway SQLite、MockMvc 与生产事务观察阶段图的原子写入和聚合读取。 */
@SpringBootTest
@Import(SqlObservation.class)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class GoalTransactionTest {
    private static final String HOST = "127.0.0.1:18102";
    private static final String SETUP = "/api/setup";
    private static final String GOALS = "/api/goals";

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
        var result = send(get(SETUP));
        Cookie csrf = result.getResponse().getCookie("XSRF-TOKEN");
        Path workspace = Files.createDirectory(root.resolve("space"));
        var input =
            Map.of("name", "目标路线联验", "location", workspace.toString(), "zoneId", "UTC", "boundaryTime", "04:00");
        send(post(SETUP).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
            .header("Idempotency-Key", "setup").contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsBytes(input)));
        long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
        while (!"COMPLETED".equals(data(send(get(SETUP))).path("status").asString())) {
            if (System.nanoTime() > end)
                throw new IllegalStateException("规划空间初始化超时");
            Thread.sleep(20);
        }
        bearer = Files.readString(home.resolve("mcp-token")).strip();
    }

    @Test
    void stageGraphUsesOneImmediateTransactionAndAggregateStaysOnItsReadSnapshot() throws Exception {
        List<String> writeDetails = new ArrayList<>();
        var written = sql.measure(() -> send(create("small", """
            {"name":"短路线","deadlineDate":"2026-11-19",
             "phases":[{"clientRef":"a","name":"A"},{"clientRef":"b","name":"B","predecessorRefs":["a"]}],
             "milestones":[{"clientRef":"m","phaseRef":"b","name":"M"}]}
            """)), statement -> statement.startsWith("with recursive edges")
            || statement.contains("into phase_precedence") || statement.startsWith("begin"),
            statement -> writeDetails.add(mode(statement)));
        JsonNode shortRoute = data(written.response()).path("goal");
        String shortId = shortRoute.path("goal").path("goalId").asString();

        var longInput = json.createObjectNode().put("name", "长路线").put("deadlineDate", "2026-11-19");
        var phases = longInput.putArray("phases");
        var milestones = longInput.putArray("milestones");
        for (int index = 0; index < 24; index++) {
            phases.addObject().put("clientRef", "p" + index).put("name", "阶段 " + index);
            milestones.addObject().put("clientRef", "m" + index).put("phaseRef", "p" + index)
                .put("name", "里程碑 " + index)
                .putArray("conditions").addObject().put("content", "成果条件 " + index);
        }
        var longCreated = data(send(create("long", json.writeValueAsString(longInput))));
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

    private String measureRead(String id, boolean stepClock) throws Exception {
        var modes = new LinkedHashSet<String>();
        Path clockFile = Path.of(environment.getRequiredProperty("PLANLOOM_HOME")).resolve("test-clock.json");
        var read = sql.measure(() -> send(get(GOALS + "/" + id)), statement -> true, statement -> {
            modes.add(mode(statement));
            if (stepClock && statement.sql().contains("from phase where")) {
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
        var firstHasLock = new CountDownLatch(1);
        var secondIsBusy = new CountDownLatch(1);
        var firstCommitted = new CountDownLatch(1);
        var collisions = new java.util.concurrent.atomic.AtomicInteger();
        installBusyHandler(secondIsBusy, firstCommitted, collisions);
        var template = new TransactionTemplate(transactions);
        try (var workers = Executors.newFixedThreadPool(2)) {
            var winner = workers.submit(() -> {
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
            var loser = workers.submit(() -> {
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
        java.util.concurrent.atomic.AtomicInteger collisions) throws SQLException {
        var write = routing.getResolvedDataSources().get(false);
        List<Connection> connections = new ArrayList<>();
        try {
            for (int index = 0; index < 4; index++) {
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
            for (Connection connection : connections)
                connection.close();
        }
    }

    private static void await(CountDownLatch latch) {
        try {
            if (latch.await(5, TimeUnit.SECONDS))
                return;
            throw new IllegalStateException("并发同步点超时");
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(error);
        }
    }

    private MockHttpServletRequestBuilder create(String key, String body) {
        return post(GOALS).header("Authorization", "Bearer " + bearer)
            .header("Idempotency-Key", key).contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private org.springframework.test.web.servlet.MvcResult send(MockHttpServletRequestBuilder request)
        throws Exception {
        return mvc.perform(request.header("Host", HOST).header("Origin", "http://" + HOST)
            .with(servlet -> {
                servlet.setServletPath(servlet.getRequestURI());
                return servlet;
            })).andReturn();
    }

    private JsonNode data(org.springframework.test.web.servlet.MvcResult response) throws Exception {
        return json.readTree(response.getResponse().getContentAsByteArray()).path("data");
    }

    private static String clock(String instant) {
        return "{\"mode\":\"FIXED\",\"instant\":\"" + instant + "\"}";
    }

    private static String mode(SqlObservation.StatementSample statement) {
        try {
            String operation = statement.sql().startsWith("with recursive edges") ? "图校验:"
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
