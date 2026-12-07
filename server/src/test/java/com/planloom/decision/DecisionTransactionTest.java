package com.planloom.decision;

import com.planloom.config.FileClockTestConfig;
import com.planloom.decision.model.enums.DecisionEnums.LinkTargetType;
import com.planloom.decision.service.DecisionService;
import com.planloom.SqlObservation.Sample;
import com.planloom.IsolatedWorkspace;
import com.planloom.SqlObservation;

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
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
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

@SpringBootTest
@Import({SqlObservation.class, FileClockTestConfig.class})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class DecisionTransactionTest {
    private static final String HOST = "localhost";
    private static final String DECISIONS = "/api/decisions";

    private static final String INSERT_DEPENDENCY = "insert into decision_dependency";

    private static final int RACE_TIMEOUT_SECONDS = 5;

    @TempDir
    static Path root;
    @Autowired
    MockMvc mvc;
    @Autowired
    JsonMapper json;
    @Autowired
    SqlObservation sql;
    @Autowired
    DataSource workspaceDataSource;
    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    TransactionTemplate transactions;
    @Autowired
    DecisionService decisions;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        Path home = Files.createDirectory(root.resolve("app"));
        Files.writeString(home.resolve("test-clock.json"), clock("2026-11-19T03:59:59Z"));
        IsolatedWorkspace.configure(properties, home);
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
                String id = item.path("decisionId").asString();
                if (!id.equals(first) && !id.equals(second)) {
                    continue;
                }
                assertThat(item.has("version")).isFalse();
                committed.add(item.path("question").asString() + " → "
                    + item.path("dependsOn").path(0).path("question").asString("无"));
            }
            assertThat(problem.path("graphViolation").path("path").valueStream().map(JsonNode::asString).toList())
                .containsExactly(second, first, second);
            assertThat(String.join("\n",
                "先提交 " + accepted.response().getResponse().getStatus() + "，连接 " + accepted.connections(),
                "同连接操作 " + writeDetails,
                "后提交 " + rejected.getResponse().getStatus() + "/" + problem.path("code").asString()
                    + "/" + problem.path("graphViolation").path("kind").asString(),
                "正式读取 " + committed.stream().sorted().toList()) + "\n").isEqualTo(
                    """
                        先提交 200，连接 1
                        同连接操作 [取得写锁:DEFERRED/false/false, 读取依赖图:DEFERRED/false/false, 更新决策:DEFERRED/false/false, 删除旧依赖:DEFERRED/false/false, 写入新依赖:DEFERRED/false/false]
                        后提交 422/GRAPH_INVALID/CYCLE
                        正式读取 [A 更新 → B, B → 无]
                        """);
        }
    }

    @Test
    void rejectedReferencesPreserveCurrentDecision() throws Exception {
        String id = create("独立决策");
        MvcResult missing = send(update(id, "42", "独立决策"));
        assertThat(missing.getResponse().getStatus()).isEqualTo(422);
        assertThat(json.readTree(missing.getResponse().getContentAsByteArray()).path("code").asString())
            .isEqualTo("REFERENCE_INVALID");

        MvcResult self = send(update(id, id, "独立决策"));
        JsonNode violation = json.readTree(self.getResponse().getContentAsByteArray()).path("graphViolation");
        assertThat(self.getResponse().getStatus()).isEqualTo(422);
        assertThat(violation.path("path").valueStream().map(JsonNode::asString).toList()).containsExactly(id, id);
        assertThat(decision(id).path("question").asString()).isEqualTo("独立决策");
        assertThat(decision(id).path("dependsOn").size()).isZero();
    }

    @Test
    void dependencyReplacementRejectsIndirectCyclesAndCanRemoveExistingEdges() throws Exception {
        String first = create("第一项");
        String second = create("第二项");
        String third = create("第三项");
        assertThat(send(update(first, second, "第一项")).getResponse().getStatus()).isEqualTo(200);
        assertThat(send(update(second, third, "第二项")).getResponse().getStatus()).isEqualTo(200);

        MvcResult rejected = send(update(third, first, "第三项"));
        assertThat(rejected.getResponse().getStatus()).isEqualTo(422);
        JsonNode violation = json.readTree(rejected.getResponse().getContentAsByteArray()).path("graphViolation");
        assertThat(violation.path("relation").asString()).isEqualTo("DECISION_DEPENDENCY");
        assertThat(violation.path("path").valueStream().map(JsonNode::asString).toList())
            .containsExactly(third, first, second, third);

        MvcResult cleared = send(write(patch(DECISIONS + "/" + second), "{\"dependsOnDecisionIds\":[]}"));
        assertThat(cleared.getResponse().getStatus()).isEqualTo(200);
        assertThat(data(cleared).path("dependsOn").size()).isZero();
        assertThat(send(update(third, first, "第三项")).getResponse().getStatus()).isEqualTo(200);
    }

    @Test
    void rejectsMissingOrRetiredLinkTargets() throws Exception {
        String id = create("无关联决策");
        MvcResult missing = send(write(patch(DECISIONS + "/" + id), """
            {"links":[{"targetType":"RULE","targetId":"42"}]}
            """));
        assertThat(missing.getResponse().getStatus()).isEqualTo(422);
        assertThat(json.readTree(missing.getResponse().getContentAsByteArray()).path("code").asString())
            .isEqualTo("REFERENCE_INVALID");
        MvcResult retired = send(get(DECISIONS).param("targetType", "MILESTONE").param("targetId", "42"));
        assertThat(retired.getResponse().getStatus()).isEqualTo(400);
        assertThat(decision(id).path("links").size()).isZero();
    }

    @Test
    void targetDeletionUnlinksPolymorphicReferencesAndDecisionDeletionCascades() throws Exception {
        jdbc.update("INSERT INTO rule (id, body, created_at, updated_at) VALUES (21, '先复习', 0, 0)");
        String parent = create("前置决策");
        MvcResult created = send(write(post(DECISIONS), """
            {"question":"相关决策","status":"PENDING","links":[{"targetType":"RULE","targetId":"21"}],
             "dependsOnDecisionIds":["%s"]}
            """.formatted(parent)));
        assertThat(created.getResponse().getStatus()).isEqualTo(201);
        JsonNode row = data(created);
        String id = row.path("decisionId").asString();
        assertThat(row.path("links").path(0).path("name").asString()).isEqualTo("先复习");
        assertThat(row.path("dependsOn").path(0).path("decisionId").asString()).isEqualTo(parent);

        transactions.executeWithoutResult(tx -> {
            decisions.unlinkDeletedTarget(LinkTargetType.RULE, 21);
            jdbc.update("DELETE FROM rule WHERE id = 21");
            tx.setRollbackOnly();
        });
        assertThat(decision(id).path("links").size()).isEqualTo(1);
        transactions.executeWithoutResult(tx -> {
            decisions.unlinkDeletedTarget(LinkTargetType.RULE, 21);
            jdbc.update("DELETE FROM rule WHERE id = 21");
        });
        assertThat(jdbc.queryForObject("SELECT count(*) FROM decision_link WHERE decision_id = ?", Long.class, id))
            .isZero();
        assertThat(decision(id).path("links").size()).isZero();

        jdbc.update("DELETE FROM decision WHERE id = ?", parent);
        assertThat(
            jdbc.queryForObject("SELECT count(*) FROM decision_dependency WHERE decision_id = ?", Long.class, id))
            .isZero();
        assertThat(decision(id).path("dependsOn").size()).isZero();
    }

    private JsonNode decision(String id) throws Exception {
        return data(send(get(DECISIONS))).path("items").valueStream()
            .filter(item -> id.equals(item.path("decisionId").asString())).findFirst().orElseThrow();
    }

    private String create(String question) throws Exception {
        return data(send(write(post(DECISIONS),
            "{\"question\":\"%s\",\"status\":\"PENDING\"}".formatted(question))))
            .path("decisionId").asString();
    }

    private MockHttpServletRequestBuilder update(String from, String to, String question) {
        return write(patch(DECISIONS + "/" + from),
            "{\"question\":\"%s 更新\",\"dependsOnDecisionIds\":[\"%s\"]}"
                .formatted(question, to));
    }

    private static boolean graphWrite(String sql) {
        return sql.startsWith("select decision_id, depends_on_decision_id from decision_dependency")
            || sql.startsWith("update decision") || sql.startsWith("delete from decision_dependency")
            || sql.startsWith(INSERT_DEPENDENCY) || sql.startsWith("begin");
    }

    private static String operation(SqlObservation.StatementSample statement) {
        String sql = statement.sql();
        String operation = sql.startsWith("select") ? "读取依赖图"
            : sql.startsWith("update decision set id = id") ? "取得写锁"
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

    private MockHttpServletRequestBuilder write(MockHttpServletRequestBuilder request, String body) {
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
