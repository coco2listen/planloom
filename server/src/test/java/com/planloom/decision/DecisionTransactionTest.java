package com.planloom.decision;

import com.planloom.SqlObservation.Sample;
import com.planloom.IsolatedWorkspace;
import com.planloom.SqlObservation;
import com.planloom.config.WorkspaceDataSource;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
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
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.sqlite.SQLiteConnection;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;

/**
 * 通过正式 Flyway、SQLite 和 MockMvc 验证决策依赖的写锁与原子性。
 *
 * @author silas
 * @since 2026-11-20
 */
@SpringBootTest
@Import(SqlObservation.class)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class DecisionTransactionTest {
    /** 事务联验使用的本地服务地址。 */
    private static final String HOST = "127.0.0.1:18117";
    /** 规划空间初始化端点。 */
    private static final String HEALTH = "/api/health";
    /** 决策 API 端点。 */
    private static final String DECISIONS = "/api/decisions";

    /** 等待另一笔请求争用连接写锁的 SQL。 */
    private static final String INSERT_DEPENDENCY = "insert into decision_dependency";

    /** 并发同步点的等待上限。 */
    private static final int RACE_TIMEOUT_SECONDS = 5;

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
    WorkspaceDataSource workspaceDataSource;
    private String bearer;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        Path home = Files.createDirectory(root.resolve("app"));
        Files.writeString(home.resolve("config.json"), "{\"port\":18117}");
        Files.writeString(home.resolve("test-clock.json"), clock("2026-11-19T03:59:59Z"));
        properties.add("PLANLOOM_HOME", home::toString);
    }

    @BeforeEach
    void setup() throws Exception {
        Path home = Path.of(environment.getRequiredProperty("PLANLOOM_HOME"));
        IsolatedWorkspace.setInitialBoundary(home.resolve("Planloom"), "UTC", "04:00");
        bearer = Files.readString(home.resolve("mcp-token")).strip();
    }

    @Test
    void concurrentHttpWritesSerializeAndCannotCloseCycle() throws Exception {
        String first = create("A");
        String second = create("B");
        CountDownLatch firstHasLock = new CountDownLatch(1);
        List<String> writeDetails = new ArrayList<>();
        try (ExecutorService workers = new ThreadPoolExecutor(2, 2, 0, TimeUnit.MILLISECONDS,
            new LinkedBlockingQueue<>(), Thread.ofPlatform().name("decision-dependency-race-", 0).factory())) {
            Future<Sample<MvcResult>> winner = workers.submit(() -> {
                return sql.measure(() -> send(update(first, second, "A")), DecisionTransactionTest::graphWrite,
                    statement -> {
                        writeDetails.add(operation(statement));
                        if (statement.sql().startsWith(INSERT_DEPENDENCY)) {
                            firstHasLock.countDown();
                            IsolatedWorkspace.awaitWaitingConnection(workspaceDataSource);
                        }
                    });
            });
            await(firstHasLock);
            Future<MvcResult> loser = workers.submit(() -> send(update(second, first, "B")));
            Sample<MvcResult> accepted = winner.get(8, TimeUnit.SECONDS);
            MvcResult rejected = loser.get(8, TimeUnit.SECONDS);
            JsonNode problem = json.readTree(rejected.getResponse().getContentAsByteArray());
            JsonNode items = data(send(get(DECISIONS))).path("items");
            List<String> committed = new ArrayList<>();
            for (JsonNode item : items) {
                committed.add(item.path("question").asString() + "@" + item.path("version").asInt() + " → "
                    + item.path("dependsOn").path(0).path("question").asString("无"));
            }
            assertThat(String.join("\n",
                "先提交 " + accepted.response().getResponse().getStatus() + "，连接 " + accepted.connections(),
                "同连接操作 " + writeDetails,
                "后提交 " + rejected.getResponse().getStatus() + "/" + problem.path("code").asString()
                    + "/" + problem.path("graphViolation").path("kind").asString(),
                "正式读取 " + committed.stream().sorted().toList()) + "\n").isEqualTo(
                    """
                        先提交 200，连接 1
                        同连接操作 [更新决策:DEFERRED/false/false, 图校验:DEFERRED/false/false, 删除旧依赖:DEFERRED/false/false, 写入新依赖:DEFERRED/false/false]
                        后提交 422/GRAPH_INVALID/CYCLE
                        正式读取 [A 更新@1 → B, B@0 → 无]
                        """);
        }
    }

    private String create(String question) throws Exception {
        return data(send(write(post(DECISIONS), question,
            "{\"question\":\"%s\",\"status\":\"PENDING\"}".formatted(question))))
            .path("decisionId").asString();
    }

    private MockHttpServletRequestBuilder update(String from, String to, String question) {
        return write(patch(DECISIONS + "/" + from), "update-" + question,
            "{\"baseVersion\":0,\"question\":\"%s 更新\",\"dependsOnDecisionIds\":[\"%s\"]}"
                .formatted(question, to));
    }

    private static boolean graphWrite(String sql) {
        return sql.startsWith("with recursive") && sql.contains("decision_dependency")
            || sql.startsWith("update decision") || sql.startsWith("delete from decision_dependency")
            || sql.startsWith(INSERT_DEPENDENCY) || sql.startsWith("begin");
    }

    private static String operation(SqlObservation.StatementSample statement) {
        String sql = statement.sql();
        String operation = sql.startsWith("with recursive") ? "图校验"
            : sql.startsWith("update decision") ? "更新决策"
                : sql.startsWith("delete") ? "删除旧依赖"
                    : sql.startsWith("insert") ? "写入新依赖" : "重复 BEGIN";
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
