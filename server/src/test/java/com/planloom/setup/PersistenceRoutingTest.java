package com.planloom.setup;

import com.planloom.config.WorkspaceDataSource;
import com.planloom.config.SqliteDataSources;
import com.zaxxer.hikari.HikariDataSource;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.DataSourceUtils;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionException;
import org.springframework.transaction.support.TransactionTemplate;
import org.sqlite.SQLiteConnection;
import org.sqlite.SQLiteDataSource;
import static org.assertj.core.api.Assertions.assertThat;

/**
 * 以真实 SQLite 验证单连接事务、外部竞争及失败后恢复。
 *
 * @author silas
 * @since 2026-11-20
 */
@SpringBootTest
@ActiveProfiles("test")
class PersistenceRoutingTest {
    @TempDir
    static Path directory;
    @Autowired
    WorkspaceDataSource dataSource;
    @Autowired
    PlatformTransactionManager transactionManager;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry registry) throws IOException {
        Path home = Files.createDirectory(directory.resolve("isolated"));
        Files.writeString(home.resolve("config.json"), """
            {"port":18108}
            """);
        Files.writeString(home.resolve("test-clock.json"), """
            {"mode":"FIXED","instant":"2026-11-20T06:00:00Z"}
            """);
        registry.add("PLANLOOM_HOME", home::toString);
    }

    @Test
    void singleConnectionRecoversAfterExternalContentionAndConstraintFailure() throws Exception {
        Path workspace = directory.resolve("isolated/Planloom");
        LinkedHashMap<String, Object> observed = new LinkedHashMap<>();
        TransactionTemplate read = new TransactionTemplate(transactionManager);
        read.setReadOnly(true);
        TransactionTemplate write = new TransactionTemplate(transactionManager);

        observed.put("pool.max", dataSource.unwrap(HikariDataSource.class).getMaximumPoolSize());
        observed.put("read.foreign_keys", read.execute(status -> query("PRAGMA foreign_keys")));
        observed.put("read.query_only", read.execute(status -> query("PRAGMA query_only")));
        observed.put("write.foreign_keys", write.execute(status -> query("PRAGMA foreign_keys")));
        observed.put("write.wal", write.execute(status -> query(
            "SELECT COUNT(*) FROM pragma_journal_mode WHERE journal_mode = 'wal'")));
        observed.put("write.busy_timeout", write.execute(status -> query("PRAGMA busy_timeout")));

        SQLiteDataSource external = SqliteDataSources.writable(workspace.resolve("planloom.db"));
        try (Connection connection = external.getConnection(); Statement statement = connection.createStatement();
            ResultSet flag = statement.executeQuery("PRAGMA foreign_keys")) {
            observed.put("migration.foreign_keys", flag.next() ? flag.getInt(1) : -1);
        }
        SQLiteConnection physical =
            write.execute(status -> withConnection(connection -> connection.unwrap(SQLiteConnection.class)));
        observed.put("write.mode", physical.getConnectionConfig().getTransactionMode());
        observed.put("contention.sqlite_code", contendWithExternalWrite(write, external));
        observed.put("contention.focus_minutes",
            read.execute(status -> query("SELECT focus_minutes FROM schedule_setting WHERE id=1")));
        observed.put("recovery.same_connection", read
            .execute(status -> withConnection(connection -> connection.unwrap(SQLiteConnection.class) == physical)));
        observeConstraintRollback(read, write, observed);
        observed.put("recovery.write",
            write.execute(status -> update("UPDATE schedule_setting SET focus_minutes = 55 WHERE id=1")));
        observed.put("recovery.focus_minutes",
            read.execute(status -> query("SELECT focus_minutes FROM schedule_setting WHERE id=1")));
        String projection = observed.entrySet().stream().map(entry -> entry.getKey() + "=" + entry.getValue())
            .collect(java.util.stream.Collectors.joining("\n", "", "\n"));
        try (InputStream expected = new ClassPathResource("expect/persistence-routing.snap").getInputStream()) {
            assertThat(projection)
                .isEqualTo(new String(expected.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8));
        }
    }

    @Test
    void commitRejectionRollsBackTheWholeWriteAndKeepsConnectionUsable() {
        TransactionTemplate write = new TransactionTemplate(transactionManager);
        SQLiteConnection physical = write.execute(status -> withConnection(
            connection -> connection.unwrap(SQLiteConnection.class)));
        String failure = "成功";
        try {
            write.executeWithoutResult(status -> {
                // 将原本即时检查的外键缺失推迟到 COMMIT。
                update("PRAGMA defer_foreign_keys = ON");
                createTestTag(-21, "提交失败");
                update("""
                    INSERT INTO task_goal_link (task_id, goal_id, created_at, updated_at)
                    VALUES (-21, -21, 1, 1)
                    """);
            });
        } catch (TransactionException rejected) {
            failure = "COMMIT " + sqliteCode(rejected);
        }
        int tags = query("SELECT COUNT(*) FROM activity_tag WHERE id = -21");
        int links = query("SELECT COUNT(*) FROM task_goal_link WHERE task_id = -21");
        boolean reused = write.execute(status -> withConnection(
            connection -> connection.unwrap(SQLiteConnection.class) == physical));
        write.executeWithoutResult(status -> createTestTag(-21, "提交失败后写入"));
        assertThat("""
            结果: %s
            失败后标签/归属: %d/%d
            后续连接复用: %s
            合法写入后标签: %d
            """.formatted(failure, tags, links, reused, query("SELECT COUNT(*) FROM activity_tag WHERE id = -21")))
            .isEqualTo("""
                结果: COMMIT 19
                失败后标签/归属: 0/0
                后续连接复用: true
                合法写入后标签: 1
                """);
    }

    @Test
    void closedPhysicalConnectionDiscardsTheWholeWriteAndTheNextWriteSucceeds() {
        TransactionTemplate write = new TransactionTemplate(transactionManager);
        String failure = "成功";
        try {
            write.executeWithoutResult(status -> {
                createTestTag(-31, "连接故障前的第一笔");
                createTestTag(-32, "连接故障前的第二笔");
                withConnection(connection -> {
                    connection.unwrap(SQLiteConnection.class).close();
                    return null;
                });
            });
        } catch (TransactionException rejected) {
            failure = "COMMIT " + sqliteCode(rejected);
        }
        String recovery = "成功";
        try {
            write.executeWithoutResult(status -> createTestTag(-33, "故障后重新写入"));
        } catch (TransactionException | IllegalStateException rejected) {
            recovery = rejected.getClass().getSimpleName();
        }
        assertThat("""
            结果: %s
            下一笔写入: %s
            未提交的标签数: %d
            合法写入的标签数: %d
            """.formatted(failure, recovery, query("SELECT COUNT(*) FROM activity_tag WHERE id IN (-31, -32)"),
            query("SELECT COUNT(*) FROM activity_tag WHERE id = -33"))).isEqualTo("""
                结果: COMMIT 0
                下一笔写入: 成功
                未提交的标签数: 0
                合法写入的标签数: 1
                """);
    }

    private void createTestTag(int id, String name) {
        update("""
            INSERT INTO activity_tag (id, name, category, color_key, created_at, updated_at)
            VALUES (%d, '%s', 'TASK', 'study', 1, 1)
            """.formatted(id, name));
    }

    private int contendWithExternalWrite(TransactionTemplate write, SQLiteDataSource external) throws SQLException {
        try (Connection connection = external.getConnection(); Statement statement = connection.createStatement()) {
            connection.setAutoCommit(false);
            statement.executeUpdate("UPDATE schedule_setting SET focus_minutes = 53 WHERE id=1");
            try {
                write.executeWithoutResult(status -> {
                    query("SELECT focus_minutes FROM schedule_setting WHERE id=1");
                    update("UPDATE schedule_setting SET focus_minutes = 71 WHERE id=1");
                });
                return 0;
            } catch (IllegalStateException failure) {
                return sqliteCode(failure);
            } finally {
                connection.rollback();
            }
        }
    }

    private void observeConstraintRollback(
        TransactionTemplate read, TransactionTemplate write, Map<String, Object> observed) {
        try {
            write.execute(status -> {
                update("UPDATE schedule_setting SET focus_minutes = 72 WHERE id=1");
                update("""
                    INSERT INTO activity_tag (id,name,category,color_key,created_at,updated_at)
                    SELECT -1,name,category,'study',created_at,updated_at FROM activity_tag WHERE id =
                        (SELECT MIN(id) FROM activity_tag)
                    """);
                return null;
            });
            observed.put("constraint.sqlite_code", 0);
        } catch (IllegalStateException error) {
            observed.put("constraint.sqlite_code", sqliteCode(error));
        }
        observed.put("constraint.focus_minutes",
            read.execute(status -> query("SELECT focus_minutes FROM schedule_setting WHERE id=1")));
        observed.put("constraint.activity_tags", read.execute(status -> query("SELECT COUNT(*) FROM activity_tag")));
    }

    private int query(String sql) {
        return withConnection(connection -> {
            try (Statement statement = connection.createStatement(); ResultSet row = statement.executeQuery(sql)) {
                return row.next() ? row.getInt(1) : -1;
            }
        });
    }

    private int update(String sql) {
        return withConnection(connection -> {
            try (Statement statement = connection.createStatement()) {
                return statement.executeUpdate(sql);
            }
        });
    }

    private <T> T withConnection(SqlAction<T> action) {
        Connection connection = DataSourceUtils.getConnection(dataSource);
        try {
            return action.execute(connection);
        } catch (SQLException e) {
            throw new IllegalStateException(e);
        } finally {
            DataSourceUtils.releaseConnection(connection, dataSource);
        }
    }

    private static int sqliteCode(Throwable exception) {
        for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sqlite) {
                return sqlite.getErrorCode() & 0xff;
            }
        }
        return -1;
    }

    /**
     * 允许抛出 SQLException 的 JDBC 操作，用于在指定连接上制造或观测事务结果。
     *
     * @author silas
     * @since 2026-11-20
     */
    @FunctionalInterface
    private interface SqlAction<T> {
        /**
         * 在传入的连接上执行一次测试操作。
         *
         * @param connection 用于执行操作的 JDBC 连接
         * @return 操作结果
         * @throws SQLException JDBC 操作失败时
         */
        T execute(Connection connection) throws SQLException;
    }
}
