package com.planloom.setup;

import com.planloom.config.FileClockTestConfig;
import com.planloom.IsolatedWorkspace;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.context.annotation.Import;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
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
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Import(FileClockTestConfig.class)
@ActiveProfiles("test")
class PersistenceRoutingTest {
    @TempDir
    static Path directory;
    @Autowired
    DataSource dataSource;
    @Autowired
    PlatformTransactionManager transactionManager;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry registry) throws IOException {
        Path home = Files.createDirectory(directory.resolve("isolated"));
        Files.writeString(home.resolve("test-clock.json"), """
            {"mode":"FIXED","instant":"2026-11-20T06:00:00Z"}
            """);
        IsolatedWorkspace.configure(registry, home);
    }

    @Test
    void singleConnectionRecoversAfterExternalContentionAndConstraintFailure() throws Exception {
        Path workspace = directory.resolve("isolated/Planloom");
        TransactionTemplate write = new TransactionTemplate(transactionManager);
        SQLiteDataSource external = IsolatedWorkspace.sqlite(workspace.resolve("planloom.db"));
        int original = query("SELECT focus_minutes FROM global_setting WHERE id=1");

        assertThat(contendWithExternalWrite(write, external)).isEqualTo(5);
        assertThat(query("SELECT focus_minutes FROM global_setting WHERE id=1")).isEqualTo(original);

        assertThatThrownBy(() -> write.executeWithoutResult(status -> {
            update("UPDATE global_setting SET focus_minutes = 72 WHERE id=1");
            update("""
                INSERT INTO activity_tag (id,name,category,color_key,created_at,updated_at)
                SELECT -1,name,category,'study',created_at,updated_at
                FROM activity_tag WHERE builtin_code = 'STUDY'
                """);
        })).isInstanceOf(IllegalStateException.class).hasStackTraceContaining("SQLITE_CONSTRAINT_UNIQUE");
        assertThat(query("SELECT focus_minutes FROM global_setting WHERE id=1")).isEqualTo(original);
        assertThat(query("SELECT count(*) FROM activity_tag WHERE id=-1")).isZero();

        write.executeWithoutResult(status -> update("UPDATE global_setting SET focus_minutes = 55 WHERE id=1"));
        assertThat(query("SELECT focus_minutes FROM global_setting WHERE id=1")).isEqualTo(55);
    }

    @Test
    void commitRejectionRollsBackTheWholeWriteAndKeepsConnectionUsable() {
        TransactionTemplate write = new TransactionTemplate(transactionManager);
        SQLiteConnection physical = write.execute(status -> withConnection(
            connection -> connection.unwrap(SQLiteConnection.class)));
        String failure = "成功";
        try {
            write.executeWithoutResult(status -> {
                update("PRAGMA defer_foreign_keys = ON");
                createTestTag(-21, "提交失败");
                update("""
                    INSERT INTO task (id, name, status, phase_id, created_at, updated_at)
                    VALUES (-21, '缺少所属阶段', 'TODO', -21, 1, 1)
                    """);
            });
        } catch (TransactionException rejected) {
            failure = "COMMIT " + sqliteCode(rejected);
        }
        int tags = query("SELECT COUNT(*) FROM activity_tag WHERE id = -21");
        int links = query("SELECT COUNT(*) FROM task WHERE id = -21");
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
            statement.executeUpdate("UPDATE global_setting SET focus_minutes = 53 WHERE id=1");
            try {
                write.executeWithoutResult(status -> {
                    query("SELECT focus_minutes FROM global_setting WHERE id=1");
                    update("UPDATE global_setting SET focus_minutes = 71 WHERE id=1");
                });
                return 0;
            } catch (IllegalStateException failure) {
                return sqliteCode(failure);
            } finally {
                connection.rollback();
            }
        }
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

    @FunctionalInterface
    private interface SqlAction<T> {
        T execute(Connection connection) throws SQLException;
    }
}
