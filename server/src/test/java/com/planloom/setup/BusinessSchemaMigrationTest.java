package com.planloom.setup;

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
import org.sqlite.SQLiteConfig;
import org.sqlite.SQLiteDataSource;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BusinessSchemaMigrationTest {
    private static final String FIRST_DAY = "2026-11-20";
    private static final String SECOND_DAY = "2026-11-21";

    @Test
    void upgradesNonemptyV29AndPreservesBusinessFacts(@TempDir Path directory) throws SQLException {
        SQLiteDataSource source = sqlite(directory);
        Flyway.configure().dataSource(source).target("29").load().migrate();
        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            seedV29(sql);
        }

        Flyway flyway = Flyway.configure().dataSource(source).target("30").load();
        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(1);
        assertThat(flyway.migrate().migrationsExecuted).isZero();

        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            assertThat(values(sql, "PRAGMA foreign_keys")).containsExactly("1");
            assertThat(values(sql, "PRAGMA foreign_key_check")).isEmpty();
            assertThat(values(sql, "PRAGMA integrity_check")).containsExactly("ok");
            assertThat(values(sql, """
                SELECT count(*) FROM sqlite_schema WHERE type = 'table' AND name <> 'flyway_schema_history'
                """)).containsExactly("28");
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
            assertThat(values(sql, """
                SELECT task.id || ':' || phase.goal_id || ':' || phase.name
                FROM task JOIN phase ON phase.id = task.phase_id ORDER BY task.id
                """)).containsExactly("10:2:新阶段", "11:2:新阶段", "12:3:未分阶段");
            assertThat(values(sql, """
                SELECT phase.description || ':' || phase.expected_date FROM phase WHERE id = 102
                """)).containsExactly("里程碑：里程碑说明:2026-11-21");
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

            verifyConstraints(sql);
            verifyQueryPlans(sql);
        }
    }

    @Test
    void rollsBackV30WhenLegacyDataCannotMeetFinalConstraints(@TempDir Path directory) throws SQLException {
        SQLiteDataSource source = sqlite(directory);
        Flyway.configure().dataSource(source).target("29").load().migrate();
        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            seedV29(sql);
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
        SQLiteDataSource source = sqlite(directory);
        Flyway.configure().dataSource(source).target("30").load().migrate();
        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            assertThat(values(sql, "SELECT count(*) FROM task")).containsExactly("0");
            assertThat(values(sql, "SELECT count(*) FROM global_setting")).containsExactly("0");
            assertThat(values(sql, "PRAGMA foreign_key_check")).isEmpty();
        }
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

    private static SQLiteDataSource sqlite(Path directory) {
        SQLiteConfig config = new SQLiteConfig();
        config.enforceForeignKeys(true);
        config.setJournalMode(SQLiteConfig.JournalMode.WAL);
        SQLiteDataSource source = new SQLiteDataSource(config);
        source.setUrl("jdbc:sqlite:" + directory.resolve("migration.db"));
        return source;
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

    private static void seedV29(Statement sql) throws SQLException {
        for (String statement : """
            INSERT INTO operation_record (id, channel, operation_type, occurred_at) VALUES (1, 'WEB', 'FIXTURE', 1);
            INSERT INTO planning_space (id, setup_completed_at, created_at, updated_at) VALUES (1, 44, 1, 44);
            INSERT INTO schedule_setting (id, focus_minutes, rest_minutes, updated_at) VALUES (1, 45, 12, 2);
            INSERT INTO repetition_setting (id, interval_days_5, updated_at) VALUES (1, 32, 3);
            INSERT INTO day_boundary_setting (id, effective_from_date, boundary_time, zone_id, operation_id, created_at)
              VALUES (1, '2026-11-20', '00:00', 'UTC', 1, 1);
            INSERT INTO business_day (
              business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id, published_at
            ) VALUES
              ('2026-11-20', 100, 200, 'UTC', '00:00', 1, 110),
              ('2026-11-21', 200, 300, 'UTC', '00:00', 1, 215);
            INSERT INTO activity_tag (id, name, category, builtin_code, created_at, updated_at) VALUES
              (1, '工作', 'TASK', 'WORK', 1, 1), (2, '学习', 'TASK', 'STUDY', 1, 1),
              (3, '实践', 'TASK', 'PRACTICE', 1, 1), (4, '休息', 'LIFE', 'REST', 1, 1);
            INSERT INTO schedule_template_version (id, effective_at, saved_at, weekday_mask, operation_id)
              VALUES (1, 1, 1, 0, 1), (2, 2, 2, 1, 1);
            INSERT INTO schedule_template_slot (id, template_version_id, weekday, start_time, end_time, activity_tag_id)
              VALUES (1, 1, 0, '06:00', '07:00', 4), (2, 2, 0, '08:00', '09:00', 4),
              (3, 2, 1, '09:00', '10:00', 4);
            INSERT INTO schedule_exception (id, business_date, version, created_at, updated_at)
              VALUES (1, '2026-11-21', 1, 1, 2);
            INSERT INTO schedule_exception_revision (id, schedule_exception_id, exception_version, effective_at, deleted)
              VALUES (1, 1, 0, 1, 0), (2, 1, 1, 2, 0);
            INSERT INTO schedule_exception_slot (
              id, schedule_exception_id, exception_version, start_local, end_local, activity_tag_id
            ) VALUES
              (1, 1, 0, '2026-11-21T09:00', '2026-11-21T10:00', 4),
              (2, 1, 1, '2026-11-21T10:00', '2026-11-21T11:00', 4);
            INSERT INTO goal (id, name, deleted_at, created_at, updated_at) VALUES
              (1, '旧目标', NULL, 1, 1), (2, '新目标', NULL, 1, 1), (3, '仅有目标', NULL, 1, 1),
              (4, '已删除目标', 5, 1, 1);
            INSERT INTO phase (id, goal_id, name, created_at, updated_at) VALUES
              (1, 1, '旧阶段', 1, 1), (102, 2, '新阶段', 1, 1);
            INSERT INTO milestone (id, goal_id, phase_id, name, description, expected_date, created_at, updated_at)
              VALUES (1, 2, 102, '里程碑', '里程碑说明', '2026-11-21', 1, 1);
            INSERT INTO task (id, parent_id, name, activity_tag_id, deleted_at, created_at, updated_at) VALUES
              (10, NULL, '父任务', 1, NULL, 1, 1), (11, 10, '子任务', 1, NULL, 1, 1),
              (12, NULL, '仅有目标的任务', 2, NULL, 1, 1), (13, NULL, '已删除任务', 2, 5, 1, 1);
            INSERT INTO task_goal_link (id, task_id, goal_id, phase_id, milestone_id, created_at, updated_at) VALUES
              (1, 10, 1, 1, NULL, 1, 3), (2, 10, 2, NULL, 1, 2, 2), (3, 10, 3, NULL, NULL, 3, 3),
              (4, 12, 3, NULL, NULL, 1, 1);
            INSERT INTO task_note (task_id, kind, content, updated_at) VALUES (10, 'FACT', '任务备注', 1);
            INSERT INTO day_note (business_date, kind, content, updated_at)
              VALUES ('2026-11-20', 'EXPERIENCE', '复盘备注', 1);
            INSERT INTO day_plan (id, business_date, current_version_no, published_at, updated_at) VALUES
              (60, '2026-11-20', 2, 110, 120), (61, '2026-11-21', 1, 215, 215);
            INSERT INTO plan_version (id, day_plan_id, business_date, version_no, operation_id, created_at) VALUES
              (70, 60, '2026-11-20', 1, 1, 110), (71, 60, '2026-11-20', 2, 1, 120),
              (72, 61, '2026-11-21', 1, 1, 215);
            INSERT INTO plan_item (id, business_date, created_at) VALUES
              (20, '2026-11-20', 110), (21, '2026-11-20', 110);
            INSERT INTO review_sequence (
              id, task_id, status, base_business_date, learning_business_date, learning_content, interval_days,
              created_at, updated_at
            ) VALUES
              (30, 10, 'ENDED', '2026-11-20', NULL, NULL, '[1,3,7,14,30]', 1, 1),
              (31, 13, 'ACTIVE', NULL, '2026-11-21', '学习详情', '[1,3,7,14,30]', 1, 1);
            INSERT INTO plan_version_item (
              plan_version_id, plan_item_id, business_date, kind, task_id, review_sequence_id, review_round,
              activity_tag_id, start_at, end_at, life_title
            ) VALUES
              (70, 20, '2026-11-20', 'LIFE', NULL, NULL, NULL, 4, 110, 120, '旧计划移除'),
              (70, 21, '2026-11-20', 'REVIEW', 10, 30, 1, 1, 125, 145, NULL),
              (71, 21, '2026-11-20', 'REVIEW', 10, 30, 1, 1, 130, 150, NULL);
            INSERT INTO plan_item_execution (plan_item_id, status, estimated_progress, issue, note, created_at,
              updated_at) VALUES (21, 'COMPLETED', 100, '原因', '执行备注', 110, 150);
            INSERT INTO unplanned_activity (
              id, business_date, name, activity_tag_id, task_id, is_review, review_sequence_id, review_round,
              execution_result, created_at, updated_at
            ) VALUES (41, '2026-11-21', '计划外复习', 2, 13, 1, 31, 1, 'INCOMPLETE', 221, 230);
            INSERT INTO execution_segment (
              id, plan_item_id, unplanned_activity_id, business_date, started_at, ended_at, created_at, updated_at
            ) VALUES
              (50, 21, NULL, '2026-11-20', 130, 150, 130, 150),
              (51, 21, NULL, '2026-11-21', 210, 220, 210, 220),
              (52, NULL, 41, '2026-11-21', 221, 230, 221, 230);
            INSERT INTO execution_deadline_notice (carrier_key) VALUES ('plan-21'), ('schedule-41');
            INSERT INTO disposition (
              id, plan_item_id, unplanned_activity_id, business_date, kind, not_before_date, created_at, updated_at
            ) VALUES
              (1, 21, NULL, '2026-11-20', 'DEFER', '2026-11-21', 1, 1),
              (2, NULL, 41, '2026-11-21', 'PAUSE', NULL, 2, 2);
            INSERT INTO quick_feedback (id, plan_item_id, kind, reasonable_minutes, reconsider_date, created_at,
              updated_at) VALUES
              (1, 21, 'TIME_SHORT', NULL, NULL, 1, 1),
              (2, 21, 'TIME_LONG', 15, NULL, 2, 2),
              (3, 21, 'NOT_NOW', NULL, '2026-11-21', 3, 3);
            INSERT INTO review_pass (
              id, review_sequence_id, round_no, plan_item_id, unplanned_activity_id, completion_business_date,
              actual_completion_business_date, confirmed_at, revoked_at, operation_id, revoked_operation_id
            ) VALUES
              (90, 30, 1, 21, NULL, '2026-11-20', NULL, 150, NULL, 1, NULL),
              (91, 31, 1, NULL, 41, '2026-11-21', '2026-11-20', 230, NULL, 1, NULL),
              (92, 30, 2, 21, NULL, '2026-11-20', '2026-11-21', 230, 240, 1, 1);
            INSERT INTO item_collection (id, name, created_at) VALUES (80, '资料', 1);
            INSERT INTO collection_item (id, collection_id, title, created_at, updated_at)
              VALUES (81, 80, '条目', 1, 1);
            INSERT INTO task_item_collection (id, task_id, collection_id) VALUES (82, 13, 80);
            INSERT INTO item_processing_record (id, collection_id, item_id, task_id, task_name, business_date,
              result, recorded_at) VALUES (83, 80, 81, 13, '原始记录名', '2026-11-21', '处理结果', 225);
            INSERT INTO rule (id, body, created_at, updated_at) VALUES (1, '旧目标范围的规则', 1, 1);
            INSERT INTO rule_goal (rule_id, goal_id) VALUES (1, 4);
            """
            .split(";")) {
            if (!statement.isBlank()) {
                sql.executeUpdate(statement);
            }
        }
    }
}
