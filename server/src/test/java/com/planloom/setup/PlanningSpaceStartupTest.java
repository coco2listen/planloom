package com.planloom.setup;

import com.planloom.PlanloomApplication;
import com.planloom.config.SqliteDataSources;
import com.planloom.setup.model.enums.RelocationMode;
import jakarta.servlet.Filter;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.nio.file.attribute.FileTime;
import java.nio.file.attribute.PosixFilePermissions;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.sqlite.SQLiteException;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * 以真实 Spring、MockMvc 与临时 SQLite 验证启动前置状态及搬迁结果。
 *
 * @author silas
 * @since 2026-11-21
 */
class PlanningSpaceStartupTest {
    /** 规划空间设置的 Web 路径。 */
    private static final String SPACE = "/api/settings/planning-space";
    /** 更换位置的 Web 路径。 */
    private static final String RELOCATION = SPACE + "/relocation";
    /** 无需业务数据库的匿名健康读取。 */
    private static final String HEALTH = "/api/health";
    /** 需要访问业务数据库的标签读取。 */
    private static final String TAGS = "/api/activity-tags";
    /** 只观察 HTTP 响应与数据库发布后的文件。 */
    private static final String DATABASE = "planloom.db";
    /** 默认 Flyway 迁移的位置。 */
    private static final String MIGRATIONS = "classpath:db/migration";
    /** 旧库夹具中相邻 SQL 语句的分隔符。 */
    private static final String SQL_SEPARATOR = ";";

    @TempDir
    Path root;

    @Test
    void readyBeforeHealthAndUsesConfiguredWorkspaceOnRestart() throws Exception {
        Path home = home();
        int port = config(home, null);
        Path workspace = home.resolve("Planloom");
        Files.createDirectory(workspace);
        List<String> seen = new ArrayList<>();
        try (Session first = start(home, port)) {
            JsonNode health = first.data(first.request(get(HEALTH)));
            seen.add("第一次 HTTP: " + first.status() + " 字段: " + fieldNames(health));
            JsonNode space = first.data(first.request(get(SPACE)));
            seen.add("规划空间: " + space.path("status").asString() + " "
                + Path.of(space.path("directory").asString()).getFileName());
            seen.add("默认标签: " + first.data(first.request(get(TAGS))).path("items").size());
            seen.add("日界: " + first.data(first.request(get("/api/settings/business-day")))
                .path("current").path("boundaryTime").asString());
        }
        seen.add("配置写回: " + Path.of(JsonMapper.shared().readTree(Files.readAllBytes(home.resolve("config.json")))
            .path("workspace").asString()).getFileName());
        Path database = workspace.resolve(DATABASE);
        execute(database, "UPDATE schedule_setting SET focus_minutes = 37 WHERE id=1");
        try (Session restarted = start(home, port)) {
            seen.add("重启 HTTP: " + restarted.status());
            seen.add("重启后读写: " + restarted.createAndReadTask("新库重启后创建"));
            seen.add("分钟: " + query(database, "SELECT focus_minutes||'/'||rest_minutes FROM schedule_setting"));
            seen.add("初始写入: " + query(database, "SELECT count(*) FROM operation_record"
                + " WHERE operation_type='PROVISION_PLANNING_SPACE'"));
        }
        assertThat(String.join("\n", seen)).isEqualTo("""
            第一次 HTTP: 200 UP 字段: [pid, service, status]
            规划空间: AVAILABLE Planloom
            默认标签: 10
            日界: 00:00
            配置写回: Planloom
            重启 HTTP: 200 UP
            重启后读写: 201/新库重启后创建
            分钟: 37/10
            初始写入: 1
            """.strip());
    }

    @Test
    void completesAnExistingSchemaWithoutInitialSettings() throws Exception {
        Path home = home();
        Path workspace = Files.createDirectory(home.resolve("prepared"));
        int port = config(home, workspace);
        Path database = workspace.resolve(DATABASE);
        migrate(database, null);
        try (Session running = start(home, port)) {
            assertThat(running.status() + "\n" + running.data(running.request(get(TAGS))).path("items").size()
                + "\n" + query(database, "SELECT channel||':'||operation_type FROM operation_record")).isEqualTo("""
                    200 UP
                    10
                    SYSTEM:PROVISION_PLANNING_SPACE
                    """.strip());
        }
    }

    @Test
    void upgradesBeforeHealthAndKeepsExistingData() throws Exception {
        Path home = home();
        Path workspace = Files.createDirectory(home.resolve("legacy"));
        int port = config(home, workspace);
        Path database = workspace.resolve(DATABASE);
        migrate(database, "1");
        execute(database, """
            INSERT INTO goal (id, name, created_at, updated_at) VALUES (11, '旧目标', 1, 1), (12, '共享目标', 1, 1)
            """);
        execute(database, """
            INSERT INTO task (id, name, created_at, updated_at)
            VALUES (21, '原有独立', 1, 1), (22, '已解除归属', 1, 1), (23, '共享任务', 1, 1)
            """);
        execute(database, """
            INSERT INTO task_goal_link (id, task_id, goal_id, created_at, updated_at)
            VALUES (31, 23, 11, 1, 1), (32, 23, 12, 1, 1)
            """);
        execute(database, """
            INSERT INTO task_goal_period (id, task_id, goal_id, valid_from_at, valid_to_at)
            VALUES (41, 22, 11, 1, 2), (42, 23, 11, 1, NULL), (43, 23, 12, 1, NULL)
            """);
        String currentWork;
        try (Session running = start(home, port)) {
            JsonNode goals = running.data(running.request(get("/api/goals"))).path("items");
            JsonNode tasks = running.data(running.request(get("/api/tasks"))).path("items");
            currentWork = String.join("\n", running.status(),
                "目标: " + goals.valueStream().map(row -> row.path("name").asString()).toList(),
                "任务: " + tasks.valueStream().map(row -> row.path("name").asString()).sorted().toList(),
                "共享: " + tasks.valueStream().filter(row -> "共享任务".equals(row.path("name").asString())).findFirst()
                    .orElseThrow().path("attributions").size());
        }
        assertThat(String.join("\n", currentWork,
            query(database, "SELECT count(*) FROM pragma_table_info('planning_space') WHERE name='name'"),
            workspaceListing(workspace))).isEqualTo("""
                200 UP
                目标: [旧目标, 共享目标]
                任务: [共享任务, 原有独立, 已解除归属]
                共享: 2
                0
                [planloom.db]
                """.strip());
    }

    @Test
    void upgradesPublishedPlanHistoryBeforeServingTheDay() throws Exception {
        Path home = home();
        Path workspace = Files.createDirectory(home.resolve("legacy-formal-plan"));
        int port = config(home, workspace);
        Files.writeString(home.resolve("test-clock.json"), """
            {"mode":"FIXED","instant":"2026-11-22T01:00:00Z"}
            """);
        Path oldDatabase = home.resolve("legacy-v19.db");
        migrate(oldDatabase, "19");
        seedLegacyFormalPlan(oldDatabase);
        Path database = Files.copy(oldDatabase, workspace.resolve(DATABASE));
        String planIdentity = """
            SELECT id || '/' || business_date || '/' || published_at FROM day_plan WHERE id = 60
            """;
        String dayPath = "/api/days/2026-11-20";
        List<String> observed = new ArrayList<>();
        observed.add("旧计划: " + query(oldDatabase, planIdentity));
        try (Session running = start(home, port)) {
            MvcResult response = running.request(get(dayPath));
            JsonNode day = running.data(response);
            JsonNode current = day.path("items").path(0);
            JsonNode formal = day.path("formalPlan");
            observed.add("日视图: " + response.getResponse().getStatus() + "/" + formal.path("businessDate").asString()
                + "/" + formal.path("publishedAt").asString() + "/" + formal.path("versionNo").asInt());
            observed.add("当前项: " + current.path("planItemId").asString() + "/"
                + current.path("aiReason").isNull() + "/" + current.path("execution").path("status").asString()
                + "/" + current.path("review").path("passedAt").asString());
            JsonNode execution = current.path("execution");
            observed.add("执行时段: " + execution.path("actualSeconds").asInt() + " 秒/"
                + execution.path("segments").path(0).path("segmentId").asString());
            JsonNode expired = running.data(running.request(get("/api/days/2026-11-21")));
            JsonNode active = running.data(running.request(get("/api/days/2026-11-22")));
            observed.add("未发布的日期: " + expired.path("items").size() + "/" + active.path("items").size());
            JsonNode history = running.data(running.request(get(dayPath + "/plan-versions"))).path("items");
            for (JsonNode version : history) {
                JsonNode origin = version.path("draftOrigin");
                observed.add("版本: " + version.path("versionNo").asInt() + "/" + version.path("origin").asString()
                    + "/" + version.path("change").path("channel").asString()
                    + (origin.isMissingNode() ? "" : "/" + origin.path("aiGenerated").asBoolean() + "/"
                        + origin.path("webEditedBeforePublish").asBoolean())
                    + " " + version.path("items").valueStream().map(row -> row.path("planItemId").asString()
                        + "=" + row.path("aiReason")).toList());
            }
        }
        observed.add("草稿对象: " + query(database, "SELECT count(*) FROM sqlite_schema WHERE name LIKE '%draft%'"));
        observed.add("旧外键: " + query(database,
            "SELECT count(*) FROM pragma_foreign_key_list('day_plan') WHERE \"table\" != 'business_day'"));
        observed.add("剩余身份: " + query(database, "SELECT group_concat(id) FROM (SELECT id FROM plan_item ORDER BY id)"));
        observed.add("剩余收据: " + query(database, "SELECT group_concat(resource_type) FROM idempotency_record"));
        observed.add("发布审计: " + query(database, "SELECT operation_type FROM operation_record WHERE id = 4"));
        observed.add("升级后: " + query(database, planIdentity));
        observed.add("外键: " + query(database, "SELECT count(*) FROM pragma_foreign_key_check"));
        observed.add("复合外键: " + rejectedWrite(database, """
            INSERT INTO plan_version (id, day_plan_id, business_date, version_no, operation_id, created_at)
            VALUES (180, 60, '2026-11-21', 3, 5, 1)
            """));
        observed.add("快照更新: " + rejectedWrite(database, """
            UPDATE plan_version_item SET ai_reason = '改写' WHERE plan_item_id = 20
            """));
        observed.add("快照删除: " + rejectedWrite(database, "DELETE FROM plan_version_item WHERE plan_item_id = 20"));
        seedDirectFormalPlan(database);
        try (Session running = start(home, port)) {
            observed.add("重启: " + running.status() + "/" + running.request(get(dayPath)).getResponse().getStatus());
            observed.add("重启后读写: " + running.createAndReadTask("旧库升级后创建"));
            JsonNode direct = running.data(running.request(get("/api/days/2026-11-21/plan-versions")))
                .path("items").path(0);
            observed.add("直接首版: " + direct.path("versionNo").asInt() + "/" + direct.path("origin").asString()
                + "/" + direct.path("change").path("channel").asString() + "/"
                + direct.path("draftOrigin").isMissingNode());
        }
        assertThat(String.join("\n", observed)).isEqualTo("""
            旧计划: 60/2026-11-20/1795168800000
            日视图: 200/2026-11-20/2026-11-20T10:00:00Z/2
            当前项: 21/true/COMPLETED/2026-11-20T13:00:00Z
            执行时段: 3600 秒/81
            未发布的日期: 0/0
            版本: 2/PLAN_EDIT/WEB [21=null]
            版本: 1/PUBLISHED_FROM_DRAFT/WEB/true/true [20="先做准备", 21=null]
            草稿对象: 0
            旧外键: 0
            剩余身份: 20,21,25
            剩余收据: PLAN
            发布审计: PUBLISH_DRAFT
            升级后: 60/2026-11-20/1795168800000
            外键: 0
            复合外键: SQLITE_CONSTRAINT_FOREIGNKEY
            快照更新: SQLITE_CONSTRAINT_TRIGGER
            快照删除: SQLITE_CONSTRAINT_TRIGGER
            重启: 200 UP/200
            重启后读写: 201/旧库升级后创建
            直接首版: 1/CREATED_DIRECTLY/MCP/true
            """.strip());
    }

    private static void seedLegacyFormalPlan(Path database) throws SQLException {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database + "?foreign_keys=on");
            Statement statement = connection.createStatement()) {
            String fixture =
                """
                    INSERT INTO operation_record (id, channel, operation_type, occurred_at)
                    VALUES (1, 'SYSTEM', 'PROVISION_PLANNING_SPACE', 1), (2, 'MCP', 'REPLACE_DRAFT', 2),
                           (3, 'WEB', 'UPDATE_DRAFT_ITEM', 3), (4, 'WEB', 'PUBLISH_DRAFT', 1795168800000),
                           (5, 'WEB', 'DELETE_PLAN_ITEM', 1795172400000),
                           (6, 'WEB', 'CONFIRM_REVIEW_PASS', 1795179600000);
                    INSERT INTO day_boundary_setting (id, effective_from_date, boundary_time, zone_id, operation_id,
                        created_at) VALUES (7, '2026-11-20', '00:00', 'UTC', 1, 1);
                    INSERT INTO business_day (business_date, start_at, end_at, zone_id, boundary_time,
                        day_boundary_setting_id, published_at)
                    VALUES ('2026-11-20', 1795132800000, 1795219200000, 'UTC', '00:00', 7, 1795168800000),
                           ('2026-11-21', 1795219200000, 1795305600000, 'UTC', '00:00', 7, NULL),
                           ('2026-11-22', 1795305600000, 1795392000000, 'UTC', '00:00', 7, NULL);
                    INSERT INTO activity_tag (id, name, category, color_key, created_at, updated_at)
                    VALUES (8, '旧休闲标签', 'LIFE', 'rest', 1, 1), (9, '旧学习标签', 'TASK', 'study', 1, 1);
                    INSERT INTO task (id, name, created_at, updated_at) VALUES (10, '旧复习任务', 1, 1);
                    INSERT INTO review_sequence (id, task_id, base_business_date, interval_days_1,
                        interval_days_2, interval_days_3, interval_days_4, interval_days_5, created_at, updated_at)
                    VALUES (11, 10, '2026-11-20', 1, 3, 7, 14, 30, 1, 1);
                    INSERT INTO plan_item (id, business_date, created_at)
                    VALUES (20, '2026-11-20', 2), (21, '2026-11-20', 2), (22, '2026-11-20', 2),
                           (23, '2026-11-21', 2), (24, '2026-11-22', 2), (25, '2026-11-20', 2);
                    INSERT INTO draft (id, business_date, status, resolved_at, version, created_at, updated_at)
                    VALUES (30, '2026-11-20', 'PUBLISHED', 1795168800000, 1, 2, 1795168800000),
                           (31, '2026-11-20', 'REJECTED', 1795168800001, 1, 2, 1795168800001),
                           (32, '2026-11-21', 'ACTIVE', NULL, 0, 2, 2),
                           (33, '2026-11-22', 'ACTIVE', NULL, 0, 2, 2);
                    INSERT INTO draft_revision (id, draft_id, business_date, revision_no, operation_id, created_at)
                    VALUES (40, 30, '2026-11-20', 1, 2, 2), (41, 30, '2026-11-20', 2, 3, 3),
                           (42, 31, '2026-11-20', 1, 2, 2), (43, 32, '2026-11-21', 1, 2, 2),
                           (44, 33, '2026-11-22', 1, 2, 2);
                    INSERT INTO draft_revision_item (draft_revision_id, plan_item_id, business_date, kind,
                        task_id, review_sequence_id, review_round, activity_tag_id, start_at, end_at, ai_reason, life_title)
                    VALUES (40, 20, '2026-11-20', 'LIFE', NULL, NULL, NULL, 8, 1795172400000, 1795176000000,
                            '先做准备', '准备'),
                           (40, 21, '2026-11-20', 'REVIEW', 10, 11, 1, 9, 1795176000000, 1795179600000, NULL, NULL),
                           (41, 20, '2026-11-20', 'LIFE', NULL, NULL, NULL, 8, 1795173300000, 1795176000000,
                            '先做准备', '准备'),
                           (41, 21, '2026-11-20', 'REVIEW', 10, 11, 1, 9, 1795176000000, 1795179600000, NULL, NULL),
                           (42, 22, '2026-11-20', 'LIFE', NULL, NULL, NULL, 8, 1795176000000, 1795179600000,
                            NULL, '拒绝安排'),
                           (42, 25, '2026-11-20', 'LIFE', NULL, NULL, NULL, 8, 1795176000000, 1795179600000,
                            NULL, '已有正式执行的身份'),
                           (43, 23, '2026-11-21', 'LIFE', NULL, NULL, NULL, 8, 1795222800000, 1795226400000,
                            NULL, '已过期安排'),
                           (44, 24, '2026-11-22', 'LIFE', NULL, NULL, NULL, 8, 1795309200000, 1795312800000,
                            NULL, '仍有效安排');
                    INSERT INTO draft_revision_unscheduled (draft_revision_id, task_id, reason)
                    VALUES (44, 10, '未安排原因');
                    INSERT INTO idempotency_record (idempotency_key, channel, request_fingerprint, http_status,
                        resource_type, resource_id, operation_id, created_at)
                    VALUES ('draft-write', 'MCP', 'draft', 200, 'DRAFT', 33, 2, 2),
                           ('publish', 'WEB', 'publish', 200, 'PLAN', 60, 4, 1795168800000);
                    INSERT INTO day_plan (id, business_date, published_draft_revision_id, current_version_no,
                        version, published_at, updated_at)
                    VALUES (60, '2026-11-20', 41, 2, 1, 1795168800000, 1795172400000);
                    INSERT INTO plan_version (id, day_plan_id, business_date, version_no, operation_id, created_at)
                    VALUES (70, 60, '2026-11-20', 1, 4, 1795168800000), (71, 60, '2026-11-20', 2, 5, 1795172400000);
                    INSERT INTO plan_version_item (plan_version_id, plan_item_id, business_date, kind, task_id,
                        review_sequence_id, review_round, activity_tag_id, start_at, end_at, life_title)
                    SELECT 70, plan_item_id, business_date, kind, task_id, review_sequence_id, review_round,
                        activity_tag_id, start_at, end_at, life_title FROM draft_revision_item WHERE draft_revision_id = 41
                    UNION ALL
                    SELECT 71, plan_item_id, business_date, kind, task_id, review_sequence_id, review_round,
                        activity_tag_id, start_at, end_at, life_title FROM draft_revision_item WHERE draft_revision_id = 41
                        AND plan_item_id = 21;
                    INSERT INTO plan_item_execution (plan_item_id, status, created_at, updated_at)
                    VALUES (20, 'NOT_STARTED', 1795168800000, 1795168800000),
                           (21, 'COMPLETED', 1795168800000, 1795179600000),
                           (25, 'NOT_STARTED', 1795168800000, 1795168800000);
                    INSERT INTO execution_segment (id, plan_item_id, business_date, started_at, ended_at, created_at, updated_at)
                    VALUES (81, 21, '2026-11-20', 1795176000000, 1795179600000, 1795176000000, 1795179600000);
                    INSERT INTO review_pass (id, review_sequence_id, round_no, plan_item_id, completion_business_date,
                        confirmed_at, operation_id) VALUES (80, 11, 1, 21, '2026-11-20', 1795179600000, 6)
                    """;
            for (String sql : fixture.split(SQL_SEPARATOR)) {
                statement.executeUpdate(sql);
            }
        }
    }

    private static void seedDirectFormalPlan(Path database) throws SQLException {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database + "?foreign_keys=on");
            Statement statement = connection.createStatement()) {
            statement.executeUpdate("""
                INSERT INTO operation_record (id, channel, operation_type, occurred_at)
                VALUES (91, 'MCP', 'CREATE_FORMAL_PLAN', 1795179600000)
                """);
            statement.executeUpdate("""
                UPDATE business_day SET published_at = 1795179600000 WHERE business_date = '2026-11-21'
                """);
            statement.executeUpdate("""
                INSERT INTO day_plan (id, business_date, current_version_no, published_at, updated_at)
                VALUES (92, '2026-11-21', 1, 1795179600000, 1795179600000)
                """);
            statement.executeUpdate("""
                INSERT INTO plan_version (id, day_plan_id, business_date, version_no, operation_id, created_at)
                VALUES (93, 92, '2026-11-21', 1, 91, 1795179600000)
                """);
        }
    }

    private static String rejectedWrite(Path database, String sql) throws SQLException {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database + "?foreign_keys=on");
            Statement statement = connection.createStatement()) {
            connection.setAutoCommit(false);
            try {
                statement.executeUpdate(sql);
                return "允许";
            } catch (SQLiteException rejected) {
                return rejected.getResultCode().name();
            } finally {
                connection.rollback();
            }
        }
    }

    @Test
    void preservesLegacyWeekTemplatesWhenOpeningNewSpace() throws Exception {
        Path home = home();
        Path workspace = Files.createDirectory(home.resolve("legacy-template"));
        Path database = workspace.resolve(DATABASE);
        Path recovery = home.resolve("recovery");
        int port = config(home, workspace);
        migrate(database, "1");
        execute(database, """
            INSERT INTO operation_record (id, channel, operation_type, occurred_at)
            VALUES (1, 'WEB', 'SAVE_SCHEDULE_TEMPLATE', 1)
            """);
        execute(database, """
            INSERT INTO week_template_version (id, effective_from_date, operation_id, created_at, updated_at)
            VALUES (2, '2026-11-29', 1, 1, 1)
            """);
        execute(database, """
            INSERT INTO activity_tag (id, name, category, color_key, created_at, updated_at)
            VALUES (3, '学习', 'TASK', 'study', 1, 1)
            """);
        execute(database, """
            INSERT INTO week_template_slot (id, template_version_id, weekday, start_time, end_time, activity_tag_id,
                activity_name) VALUES (4, 2, 7, '09:00', '10:00', 3, '旧安排')
            """);
        Path original = Files.copy(database, home.resolve("before-upgrade.db"));
        List<String> observed = new ArrayList<>();
        try (Session running = start(home, port)) {
            JsonNode state = running.data(running.request(get(SPACE)));
            observed.add(running.status() + " " + state.path("status").asString());
            observed.add(state.path("reason").asString());
            observed.add("业务: " + running.problem(running.request(get(TAGS))));
            observed.add("搬迁: " + running.schedule("MOVE", recovery, false, null));
            observed.add("新建: " + running.schedule("NEW", recovery, false, null));
        }
        try (Session running = start(home, port)) {
            JsonNode state = running.data(running.request(get(SPACE)));
            observed.add(running.status() + " " + state.path("status").asString() + " "
                + Path.of(state.path("directory").asString()).getFileName());
        }
        observed.add("旧库: " + migrationVersions(database) + " " + query(database,
            "SELECT weekday || ':' || start_time || '–' || end_time || ':' || activity_name FROM week_template_slot"));
        observed.add("旧库字节变化位置: " + Files.mismatch(original, database));
        observed.add("原目录: " + workspaceListing(workspace));
        assertThat(String.join("\n", observed)).isEqualTo("""
            200 DEGRADED UNAVAILABLE
            数据库包含 V1 旧周模板，暂不能升级。原库已保留。请使用原版本读取旧安排，或在设置中新建空规划空间并保留原目录。
            业务: 503 SERVICE_UNAVAILABLE
            搬迁: 422 PLANNING_SPACE_LOCATION_INVALID
            新建: 200 NEW recovery false
            200 UP AVAILABLE recovery
            旧库: 1 7:09:00–10:00:旧安排
            旧库字节变化位置: -1
            原目录: [planloom.db]
            """.strip());
    }

    @Test
    void retainsCompatibleBackupAndOriginalWhenUpgradeFails() throws Exception {
        Path home = home();
        Path workspace = Files.createDirectory(home.resolve("broken-upgrade"));
        int port = config(home, workspace);
        Path database = workspace.resolve(DATABASE);
        migrate(database, "1");
        execute(database, "ALTER TABLE planning_space DROP COLUMN name");
        String observation;
        try (Session running = start(home, port)) {
            JsonNode state = running.data(running.request(get(SPACE)));
            String backup = query(Path.of(state.path("backupPath").asString()), "PRAGMA integrity_check");
            observation = running.status() + " " + state.path("reason").asString() + "\n"
                + "旧库: " + migrationVersions(database) + " 备份: " + backup
                + "\n业务: " + running.problem(running.request(get(TAGS)));
        }
        assertThat(observation).isEqualTo("""
            200 DEGRADED 规划空间数据库升级失败
            旧库: 1 备份: ok
            业务: 503 SERVICE_UNAVAILABLE
            """.strip());
    }

    @Test
    void rollsBackDraftRetirementWhenForeignKeyCheckFails() throws Exception {
        Path home = home();
        Path workspace = Files.createDirectory(home.resolve("broken-draft-retirement"));
        int port = config(home, workspace);
        Path database = workspace.resolve(DATABASE);
        migrate(database, "19");
        seedLegacyFormalPlan(database);
        migrate(database, "20");
        // 模拟旧库曾在关闭外键的连接中写入的坏数据。
        execute(database, """
            INSERT INTO plan_version (id, day_plan_id, business_date, version_no, operation_id, created_at)
            VALUES (72, 99, '2026-11-20', 1, 5, 1)
            """);
        Path original = Files.copy(database, home.resolve("before-upgrade.db"));
        List<String> observed = new ArrayList<>();
        try (Session running = start(home, port)) {
            JsonNode state = running.data(running.request(get(SPACE)));
            Path backup = Path.of(state.path("backupPath").asString());
            Path candidate = backup.resolveSibling("candidate").resolve(DATABASE);
            observed.add(running.status() + " " + state.path("reason").asString());
            observed.add("旧库字节未变: " + (Files.mismatch(database, original) == -1));
            observed.add("备份: " + query(backup, "SELECT max(CAST(version AS INTEGER)) FROM flyway_schema_history")
                + "/" + query(backup, "SELECT count(*) FROM draft"));
            observed.add("候选: " + query(candidate, """
                SELECT (SELECT count(*) FROM flyway_schema_history WHERE version = '21') || '/' ||
                       (SELECT count(*) FROM draft) || '/' || (SELECT count(*) FROM draft_revision_item) || '/' ||
                       (SELECT count(*) FROM idempotency_record WHERE resource_type = 'DRAFT') || '/' ||
                       (SELECT published_draft_revision_id FROM day_plan WHERE id = 60)
                """));
            observed.add("业务: " + running.problem(running.request(get(TAGS))));
        }
        // 修复夹具中的坏行后，用同一规划空间重新启动升级。
        execute(database, "DROP TRIGGER trg_plan_version_no_delete");
        execute(database, "DELETE FROM plan_version WHERE id = 72");
        execute(database, """
            CREATE TRIGGER trg_plan_version_no_delete BEFORE DELETE ON plan_version
            BEGIN SELECT RAISE(ABORT, 'SNAPSHOT_IMMUTABLE'); END;
            """);
        try (Session recovered = start(home, port)) {
            observed.add("恢复: " + recovered.status()
                + "/" + recovered.request(get("/api/days/2026-11-20")).getResponse().getStatus()
                + "/" + query(database, "SELECT count(*) FROM pragma_foreign_key_check"));
        }
        observed.add("恢复目录: " + workspaceListing(workspace));
        assertThat(String.join("\n", observed)).isEqualTo("""
            200 DEGRADED 规划空间数据库升级失败
            旧库字节未变: true
            备份: 20/4
            候选: 0/4/8/1/41
            业务: 503 SERVICE_UNAVAILABLE
            恢复: 200 UP/200/0
            恢复目录: [planloom.db]
            """.strip());
    }

    @Test
    void rejectsOldDatabaseWithChangedMigrationChecksum() throws Exception {
        Path home = home();
        Path workspace = Files.createDirectory(home.resolve("invalid-checksum"));
        int port = config(home, workspace);
        Path database = workspace.resolve(DATABASE);
        migrate(database, "19");
        execute(database, "UPDATE flyway_schema_history SET checksum = checksum + 1 WHERE version = '19'");
        Path original = Files.copy(database, home.resolve("invalid-checksum.db"));
        try (Session running = start(home, port)) {
            JsonNode state = running.data(running.request(get(SPACE)));
            assertThat(String.join("\n", running.status(), state.path("reason").asString(),
                running.problem(running.request(get(TAGS))), "旧库字节未变: " + (Files.mismatch(database, original) == -1),
                workspaceListing(workspace))).isEqualTo("""
                    200 DEGRADED
                    无法读取规划空间数据库或验证其结构
                    503 SERVICE_UNAVAILABLE
                    旧库字节未变: true
                    [planloom.db]
                    """.strip());
        }
    }

    @Test
    void keepsServingIfPublishedUpgradeBackupCannotBeRemoved() throws Exception {
        Path home = home();
        Path workspace = Files.createDirectory(home.resolve("residue"));
        int port = config(home, workspace);
        migrate(workspace.resolve(DATABASE), null);
        UUID id = UUID.randomUUID();
        Files.writeString(home.resolve("workspace-staging.json"),
            JsonMapper.shared().writeValueAsString(new StagingFixture(workspace.toString(),
                fileKey(workspace), id)));
        Path stage = Files.createDirectory(workspace.resolve(".planloom-workspace-" + id));
        Path backup = Files.writeString(stage.resolve("backup.db"), "恢复文件");
        Files.setPosixFilePermissions(stage, PosixFilePermissions.fromString("r-x------"));
        try (Session running = start(home, port)) {
            JsonNode state = running.data(running.request(get(SPACE)));
            assertThat(running.status() + " " + state.path("status").asString()
                + "\n" + Path.of(state.path("residualPath").asString()).getFileName()
                + " " + Files.readString(backup)).isEqualTo("""
                    200 UP AVAILABLE
                    backup.db 恢复文件
                    """.strip());
        } finally {
            Files.setPosixFilePermissions(stage, PosixFilePermissions.fromString("rwx------"));
        }
    }

    @Test
    void refusesFutureSchemaUnreadableDatabaseAndForeignDirectory() throws Exception {
        Path future = Files.createDirectory(root.toRealPath().resolve("future"));
        migrate(future.resolve(DATABASE), "1");
        execute(future.resolve(DATABASE), "UPDATE flyway_schema_history SET version='500' WHERE version='1'");
        Path unreadable = Files.createDirectory(root.toRealPath().resolve("unreadable"));
        Files.writeString(unreadable.resolve(DATABASE), "不是数据库");
        Path nonempty = Files.createDirectory(root.toRealPath().resolve("nonempty"));
        Files.writeString(nonempty.resolve("keep.txt"), "用户数据");
        Path unavailable = Files.writeString(root.toRealPath().resolve("not-a-directory"), "文件");
        List<String> observed = new ArrayList<>();
        for (Path path : List.of(future, unreadable, nonempty, unavailable)) {
            Path home = home();
            int port = config(home, path);
            try (Session running = start(home, port)) {
                JsonNode state = running.data(running.request(get(SPACE)));
                observed.add(running.status() + " " + state.path("reason").asString());
            }
        }
        observed.add("原目录: " + workspaceListing(nonempty) + " " + Files.readString(nonempty.resolve("keep.txt")));
        assertThat(String.join("\n", observed)).isEqualTo("""
            200 DEGRADED 规划空间数据库版本高于当前应用支持的版本
            200 DEGRADED 无法读取规划空间数据库或验证其结构
            200 DEGRADED 目录非空且不是规划空间
            200 DEGRADED 无法读取或写入规划空间；请检查目录及数据库权限
            原目录: [keep.txt] 用户数据
            """.strip());
    }

    @Test
    void moveCleansMigratedDatabaseAndPreservesUserFiles() throws Exception {
        Path home = home();
        Path old = root.toRealPath().resolve("move-source");
        Path target = Files.createDirectory(root.toRealPath().resolve("move-destination"));
        int port = config(home, old);
        List<String> observed = new ArrayList<>();
        try (Session running = start(home, port)) {
            insertExistingGoal(old.resolve(DATABASE));
            Files.createDirectory(old.resolve("snapshot"));
            Files.writeString(old.resolve("snapshot/custom.html"), "以前的快照");
            Files.createSymbolicLink(old.resolve("snapshot/symlink"), home.resolve("config.json"));
            Files.writeString(old.resolve("old-marker"), "用户文件");
            observed.add(running.schedule("MOVE", target, true, null));
            observed.add("重启前: " + Files.exists(old) + " " + workspaceListing(target));
        }
        try (Session restarted = start(home, port)) {
            observed.add("重启后: " + restarted.status() + " " + workspaceListing(old));
            observed.add("旧文件: " + Files.readString(old.resolve("old-marker")) + " "
                + Files.readString(old.resolve("snapshot/custom.html")));
            observed.add("旧链接保留: "
                + Files.readSymbolicLink(old.resolve("snapshot/symlink")).equals(home.resolve("config.json")));
            observed.add("新空间包含历史文件目录: " + Files.exists(target.resolve("snapshot")));
            observed.add("搬迁后目标: " + restarted.goalNames());
            observed.add("新库: " + query(target.resolve(DATABASE), "PRAGMA integrity_check"));
        }
        assertThat(String.join("\n", observed)).isEqualTo("""
            200 MOVE move-destination false
            重启前: true []
            重启后: 200 UP [old-marker, snapshot]
            旧文件: 用户文件 以前的快照
            旧链接保留: true
            新空间包含历史文件目录: false
            搬迁后目标: [原有目标]
            新库: ok
            """.strip());
    }

    @Test
    void reportsMissingSourceDatabaseWhenSchedulingRelocation() throws Exception {
        Path home = home();
        Path source = root.toRealPath().resolve("move-source-missing-file");
        Path target = root.toRealPath().resolve("move-target-unused");
        Path database = source.resolve(DATABASE);
        Path parked = source.resolve("parked.db");
        int port = config(home, source);
        try (Session running = start(home, port)) {
            Files.move(database, parked);
            try {
                MvcResult response = running.write(post(RELOCATION), running.json().writeValueAsString(
                    new RelocationFixture("MOVE", target.toString(), false, null)));
                String detail = running.json().readTree(response.getResponse().getContentAsByteArray())
                    .path("detail").asString();
                JsonNode space = running.data(running.request(get(SPACE)));
                assertThat(String.join("\n", running.problem(response), detail,
                    "目标目录存在: " + Files.exists(target), "无待处理搬迁: " + space.path("pendingRelocation").isMissingNode()))
                    .isEqualTo("""
                        422 PLANNING_SPACE_LOCATION_INVALID
                        无法核实当前规划空间的数据库。请检查原位置的数据库文件是否存在且可读，再重试。
                        目标目录存在: false
                        无待处理搬迁: true
                        """.strip());
            } finally {
                Files.move(parked, database);
            }
        }
    }

    @Test
    void newSpaceRequiresExactDeleteConfirmationAndCanCancel() throws Exception {
        Path home = home();
        Path old = root.toRealPath().resolve("new-source");
        Path target = root.toRealPath().resolve("new-destination");
        int port = config(home, old);
        List<String> observed = new ArrayList<>();
        try (Session running = start(home, port)) {
            insertExistingGoal(old.resolve(DATABASE));
            observed.add(running.schedule("NEW", target, true, "错误路径"));
            observed.add(running.schedule("NEW", target, false, null));
            observed.add("重复安排: " + running.schedule("NEW", root.toRealPath().resolve("other"), false, null));
            observed.add("取消: " + running.data(running.write(delete(RELOCATION), null))
                .path("pendingRelocation").isMissingNode());
            observed.add(running.schedule("NEW", target, false, null));
        }
        try (Session restarted = start(home, port)) {
            observed.add(restarted.status() + " 旧空间保留: " + Files.exists(old));
            observed.add("新空间目标: " + restarted.goalNames());
            Path second = root.toRealPath().resolve("second-new");
            observed.add(restarted.schedule("NEW", second, true, target.toString()));
        }
        try (Session restarted = start(home, port)) {
            observed.add(restarted.status() + " 确认的旧空间保留: " + Files.exists(target));
        }
        assertThat(String.join("\n", observed)).isEqualTo("""
            422 PLANNING_SPACE_LOCATION_INVALID
            200 NEW new-destination false
            重复安排: 422 PLANNING_SPACE_LOCATION_INVALID
            取消: true
            200 NEW new-destination false
            200 UP 旧空间保留: true
            新空间目标: []
            200 NEW second-new true
            200 UP 确认的旧空间保留: false
            """.strip());
    }

    @Test
    void rejectsNonemptyDestinationAndRetainsWorkspaceWhenSourceDatabaseIsReplaced() throws Exception {
        Path home = home();
        Path old = root.toRealPath().resolve("rollback-source");
        Path target = Files.createDirectory(root.toRealPath().resolve("rollback-destination"));
        Path added = Files.writeString(target.resolve("must-keep"), "其他文件");
        int port = config(home, old);
        List<String> observed = new ArrayList<>();
        try (Session running = start(home, port)) {
            observed.add(running.schedule("MOVE", target, false, null) + " " + Files.readString(added));
            Files.delete(added);
            observed.add(running.schedule("MOVE", target, false, null));
            insertExistingGoal(old.resolve(DATABASE));
        }
        Path replacement = Files.copy(old.resolve(DATABASE), old.resolve("replacement.db"));
        Files.move(replacement, old.resolve(DATABASE), StandardCopyOption.REPLACE_EXISTING);
        try (Session restarted = start(home, port)) {
            JsonNode state = restarted.data(restarted.request(get(SPACE)));
            observed.add(restarted.status() + " " + Path.of(state.path("directory").asString()).getFileName());
            observed.add(state.path("relocationFailure").asString() + " " + workspaceListing(target));
            observed.add("失败目标: " + Path.of(state.path("relocationFailureTargetPath").asString()).getFileName()
                + " 待处理: " + state.path("pendingRelocation").getNodeType());
            observed.add("旧库目标: " + restarted.goalNames());
        }
        assertThat(String.join("\n", observed)).isEqualTo("""
            422 PLANNING_SPACE_LOCATION_INVALID 其他文件
            200 MOVE rollback-destination false
            200 UP rollback-source
            当前规划空间数据库已更换 []
            失败目标: rollback-destination 待处理: MISSING
            旧库目标: [原有目标]
            """.strip());
    }

    @Test
    void recoversOriginalIfPublishedTargetDisappearsBeforeOldDeletion() throws Exception {
        Path home = home();
        Path old = root.toRealPath().resolve("recover-source");
        Path target = Files.createDirectory(root.toRealPath().resolve("recover-target"));
        int port = config(home, old);
        String before;
        try (Session running = start(home, port)) {
            before = running.status();
            execute(old.resolve(DATABASE),
                "INSERT INTO goal (id, name, created_at, updated_at) VALUES (11, '保留原目标', 1, 1)");
        }
        Path published = Files.copy(old.resolve(DATABASE), target.resolve(DATABASE));
        CleanupFixture cleanup = new CleanupFixture(UUID.randomUUID(), old.toString(), fileKey(old), true,
            fileKey(target), fileKey(published));
        Files.writeString(home.resolve("config.json"),
            JsonMapper.shared().writeValueAsString(new PublishedFixture(port, target.toString(), cleanup)));
        Files.delete(published);
        Files.delete(target);
        try (Session restarted = start(home, port)) {
            JsonNode state = restarted.data(restarted.request(get(SPACE)));
            assertThat(before + " → " + restarted.status() + " "
                + Path.of(state.path("directory").asString()).getFileName()
                + "\n" + state.path("relocationFailure").asString()
                + "\n失败目标: " + Path.of(state.path("relocationFailureTargetPath").asString()).getFileName()
                + "\n" + Files.exists(target)
                + "\n" + query(old.resolve(DATABASE), "SELECT name FROM goal WHERE id=11")).isEqualTo("""
                    200 UP → 200 UP recover-source
                    搬迁目标已丢失或更换，继续使用原规划空间
                    失败目标: recover-target
                    false
                    保留原目标
                    """.strip());
        }
    }

    @Test
    void preservesReplacedDatabaseOrLegacySourceAfterTargetPublication() throws Exception {
        List<String> observed = new ArrayList<>();
        for (boolean legacy : List.of(false, true)) {
            Path home = home();
            Path old = Files.createDirectory(home.resolve("source"));
            Path target = Files.createDirectory(home.resolve("target"));
            int port = config(home, old);
            Path oldDatabase = old.resolve(DATABASE);
            migrate(oldDatabase, null);
            Path published = Files.copy(oldDatabase, target.resolve(DATABASE));
            JsonMapper json = JsonMapper.shared();
            CleanupFixture cleanup = new CleanupFixture(UUID.randomUUID(), old.toString(), fileKey(old), true,
                fileKey(target), fileKey(published));
            ObjectNode config = json.valueToTree(new PublishedFixture(port, target.toString(), cleanup));
            if (!legacy) {
                ObjectNode pending = (ObjectNode)config.get("cleanup");
                pending.put("mode", RelocationMode.MOVE.name());
                pending.put("sourceDatabaseVersion", versionWithoutWal(oldDatabase));
                Files.move(oldDatabase, home.resolve("previous-database"));
                Files.writeString(oldDatabase, "用户的新文件");
            }
            Files.writeString(old.resolve("keep.txt"), "保留");
            Files.writeString(home.resolve("config.json"), json.writeValueAsString(config));
            try (Session restarted = start(home, port)) {
                JsonNode state = restarted.data(restarted.request(get(SPACE)));
                observed.add((legacy ? "legacy" : RelocationMode.MOVE.name()) + ": " + restarted.status()
                    + " " + workspaceListing(old)
                    + " 残留: " + state.path("residualPath").asString("无").replace(old.toString(), "<原目录>"));
                if (!legacy) {
                    observed.add("同名文件: " + Files.readString(oldDatabase));
                }
            }
        }
        assertThat(String.join("\n", observed)).isEqualTo("""
            MOVE: 200 UP [keep.txt, planloom.db] 残留: <原目录>
            同名文件: 用户的新文件
            legacy: 200 UP [keep.txt, planloom.db] 残留: 无
            """.strip());
    }

    @Test
    void preservesDatabaseModifiedAfterTargetPublication() throws Exception {
        Path home = home();
        Path old = Files.createDirectory(home.resolve("old"));
        Path target = Files.createDirectory(home.resolve("published"));
        int port = config(home, old);
        Path oldDatabase = old.resolve(DATABASE);
        migrate(oldDatabase, null);
        Path published = Files.copy(oldDatabase, target.resolve(DATABASE));

        JsonMapper json = JsonMapper.shared();
        CleanupFixture cleanup = new CleanupFixture(UUID.randomUUID(), old.toString(), fileKey(old), false,
            fileKey(target), fileKey(published));
        ObjectNode config = json.valueToTree(new PublishedFixture(port, target.toString(), cleanup));
        ObjectNode task = (ObjectNode)config.get("cleanup");
        task.put("mode", RelocationMode.MOVE.name());
        Files.setLastModifiedTime(oldDatabase, FileTime.fromMillis(1000));
        task.put("sourceDatabaseVersion", versionWithoutWal(oldDatabase));
        Files.writeString(home.resolve("config.json"), json.writeValueAsString(config));
        execute(oldDatabase, "INSERT INTO goal (id, name, created_at, updated_at) VALUES (11, '复制后更新', 1, 1)");

        try (Session restarted = start(home, port)) {
            JsonNode state = restarted.data(restarted.request(get(SPACE)));
            assertThat(restarted.status() + " " + workspaceListing(old)
                + "\n残留: " + state.path("residualPath").asString("无").replace(old.toString(), "<原目录>")
                + "\n旧库: " + query(oldDatabase, "SELECT name FROM goal WHERE id=11")).isEqualTo("""
                    200 UP [planloom.db]
                    残留: <原目录>
                    旧库: 复制后更新
                    """.strip());
        }
    }

    private static String versionWithoutWal(Path path) throws IOException {
        BasicFileAttributes attributes = Files.readAttributes(path, BasicFileAttributes.class);
        return attributes.fileKey() + "|" + attributes.creationTime() + "|" + attributes.lastModifiedTime()
            + "|" + attributes.size() + "\n";
    }

    private static String fileKey(Path path) throws IOException {
        return Files.readAttributes(path, BasicFileAttributes.class).fileKey().toString();
    }

    @Test
    void keepsNewSpaceAvailableAndReportsOldDirectoryWhenDeletionFails() throws Exception {
        Path home = home();
        Path old = root.toRealPath().resolve("delete-source");
        Path target = root.toRealPath().resolve("delete-destination");
        int port = config(home, old);
        try (Session running = start(home, port)) {
            running.schedule("NEW", target, true, old.toString());
        }
        Path protectedDirectory = Files.createDirectory(old.resolve("protected"));
        Path protectedFile = Files.writeString(protectedDirectory.resolve("keep.txt"), "保留");
        Files.setPosixFilePermissions(protectedDirectory, PosixFilePermissions.fromString("r-x------"));
        try (Session restarted = start(home, port)) {
            JsonNode state = restarted.data(restarted.request(get(SPACE)));
            assertThat(restarted.status() + " " + Path.of(state.path("residualPath").asString()).getFileName()
                + " " + Files.readString(protectedFile)).isEqualTo("200 UP delete-source 保留");
        } finally {
            Files.setPosixFilePermissions(protectedDirectory, PosixFilePermissions.fromString("rwx------"));
        }
    }

    private Path home() throws IOException {
        return Files.createTempDirectory(root.toRealPath(), "app");
    }

    private static int config(Path home, Path workspace) throws IOException {
        int port;
        try (ServerSocket socket = new ServerSocket(0, 1, InetAddress.getLoopbackAddress())) {
            port = socket.getLocalPort();
        }
        JsonMapper json = JsonMapper.shared();
        Files.writeString(home.resolve("config.json"),
            json.writeValueAsString(new ConfigFixture(port, workspace == null ? null : workspace.toString())));
        Files.writeString(home.resolve("test-clock.json"), """
            {"mode":"FIXED","instant":"2026-11-19T04:00:00Z"}
            """);
        return port;
    }

    private static Session start(Path home, int port) {
        ConfigurableApplicationContext context = new SpringApplicationBuilder(PlanloomApplication.class)
            .profiles("test").run("--PLANLOOM_HOME=" + home);
        MockMvc mvc = MockMvcBuilders.webAppContextSetup((WebApplicationContext)context)
            .addFilters(context.getBean("springSecurityFilterChain", Filter.class)).build();
        return new Session(context, mvc, context.getBean(JsonMapper.class), "127.0.0.1:" + port);
    }

    private static void migrate(Path database, String version) {
        FluentConfiguration config =
            Flyway.configure().dataSource(SqliteDataSources.writable(database)).locations(MIGRATIONS);
        if (version != null) {
            config.target(version);
        }
        config.load().migrate();
    }

    private static void insertExistingGoal(Path db) throws SQLException {
        execute(db, "INSERT INTO goal (id, name, created_at, updated_at) VALUES (11, '原有目标', 1, 1)");
    }

    private static void execute(Path db, String sql) throws SQLException {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + db);
            Statement statement = connection.createStatement()) {
            statement.executeUpdate(sql);
        }
    }

    private static String query(Path db, String sql) throws SQLException {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + db);
            Statement statement = connection.createStatement(); ResultSet row = statement.executeQuery(sql)) {
            return row.next() ? row.getString(1) : "";
        }
    }

    private static String migrationVersions(Path db) throws SQLException {
        return query(db, "SELECT group_concat(version) FROM flyway_schema_history");
    }

    private static String workspaceListing(Path workspace) throws IOException {
        try (Stream<Path> files = Files.list(workspace)) {
            return files.map(path -> path.getFileName().toString()).sorted().toList().toString();
        }
    }

    private static List<String> fieldNames(JsonNode node) {
        return node.propertyNames().stream().sorted().toList();
    }

    /**
     * 捕获真实业务路由经过安全过滤器后的 HTTP 响应。
     *
     * @author silas
     * @since 2026-11-21
     */
    private record Session(ConfigurableApplicationContext context, MockMvc mvc, JsonMapper json, String host)
        implements
            AutoCloseable {
        MvcResult request(MockHttpServletRequestBuilder request) throws Exception {
            return mvc.perform(request.servletPath(request.buildRequest(null).getRequestURI())
                .header("Host", host).header("Origin", "http://" + host)).andReturn();
        }

        MvcResult write(MockHttpServletRequestBuilder request, String body) throws Exception {
            Cookie csrf = request(get(HEALTH)).getResponse().getCookie("XSRF-TOKEN");
            if (csrf == null) {
                throw new IllegalStateException("健康检查没有发放 CSRF Cookie");
            }
            request.cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue());
            if (body != null) {
                request.contentType(MediaType.APPLICATION_JSON).content(body);
            }
            return request(request);
        }

        String schedule(String mode, Path target, boolean deleteOld, String confirmation) throws Exception {
            String body =
                json.writeValueAsString(new RelocationFixture(mode, target.toString(), deleteOld, confirmation));
            MvcResult result = write(post(RELOCATION), body);
            if (result.getResponse().getStatus() != HttpStatus.OK.value()) {
                return problem(result);
            }
            JsonNode pending = data(result).path("pendingRelocation");
            return "200 " + pending.path("mode").asString() + " "
                + Path.of(pending.path("directory").asString()).getFileName() + " "
                + pending.path("deleteOldDirectory").asBoolean();
        }

        JsonNode data(MvcResult result) throws IOException {
            return json.readTree(result.getResponse().getContentAsByteArray()).path("data");
        }

        List<String> goalNames() throws Exception {
            return data(request(get("/api/goals"))).get("items").valueStream()
                .map(row -> row.path("name").asString()).toList();
        }

        String status() throws Exception {
            MvcResult response = request(get(HEALTH));
            return response.getResponse().getStatus() + " " + data(response).path("status").asString();
        }

        String createAndReadTask(String name) throws Exception {
            ObjectNode input = json.createObjectNode().put("name", name);
            MvcResult created = write(post("/api/tasks/independent").header("Idempotency-Key", "restart-write"),
                json.writeValueAsString(input));
            String taskId = data(created).required("taskId").asString();
            JsonNode task = data(request(get("/api/tasks/" + taskId))).path("task");
            return created.getResponse().getStatus() + "/" + task.path("name").asString();
        }

        String problem(MvcResult response) throws IOException {
            return response.getResponse().getStatus() + " "
                + json.readTree(response.getResponse().getContentAsByteArray()).path("code").asString();
        }

        @Override
        public void close() {
            context.close();
        }
    }

    private record ConfigFixture(int port, String workspace) {
    }

    private record StagingFixture(String workspace, String workspaceKey, UUID id) {
    }

    private record PublishedFixture(int port, String workspace, CleanupFixture cleanup) {
    }

    private record CleanupFixture(UUID id, String directory, String key, boolean deleteOldDirectory,
        String targetKey, String targetDatabaseKey) {
    }

    private record RelocationFixture(String mode, String directory, boolean deleteOldDirectory, String confirmation) {
    }
}
