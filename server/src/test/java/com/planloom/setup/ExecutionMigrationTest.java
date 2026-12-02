package com.planloom.setup;

import com.planloom.config.SqliteDataSources;
import com.planloom.execution.mapper.ExecutionSegmentMapper;
import com.planloom.execution.model.entity.ExecutionSegment;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Savepoint;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactory;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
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
    /** 首个作息例外的夹具标识。 */
    private static final int FIRST_EXCEPTION = 1;
    /** 第二个作息例外的夹具标识。 */
    private static final int SECOND_EXCEPTION = 2;
    /** 两个例外共有的初始修订。 */
    private static final int INITIAL_REVISION = 0;
    /** 首个例外独有的修订。 */
    private static final int FIRST_EXCEPTION_REVISION = 1;
    /** 第二个例外独有的修订。 */
    private static final int SECOND_EXCEPTION_REVISION = 2;
    /** 两个例外均未拥有的修订。 */
    private static final int ABSENT_REVISION = 3;
    /** 时段夹具所在业务日的起点。 */
    private static final int DAY_START = 100;
    /** 时段夹具所在业务日的终点。 */
    private static final int DAY_END = 200;
    /** 已结束时段的起点。 */
    private static final int ENDED_START = 110;
    /** 已结束时段的终点。 */
    private static final int ENDED_END = 120;
    /** 运行中时段的起点。 */
    private static final int RUNNING_START = 155;
    /** 从最短时段、邻接、越过运行起点到跨业务日和仍在运行。 */
    private static final List<Integer> SEGMENT_LENGTHS = List.of(1, 2, ENDED_END - ENDED_START,
        RUNNING_START - ENDED_END, RUNNING_START - ENDED_END + 1, DAY_END - DAY_START, DAY_END, 0);
    /** 覆盖业务日边界及两个有效时段两侧的起点。 */
    private static final List<Integer> SEGMENT_STARTS = List.of(DAY_START, ENDED_START - 1, ENDED_START,
        (ENDED_START + ENDED_END) / 2, ENDED_END - 1, ENDED_END, RUNNING_START - 1, RUNNING_START, RUNNING_START + 1,
        DAY_END - 1);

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
    void bindsSlotsToTheOwningExceptionRevisionAcrossMigration(@TempDir Path temporary) throws SQLException {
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
                VALUES (1, '2026-11-28', 1, 1, 1), (2, '2026-11-29', 2, 1, 1)
                """);
            sql.executeUpdate("""
                INSERT INTO schedule_exception_revision (id, schedule_exception_id, exception_version, effective_at,
                    deleted) VALUES (1, 1, 0, 0, 0), (2, 1, 1, 1, 0), (3, 2, 0, 0, 0), (4, 2, 2, 2, 0)
                """);
            sql.executeUpdate("""
                INSERT INTO schedule_exception_slot
                    (id, schedule_exception_id, exception_version, start_local, end_local, activity_tag_id)
                VALUES (1, 1, 0, '2026-11-28T08:00', '2026-11-28T09:00', 1),
                    (2, 2, 2, '2026-11-29T08:00', '2026-11-29T09:00', 1)
                """);
        }

        String before = exceptionRevisionObservations(source);
        Flyway.configure().dataSource(source).load().migrate();
        String after = exceptionRevisionObservations(source);
        assertThat(before + "\n" + after).isEqualTo("""
            决策数: 32, 差异: [1/0 删除, 1/0 改号, 1/2 新增, 1/2 改归属, 1/3 新增, 1/3 改归属, \
            2/1 新增, 2/1 改归属, 2/2 删除, 2/2 改号, 2/3 新增, 2/3 改归属], 外键: []
            决策数: 32, 差异: [], 外键: []
            """.strip());
    }

    private static String exceptionRevisionObservations(SQLiteDataSource source) throws SQLException {
        Map<Integer, Set<Integer>> revisions =
            Map.of(FIRST_EXCEPTION, Set.of(INITIAL_REVISION, FIRST_EXCEPTION_REVISION),
                SECOND_EXCEPTION, Set.of(INITIAL_REVISION, SECOND_EXCEPTION_REVISION));
        Map<Integer, Integer> referenced =
            Map.of(FIRST_EXCEPTION, INITIAL_REVISION, SECOND_EXCEPTION, SECOND_EXCEPTION_REVISION);
        List<String> differences = new ArrayList<>();
        int decisions = 0;
        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            connection.setAutoCommit(false);
            for (int owner : List.of(FIRST_EXCEPTION, SECOND_EXCEPTION)) {
                for (int version : List.of(INITIAL_REVISION, FIRST_EXCEPTION_REVISION, SECOND_EXCEPTION_REVISION,
                    ABSENT_REVISION)) {
                    boolean exists = revisions.get(owner).contains(version);
                    boolean used = referenced.get(owner) == version;
                    List<String> labels = List.of("新增", "改归属", "删除", "改号");
                    List<String> changes = List.of(
                        """
                            INSERT INTO schedule_exception_slot (id, schedule_exception_id, exception_version,
                                start_local, end_local, activity_tag_id)
                            VALUES (3, %s, %s, '2026-11-30T08:00', '2026-11-30T09:00', 1)
                            """.formatted(owner, version),
                        """
                            UPDATE schedule_exception_slot SET schedule_exception_id = %s, exception_version = %s
                            WHERE id = 1
                            """.formatted(owner, version),
                        """
                            DELETE FROM schedule_exception_revision
                            WHERE schedule_exception_id = %s AND exception_version = %s
                            """.formatted(owner, version),
                        """
                            UPDATE schedule_exception_revision SET exception_version = exception_version + 10
                            WHERE schedule_exception_id = %s AND exception_version = %s
                            """.formatted(owner, version));
                    String parentWrites = exists ? "1" : "0";
                    String slotWrites = exists ? "1" : "SQLITE_CONSTRAINT_FOREIGNKEY";
                    List<String> expected = List.of(slotWrites, slotWrites,
                        used ? "FOREIGN KEY constraint failed" : parentWrites,
                        used ? "SQLITE_CONSTRAINT_FOREIGNKEY" : parentWrites);
                    for (int i = 0; i < changes.size(); i++) {
                        decisions++;
                        String actual = rolledBack(connection, sql, changes.get(i));
                        if (!expected.get(i).equals(actual)) {
                            differences.add(owner + "/" + version + " " + labels.get(i));
                        }
                    }
                }
            }
            return "决策数: " + decisions + ", 差异: " + differences + ", 外键: " + rows(sql, "PRAGMA foreign_key_check");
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

    @Test
    void preservesOverlapDecisionsAcrossExecutionIndexUpgrade(@TempDir Path temporary) throws SQLException {
        SQLiteDataSource source = SqliteDataSources.writable(temporary.resolve("workspace.db"),
            SQLiteConfig.TransactionMode.DEFERRED);
        Flyway.configure().dataSource(source).target("13").load().migrate();
        seed(source);
        List<String> before = overlapObservations(source);
        Flyway.configure().dataSource(source).load().migrate();
        List<String> after = overlapObservations(source);
        List<String> differences = new ArrayList<>();
        for (int i = 0; i < before.size(); i++) {
            if (!before.get(i).equals(after.get(i))) {
                differences.add(i + ": " + before.get(i) + " → " + after.get(i));
            }
        }
        int lastOverlapping = SEGMENT_STARTS.indexOf(ENDED_END - 1) * SEGMENT_LENGTHS.size();
        int firstTouching = SEGMENT_STARTS.indexOf(ENDED_END) * SEGMENT_LENGTHS.size();
        String boundaryCases = String.join("\n", after.getFirst(), after.get(lastOverlapping), after.get(firstTouching),
            after.getLast());
        assertThat("场景数: " + after.size() + "\n差异: " + differences + "\n典型边界:\n" + boundaryCases).isEqualTo("""
            场景数: 80
            差异: []
            典型边界:
            1/1/1
            SEGMENT_OVERLAP/1/SEGMENT_OVERLAP
            1/1/1
            SEGMENT_OVERLAP/SEGMENT_OVERLAP/SEGMENT_OVERLAP
            """.strip());
    }

    private static List<String> overlapObservations(SQLiteDataSource source) throws SQLException {
        List<String> outcomes = new ArrayList<>();
        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            connection.setAutoCommit(false);
            sql.executeUpdate("""
                INSERT INTO execution_segment (id, unplanned_activity_id, business_date, started_at, ended_at,
                    voided_at, void_source, created_at, updated_at)
                VALUES (9, 4, '2026-11-28', 100, 101, 1, 'SELF', 0, 0)
                """);
            for (int start : SEGMENT_STARTS) {
                for (int length : SEGMENT_LENGTHS) {
                    Integer end = length == 0 ? null : start + length;
                    String inserted = rolledBack(connection, sql, """
                        INSERT INTO execution_segment (id, unplanned_activity_id, business_date, started_at, ended_at,
                            created_at, updated_at) VALUES (10, 4, '2026-11-28', %s, %s, 0, 0)
                        """.formatted(start, end));
                    String edited = rolledBack(connection, sql, """
                        UPDATE execution_segment SET started_at = %s, ended_at = %s WHERE id = 6
                        """.formatted(start, end));
                    String restored = rolledBack(connection, sql, """
                        UPDATE execution_segment SET voided_at = NULL, void_source = NULL,
                            started_at = %s, ended_at = %s WHERE id = 9
                        """.formatted(start, end));
                    outcomes.add(String.join("/", inserted, edited, restored));
                }
            }
            connection.rollback();
        }
        return outcomes;
    }

    private static String rolledBack(Connection connection, Statement sql, String statement) throws SQLException {
        Savepoint checkpoint = connection.setSavepoint();
        try {
            return write(sql, statement);
        } finally {
            connection.rollback(checkpoint);
            connection.releaseSavepoint(checkpoint);
        }
    }

    @Test
    void backfillsRunningDeadlineAndIgnoresEditsToActualRange(@TempDir Path temporary) throws SQLException {
        SQLiteDataSource source = SqliteDataSources.writable(temporary.resolve("workspace.db"),
            SQLiteConfig.TransactionMode.DEFERRED);
        Flyway.configure().dataSource(source).target("18").load().migrate();
        seed(source);
        try (Connection connection = source.getConnection(); Statement sql = connection.createStatement()) {
            sql.executeUpdate(
                "UPDATE unplanned_activity SET schedule_start_at = 150, schedule_end_at = 180 WHERE id = 4");
            sql.executeUpdate("INSERT INTO execution_deadline_notice (carrier_key) VALUES ('schedule-4')");
        }
        Flyway.configure().dataSource(source).load().migrate();
        Configuration configuration =
            new Configuration(new Environment("deadline", new JdbcTransactionFactory(), source));
        configuration.setMapUnderscoreToCamelCase(true);
        configuration.addMapper(ExecutionSegmentMapper.class);
        SqlSessionFactory factory = new SqlSessionFactoryBuilder().build(configuration);
        try (SqlSession session = factory.openSession(true);
            Statement sql = session.getConnection().createStatement()) {
            ExecutionSegmentMapper mapper = session.getMapper(ExecutionSegmentMapper.class);
            long deadline = 180;
            List<String> observed = new ArrayList<>();
            observed.add("提前查询：" + deadlineIds(mapper, deadline - 2, deadline - 1));
            observed.add("升级时仍运行：" + deadlineIds(mapper, deadline - 1, deadline));
            observed.add("旧发送去重：" + mapper.claimDeadlineNotice("schedule-4"));
            sql.executeUpdate(
                """
                    UPDATE execution_segment SET ended_at = 170, timer_stopped_at = 181, voided_at = 182, void_source = 'SELF'
                    WHERE id = 7
                    """);
            session.clearCache();
            observed.add("到点后停止，实际时间回填并作废：" + deadlineIds(mapper, deadline - 1, deadline));
            sql.executeUpdate(
                """
                    UPDATE execution_segment SET ended_at = 185, timer_stopped_at = 179, voided_at = NULL, void_source = NULL
                    WHERE id = 7
                    """);
            session.clearCache();
            observed.add("到点前停止，实际时间补至截止之后：" + deadlineIds(mapper, deadline - 1, deadline));
            sql.executeUpdate("UPDATE execution_segment SET timer_stopped_at = 180 WHERE id = 7");
            session.clearCache();
            observed.add("到点时停止：" + deadlineIds(mapper, deadline - 1, deadline));
            assertThat(String.join("\n", observed)).isEqualTo("""
                提前查询：[]
                升级时仍运行：[7]
                旧发送去重：0
                到点后停止，实际时间回填并作废：[7]
                到点前停止，实际时间补至截止之后：[]
                到点时停止：[]""");
        }
    }

    private static List<Long> deadlineIds(ExecutionSegmentMapper mapper, long after, long now) {
        return mapper.dueTimerDeadlines(after, now).stream().map(ExecutionSegment::getId).toList();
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
                VALUES ('2026-11-27', 0, %s, 'UTC', '00:00', 1), ('2026-11-28', %s, %s, 'UTC', '00:00', 1)
                """.formatted(DAY_START, DAY_START, DAY_END));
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
                VALUES (6, 5, NULL, '2026-11-28', %s, %s, 3, %s, %s),
                    (7, NULL, 4, '2026-11-28', %s, NULL, 4, %s, %s)
                """.formatted(ENDED_START, ENDED_END, ENDED_START, ENDED_END + 1,
                RUNNING_START, RUNNING_START, RUNNING_START + 1));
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
