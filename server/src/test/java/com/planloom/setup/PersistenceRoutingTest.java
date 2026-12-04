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
