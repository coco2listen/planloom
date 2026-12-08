package com.planloom.setup;

import com.planloom.IsolatedWorkspace;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.EncodedResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.sqlite.SQLiteDataSource;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BusinessSchemaMigrationTest {
    private static final String FIRST_DAY = "2026-11-20";
    private static final String SECOND_DAY = "2026-11-21";

    @Test
    void upgradesNonemptyV29AndPreservesBusinessFacts(@TempDir Path directory) throws SQLException {
        SQLiteDataSource source = IsolatedWorkspace.sqlite(directory.resolve("migration.db"));
        Flyway.configure().dataSource(source).target("29").load().migrate();
        try (Connection connection = source.getConnection()) {
            seedV29(connection);
        }

        Flyway flyway = Flyway.configure().dataSource(source).target("30").load();
        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(1);
        assertThat(flyway.migrate().migrationsExecuted).isZero();

        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            verifyPlanAndExecution(sql);
            verifyAttributionAndReview(sql);
            verifyConstraints(sql);
            verifyQueryPlans(sql);
        }
    }

    @Test
    void upgradesNonemptyV30WithGoalPrecedenceConstraintsAndCascade(@TempDir Path directory) throws SQLException {
        SQLiteDataSource source = IsolatedWorkspace.sqlite(directory.resolve("migration.db"));
        Flyway.configure().dataSource(source).target("30").load().migrate();
        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            sql.executeUpdate("""
                INSERT INTO goal(id, name, priority, status, created_at, updated_at) VALUES
                  (1, '前置', 'MEDIUM', 'ACTIVE', 0, 0),
                  (2, '中间', 'MEDIUM', 'ACTIVE', 0, 0),
                  (3, '下游', 'MEDIUM', 'ACTIVE', 0, 0)
                """);
        }
        Flyway flyway = Flyway.configure().dataSource(source).load();
        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(1);
        assertThat(flyway.migrate().migrationsExecuted).isZero();
        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            assertThat(values(sql, "SELECT name FROM goal ORDER BY id")).containsExactly("前置", "中间", "下游");
            assertThat(values(sql, "SELECT count(*) FROM goal_precedence")).containsExactly("0");
            sql.executeUpdate("INSERT INTO goal_precedence VALUES (1, 2), (2, 3), (1, 3)");
            assertThatThrownBy(() -> sql.executeUpdate("INSERT INTO goal_precedence VALUES (2, 2)"))
                .isInstanceOf(SQLException.class).hasMessageContaining("CHECK");
            assertThatThrownBy(() -> sql.executeUpdate("INSERT INTO goal_precedence VALUES (1, 2)"))
                .isInstanceOf(SQLException.class).hasMessageContaining("UNIQUE");
            assertThatThrownBy(() -> sql.executeUpdate("INSERT INTO goal_precedence VALUES (3, 9)"))
                .isInstanceOf(SQLException.class).hasMessageContaining("FOREIGN KEY");
            sql.executeUpdate("DELETE FROM goal WHERE id = 2");
            assertThat(values(sql, "SELECT predecessor_goal_id || ':' || successor_goal_id FROM goal_precedence"))
                .containsExactly("1:3");
            assertThat(values(sql, "PRAGMA foreign_key_check")).isEmpty();
        }
    }

    @Test
    void rollsBackV30WhenLegacyDataCannotMeetFinalConstraints(@TempDir Path directory) throws SQLException {
        SQLiteDataSource source = IsolatedWorkspace.sqlite(directory.resolve("migration.db"));
        Flyway.configure().dataSource(source).target("29").load().migrate();
        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            seedV29(connection);
            sql.executeUpdate("UPDATE review_sequence SET learning_business_date = 'invalid' WHERE id = 31");
        }

        Flyway flyway = Flyway.configure().dataSource(source).target("30").load();
        assertThatThrownBy(flyway::migrate).isInstanceOf(FlywayException.class).hasMessageContaining("CHECK");

        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            assertThat(values(sql, "SELECT version FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 1"))
                .containsExactly("29");
            assertThat(values(sql, "SELECT count(*) FROM day_plan")).containsExactly("2");
            assertThat(values(sql, "SELECT count(*) FROM execution_segment")).containsExactly("3");
            assertThat(values(sql, "SELECT name FROM sqlite_schema WHERE name = 'global_setting'")).isEmpty();
            assertThat(values(sql, "PRAGMA foreign_key_check")).isEmpty();
        }
    }

    @Test
    void initializesEmptyDatabaseThroughAllMigrations(@TempDir Path directory) throws SQLException {
        SQLiteDataSource source = IsolatedWorkspace.sqlite(directory.resolve("migration.db"));
        Flyway.configure().dataSource(source).load().migrate();
        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            assertThat(values(sql, "SELECT count(*) FROM task")).containsExactly("0");
            assertThat(values(sql, "SELECT count(*) FROM global_setting")).containsExactly("0");
            assertThat(values(sql, "PRAGMA foreign_key_check")).isEmpty();
        }
    }

    private static void verifyPlanAndExecution(Statement sql) throws SQLException {
        assertThat(values(sql, "PRAGMA foreign_keys")).containsExactly("1");
        assertThat(values(sql, "PRAGMA foreign_key_check")).isEmpty();
        assertThat(values(sql, "PRAGMA integrity_check")).containsExactly("ok");
        assertThat(values(sql, """
            SELECT name FROM sqlite_schema
            WHERE type = 'table' AND name IN ('day_plan', 'plan_version_item', 'task_goal_link', 'operation_record')
              OR type = 'trigger' AND name LIKE '%overlap%'
            """)).isEmpty();
        assertThat(values(sql, """
            SELECT column.name FROM sqlite_schema table_schema, pragma_table_info(table_schema.name) column
            WHERE table_schema.type = 'table' AND table_schema.name <> 'flyway_schema_history'
              AND column.name IN ('version', 'deleted_at')
            """)).isEmpty();
        assertThat(values(sql, """
            SELECT setup_completed_at || ':' || focus_minutes || ':' || rest_minutes || ':' || interval_days_5
            FROM global_setting
            """)).containsExactly("44:45:12:32");
        assertThat(values(sql, """
            SELECT business_date || ':' || start_at || ':' || end_at || ':' || published_at
            FROM business_day WHERE published_at IS NOT NULL ORDER BY business_date
            """)).containsExactly(FIRST_DAY + ":100:200:110", SECOND_DAY + ":200:300:215");
        assertThat(values(sql, """
            SELECT id || ':' || start_at || ':' || end_at || ':' || status || ':' || issue || ':' || note
              || ':' || time_range_locked || ':' || notice_used || ':' || time_long || ':' || reasonable_minutes
              || ':' || not_now || ':' || reconsider_date || ':' || disposition_kind || ':' || not_before_date
            FROM plan_item ORDER BY id
            """)).containsExactly("21:130:150:COMPLETED:原因:执行备注:1:1:1:15:1:2026-11-21:DEFER:2026-11-21");
        assertThat(values(sql, """
            SELECT id || ':' || task_name || ':' || execution_result || ':' || disposition_kind
              || ':' || notice_used FROM unplanned_activity
            """)).containsExactly("41:已删除任务:INCOMPLETE:PAUSE:1");
        assertThat(values(sql, """
            SELECT id || ':' || business_date || ':' || started_at || ':' || ended_at
            FROM execution_segment WHERE voided_at IS NULL ORDER BY id
            """)).containsExactly("50:2026-11-20:130:150", "51:2026-11-21:210:220", "52:2026-11-21:221:230");
    }

    private static void verifyAttributionAndReview(Statement sql) throws SQLException {
        assertThat(values(sql, """
            SELECT task.id || ':' || phase.goal_id || ':' || phase.name
            FROM task JOIN phase ON phase.id = task.phase_id ORDER BY task.id
            """)).containsExactly("10:2:新阶段", "11:2:新阶段", "12:3:未分阶段");
        assertThat(values(sql, """
            SELECT phase.description || ':' || phase.expected_date FROM phase WHERE id = 102
            """)).containsExactly("里程碑：里程碑说明:2026-11-21");
        assertThat(values(sql, """
            SELECT goal_id || ':' || description || ':' || expected_date
            FROM phase WHERE name = '未分阶段' ORDER BY goal_id
            """)).containsExactly("3:目标里程碑：与任务共用阶段\n第二个目标里程碑:2026-11-23",
            "5:无任务里程碑：单独生成阶段:2026-11-24");
        assertThat(values(sql, "SELECT content FROM day_note")).containsExactly("复盘备注");
        assertThat(values(sql, """
            SELECT interval_days || ':' || base_business_date || ':' || task_name || ':' || learning_content
            FROM review_sequence WHERE id = 31
            """)).containsExactly("[1,3,7,14,30]:2026-11-21:已删除任务:学习详情");
        assertThat(values(sql, """
            SELECT sequence_id || ':' || round_no || ':' || actual_completion_business_date || ':' || batch_id
            FROM review_pass ORDER BY sequence_id
            """)).containsExactly("30:1:2026-11-20:1", "31:1:2026-11-20:1");
        assertThat(values(sql, """
            SELECT item_id || ':' || task_name || ':' || result FROM item_processing_record WHERE task_id IS NULL
            """)).containsExactly("81:原始记录名:处理结果");
        assertThat(values(sql, "SELECT status || ':' || disabled_reason FROM rule"))
            .containsExactly("DISABLED:GOAL_SCOPE_EMPTIED");
        assertThat(values(sql, """
            SELECT CAST(sum(ended_at - started_at) AS TEXT)
            FROM execution_segment segment
            JOIN plan_item item ON item.id = segment.plan_item_id
            JOIN task ON task.id = item.task_id
            JOIN phase ON phase.id = task.phase_id
            WHERE segment.voided_at IS NULL AND phase.goal_id = 2
            """)).containsExactly("30");
        assertThat(values(sql, "SELECT name || ':' || color_key FROM activity_tag WHERE builtin_code IS NULL"))
            .containsExactly("工作:work");

        assertThat(values(sql, "SELECT start_time FROM schedule_template_slot")).containsExactly("08:00");
        assertThat(values(sql, "SELECT start_local FROM schedule_exception_slot"))
            .containsExactly("2026-11-21T10:00");
    }

    private static void verifyConstraints(Statement sql) throws SQLException {
        assertThatThrownBy(() -> sql.executeUpdate("DELETE FROM phase WHERE id = 102"))
            .isInstanceOf(SQLException.class).hasMessageContaining("FOREIGN KEY constraint failed");
        assertThatThrownBy(() -> sql.executeUpdate("UPDATE plan_item SET time_short = 1 WHERE id = 21"))
            .isInstanceOf(SQLException.class).hasMessageContaining("CHECK");
        assertThatThrownBy(() -> sql.executeUpdate("""
            INSERT INTO review_pass (
              id, sequence_id, round_no, plan_item_id, actual_completion_business_date, batch_id, confirmed_at
            ) VALUES (999, 30, 1, 21, '2026-11-20', 1, 150)
            """)).isInstanceOf(SQLException.class).hasMessageContaining("UNIQUE");
        sql.executeUpdate("""
            INSERT INTO execution_segment (id, plan_item_id, business_date, started_at, created_at, updated_at)
            VALUES (98, 21, '2026-11-20', 151, 151, 151)
            """);
        assertThatThrownBy(() -> sql.executeUpdate("""
            INSERT INTO execution_segment (id, plan_item_id, business_date, started_at, created_at, updated_at)
            VALUES (99, 21, '2026-11-20', 152, 152, 152)
            """)).isInstanceOf(SQLException.class).hasMessageContaining("uq_execution_segment_running");
        sql.executeUpdate("DELETE FROM schedule_exception WHERE id = 1");
        assertThat(values(sql, "SELECT count(*) FROM schedule_exception_slot")).containsExactly("0");
        sql.executeUpdate("UPDATE plan_item SET task_name = '保底任务名' WHERE task_id = 10");
        sql.executeUpdate("UPDATE review_sequence SET task_name = '保底任务名' WHERE task_id = 10");
        sql.executeUpdate("DELETE FROM task WHERE id = 11");
        sql.executeUpdate("DELETE FROM task WHERE id = 10");
        assertThat(values(sql, "SELECT task_name FROM plan_item WHERE task_id IS NULL"))
            .containsExactly("保底任务名");
        assertThat(values(sql, "SELECT task_name FROM review_sequence WHERE id = 30 AND task_id IS NULL"))
            .containsExactly("保底任务名");
        assertThat(values(sql, "SELECT count(*) FROM review_pass")).containsExactly("2");
        assertThat(values(sql, "SELECT count(*) FROM task_note")).containsExactly("0");
    }

    private static void verifyQueryPlans(Statement sql) throws SQLException {
        assertThat(queryPlan(sql, """
            SELECT id, start_at FROM plan_item WHERE business_date = '2026-11-20' ORDER BY start_at
            """)).anyMatch(detail -> detail.contains("ix_plan_item_date_start"));
        assertThat(queryPlan(sql, """
            SELECT started_at, ended_at FROM execution_segment
            WHERE voided_at IS NULL AND started_at >= 100 AND started_at < 300
            """)).anyMatch(detail -> detail.contains("ix_execution_segment_active_start"));
        assertThat(queryPlan(sql, """
            SELECT count(*) FROM task JOIN phase ON phase.id = task.phase_id WHERE phase.goal_id = 2
            """)).anyMatch(detail -> detail.contains("ix_phase_goal"))
            .anyMatch(detail -> detail.contains("ix_task_phase"));
        assertThat(queryPlan(sql, """
            SELECT id FROM review_pass WHERE batch_id = 1
            """)).anyMatch(detail -> detail.contains("ix_review_pass_batch"));
    }

    private static List<String> values(Statement sql, String query) throws SQLException {
        return queryColumn(sql, query, 1);
    }

    private static List<String> queryPlan(Statement sql, String query) throws SQLException {
        return queryColumn(sql, "EXPLAIN QUERY PLAN " + query, 4);
    }

    private static List<String> queryColumn(Statement sql, String query, int column) throws SQLException {
        List<String> values = new ArrayList<>();
        try (ResultSet result = sql.executeQuery(query)) {
            while (result.next()) {
                values.add(result.getString(column));
            }
        }
        return values;
    }

    private static void seedV29(Connection connection) {
        ScriptUtils.executeSqlScript(connection,
            new EncodedResource(new ClassPathResource("legacy-business-v29.sql"), StandardCharsets.UTF_8));
    }
}
