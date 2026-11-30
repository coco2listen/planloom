package com.planloom.setup;

import com.planloom.config.SqliteDataSources;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.sqlite.SQLiteConfig;
import org.sqlite.SQLiteDataSource;
import org.sqlite.SQLiteErrorCode;
import org.sqlite.SQLiteException;
import static org.assertj.core.api.Assertions.assertThat;

/**
 * 验证含执行记录的规划空间升级后仍保留计时约束与物化归属。
 *
 * @author silas
 * @since 2026-11-27
 */
class ExecutionMigrationTest {
    @Test
    void preservesExistingExceptionSlotsAndEnforcesTheirRevision(@TempDir Path temporary) throws SQLException {
        SQLiteDataSource source = SqliteDataSources.writable(temporary.resolve("workspace.db"),
            SQLiteConfig.TransactionMode.DEFERRED);
        Flyway.configure().dataSource(source).target("11").load().migrate();
        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            sql.executeUpdate("""
                INSERT INTO activity_tag (id, name, category, color_key, created_at, updated_at)
                VALUES (1, '学习', 'TASK', 'study', 1, 1)
                """);
            sql.executeUpdate("""
                INSERT INTO schedule_exception (id, business_date, version, created_at, updated_at)
                VALUES (1, '2026-11-28', 0, 1, 1)
                """);
            sql.executeUpdate("""
                INSERT INTO schedule_exception_revision (id, schedule_exception_id, exception_version, effective_at,
                    deleted) VALUES (1, 1, 0, 0, 0), (2, 1, 1, 1, 0)
                """);
            sql.executeUpdate("""
                INSERT INTO schedule_exception_slot (id, schedule_exception_id, exception_version, activity_tag_id)
                VALUES (1, 1, 0, 1)
                """);
        }
        Flyway.configure().dataSource(source).load().migrate();
        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            List<String> observed = new ArrayList<>();
            observed.add("已有时段: " + rows(sql, """
                SELECT id || ':' || schedule_exception_id || ':' || exception_version || ':' || activity_tag_id
                FROM schedule_exception_slot
                """));
            observed.add("存在的修订: " + write(sql, """
                INSERT INTO schedule_exception_slot (id, schedule_exception_id, exception_version, activity_tag_id)
                VALUES (2, 1, 1, 1)
                """));
            observed.add("缺失的修订: " + write(sql, """
                INSERT INTO schedule_exception_slot (id, schedule_exception_id, exception_version, activity_tag_id)
                VALUES (3, 1, 99, 1)
                """));
            observed.add("删除已引用的修订: "
                + write(sql, "DELETE FROM schedule_exception_revision WHERE id = 2"));
            observed.add("外键: " + rows(sql, "PRAGMA foreign_key_check"));

            assertThat(String.join("\n", observed)).isEqualTo("""
                已有时段: [1:1:0:1]
                存在的修订: 1
                缺失的修订: SQLITE_CONSTRAINT_FOREIGNKEY
                删除已引用的修订: FOREIGN KEY constraint failed
                外键: []
                """.strip());
        }
    }

    @Test
    void preservesExecutionAndAllowsActualDateToDifferFromPlanDate(@TempDir Path temporary) throws SQLException {
        SQLiteDataSource source = SqliteDataSources.writable(temporary.resolve("workspace.db"),
            SQLiteConfig.TransactionMode.DEFERRED);
        Flyway.configure().dataSource(source).target("10").load().migrate();
        seed(source);
        Flyway.configure().dataSource(source).target("11").load().migrate();

        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            List<String> observed = new ArrayList<>();
            observed.add("升级: "
                + rows(sql, "SELECT version FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 1"));
            observed.add("原时段: " + rows(sql, """
                SELECT id || ':' || coalesce(plan_item_id, unplanned_activity_id) || ':' || business_date || ':'
                  || started_at || ':' || coalesce(ended_at, 'RUNNING') || ':' || version || ':' || updated_at
                FROM execution_segment ORDER BY id
                """));
            observed.add("原归属: "
                + rows(sql, "SELECT execution_segment_id || ':' || goal_id FROM execution_segment_goal"));
            observed.add("原活动: " + rows(sql, """
                SELECT note || ':' || (schedule_start_at IS NULL) || ':' || (schedule_end_at IS NULL)
                FROM unplanned_activity WHERE id = 4
                """));
            sql.executeUpdate("""
                INSERT INTO unplanned_activity (id, business_date, name, activity_tag_id, created_at, updated_at,
                    schedule_start_at, schedule_end_at) VALUES (11, '2026-11-28', '用餐', 2, 1, 1, 125, 150)
                """);
            observed.add("跨日期计划项: " + write(sql, segment(9, 5, null, "2026-11-27", 40, 50)));
            observed.add("跨日期作息记录: " + write(sql, segment(10, null, 11, "2026-11-27", 50, 60)));
            observed.add("跨日期普通活动: " + write(sql, segment(12, null, 4, "2026-11-27", 60, 70)));
            observed.add("错填实际日期: " + write(sql, segment(12, 5, null, "2026-11-28", 60, 70)));
            observed.add("修改已有时段归属: "
                + write(sql, "UPDATE execution_segment SET unplanned_activity_id = 4 WHERE id = 10"));
            observed.add("移除已有记录的作息槽位: " + write(sql, """
                UPDATE unplanned_activity SET schedule_start_at = NULL, schedule_end_at = NULL WHERE id = 11
                """));
            observed.add("重复作息槽位: " + write(sql, """
                INSERT INTO unplanned_activity (id, business_date, name, activity_tag_id, created_at, updated_at,
                    schedule_start_at, schedule_end_at) VALUES (12, '2026-11-28', '用餐', 2, 1, 1, 125, 150)
                """));
            observed.add("作息槽位端点不全: "
                + write(sql, "UPDATE unplanned_activity SET schedule_end_at = NULL WHERE id = 11"));
            observed.add("作息槽位结束过早: "
                + write(sql, "UPDATE unplanned_activity SET schedule_end_at = 115 WHERE id = 11"));
            observed.add("作息记录关联任务: " + write(sql, "UPDATE unplanned_activity SET task_id = 8 WHERE id = 11"));
            observed.add("重叠计时: " + write(sql, segment(12, null, 11, "2026-11-28", 160, 170)));
            observed.add("外键: " + rows(sql, "PRAGMA foreign_key_check"));

            assertThat(String.join("\n", observed)).isEqualTo("""
                升级: [11]
                原时段: [6:5:2026-11-28:110:120:3:121, 7:4:2026-11-28:155:RUNNING:4:156]
                原归属: [6:3]
                原活动: [原备注:1:1]
                跨日期计划项: 1
                跨日期作息记录: 1
                跨日期普通活动: SEGMENT_OUTSIDE_ACTIVITY_DAY
                错填实际日期: SEGMENT_OUTSIDE_BUSINESS_DAY
                修改已有时段归属: SEGMENT_OUTSIDE_ACTIVITY_DAY
                移除已有记录的作息槽位: SEGMENT_OUTSIDE_ACTIVITY_DAY
                重复作息槽位: SQLITE_CONSTRAINT_UNIQUE
                作息槽位端点不全: SQLITE_CONSTRAINT_CHECK
                作息槽位结束过早: SQLITE_CONSTRAINT_CHECK
                作息记录关联任务: SQLITE_CONSTRAINT_CHECK
                重叠计时: SEGMENT_OVERLAP
                外键: []
                """.strip());
        }
    }

    private static void seed(SQLiteDataSource source) throws SQLException {
        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            sql.executeUpdate("INSERT INTO operation_record (id, channel, operation_type, occurred_at)"
                + " VALUES (1, 'SYSTEM', 'PROVISION_PLANNING_SPACE', 1)");
            sql.executeUpdate("""
                INSERT INTO day_boundary_setting
                    (id, effective_from_date, boundary_time, zone_id, operation_id, created_at)
                VALUES (1, '2026-11-27', '00:00', 'UTC', 1, 1)
                """);
            sql.executeUpdate("""
                INSERT INTO business_day
                    (business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id)
                VALUES ('2026-11-27', 0, 100, 'UTC', '00:00', 1), ('2026-11-28', 100, 200, 'UTC', '00:00', 1)
                """);
            sql.executeUpdate("""
                INSERT INTO activity_tag (id, name, category, color_key, created_at, updated_at)
                VALUES (2, '用餐', 'LIFE', 'meal', 1, 1)
                """);
            sql.executeUpdate("INSERT INTO goal (id, name, created_at, updated_at) VALUES (3, '旧目标', 1, 1)");
            sql.executeUpdate("""
                INSERT INTO unplanned_activity (id, business_date, name, activity_tag_id, note, created_at, updated_at)
                VALUES (4, '2026-11-28', '旧活动', 2, '原备注', 1, 1)
                """);
            sql.executeUpdate("INSERT INTO plan_item (id, business_date, created_at) VALUES (5, '2026-11-28', 1)");
            sql.executeUpdate("""
                INSERT INTO execution_segment (id, plan_item_id, unplanned_activity_id, business_date,
                    started_at, ended_at, version, created_at, updated_at)
                VALUES (6, 5, NULL, '2026-11-28', 110, 120, 3, 110, 121),
                    (7, NULL, 4, '2026-11-28', 155, NULL, 4, 155, 156)
                """);
            sql.executeUpdate("INSERT INTO execution_segment_goal (execution_segment_id, goal_id) VALUES (6, 3)");
            sql.executeUpdate("INSERT INTO task (id, name, created_at, updated_at) VALUES (8, '旧任务', 1, 1)");
        }
    }

    private static String segment(int id, Integer planItem, Integer activity, String date, int start, int end) {
        return """
            INSERT INTO execution_segment (id, plan_item_id, unplanned_activity_id, business_date, started_at, ended_at,
                created_at, updated_at) VALUES (%s, %s, %s, '%s', %s, %s, %s, %s)
            """.formatted(id, planItem, activity, date, start, end, start, end);
    }

    private static List<String> rows(Statement sql, String query) throws SQLException {
        List<String> values = new ArrayList<>();
        try (ResultSet rows = sql.executeQuery(query)) {
            while (rows.next()) {
                values.add(rows.getString(1));
            }
        }
        return values;
    }

    private static String write(Statement sql, String change) throws SQLException {
        try {
            return Integer.toString(sql.executeUpdate(change));
        } catch (SQLiteException failure) {
            if (failure.getResultCode() != SQLiteErrorCode.SQLITE_CONSTRAINT_TRIGGER) {
                return failure.getResultCode().name();
            }
            String message = failure.getMessage();
            return message.substring(message.lastIndexOf('(') + 1, message.lastIndexOf(')'));
        }
    }
}
