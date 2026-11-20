package com.planloom.setup;

import com.planloom.config.RoutingDataSource;
import com.planloom.config.SqliteDataSources;
import com.planloom.setup.model.dto.StartSetupDTO;
import com.planloom.setup.model.enums.SetupStatus;
import com.planloom.setup.service.SetupService;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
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
import org.sqlite.SQLiteConfig;
import org.sqlite.SQLiteDataSource;
import static org.assertj.core.api.Assertions.assertThat;

/**
 * 以真实 SQLite 验证读写事务路由、写锁竞争和连接池恢复。
 *
 * @author silas
 * @since 2026-11-20
 */
@SpringBootTest
@ActiveProfiles("test")
class PersistenceRoutingTest {
    /**
     * 写锁测试中同时运行持锁事务和竞争事务的工作线程数。
     */
    private static final int WRITE_TEST_WORKERS = 4;
    /**
     * 持锁期间尝试执行的竞争写事务数。
     */
    private static final int CONTENDING_WRITES = 6;
    /**
     * 并发测试等待写锁协作信号的最长秒数。
     */
    private static final int WRITE_LOCK_TIMEOUT_SECONDS = 20;

    @TempDir
    static Path directory;
    @Autowired
    SetupService setup;
    @Autowired
    RoutingDataSource dataSource;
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
    void readTransactionsStayReadOnlyAndWriteConnectionsRecoverAfterBusy() throws Exception {
        Path workspace = directory.resolve("workspace");
        setup.start(new StartSetupDTO("04:00", workspace.toString(), "持久化联验", "UTC"));
        long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (setup.state().status() == SetupStatus.IN_PROGRESS && System.nanoTime() < deadline) {
            Thread.sleep(Duration.ofMillis(25));
        }
        LinkedHashMap<String, Object> observed = new LinkedHashMap<>();
        observed.put("setup", setup.state().status());
        TransactionTemplate read = new TransactionTemplate(transactionManager);
        read.setReadOnly(true);
        TransactionTemplate write = new TransactionTemplate(transactionManager);

        observed.put("read.query_only", read.execute(status -> query("PRAGMA query_only")));
        observed.put("read.foreign_keys", read.execute(status -> query("PRAGMA foreign_keys")));
        observed.put("write.query_only", write.execute(status -> query("PRAGMA query_only")));
        observed.put("write.foreign_keys", write.execute(status -> query("PRAGMA foreign_keys")));

        SQLiteDataSource migration =
            SqliteDataSources.writable(workspace.resolve("planloom.db"), SQLiteConfig.TransactionMode.DEFERRED);
        try (Connection connection = migration.getConnection();
            Statement statement = connection.createStatement();
            ResultSet flag = statement.executeQuery("PRAGMA foreign_keys")) {
            observed.put("migration.foreign_keys", flag.next() ? flag.getInt(1) : -1);
        }

        observeBlockedWrites(read, write, observed);
        observed.put("long_transaction.focus_minutes",
            read.execute(status -> query("SELECT focus_minutes FROM schedule_setting WHERE id=1")));
        observed.put("recovery.write",
            write.execute(status -> update("UPDATE schedule_setting SET focus_minutes = 55 WHERE id = 1")));
        observed.put("recovery.focus_minutes",
            read.execute(status -> query("SELECT focus_minutes FROM schedule_setting WHERE id=1")));
        observeConstraintRollback(read, write, observed);
        String projection = observed.entrySet().stream().map(entry -> entry.getKey() + "=" + entry.getValue())
            .collect(java.util.stream.Collectors.joining("\n", "", "\n"));
        try (InputStream expected = new ClassPathResource("expect/persistence-routing.snap").getInputStream()) {
            assertThat(projection)
                .isEqualTo(new String(expected.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8));
        }
    }

    private void observeBlockedWrites(
        TransactionTemplate read, TransactionTemplate write, Map<String, Object> observed) throws Exception {
        CountDownLatch writeOpened = new CountDownLatch(1);
        CountDownLatch endWrite = new CountDownLatch(1);
        try (ExecutorService workers = new ThreadPoolExecutor(
            WRITE_TEST_WORKERS, WRITE_TEST_WORKERS, 0L, TimeUnit.MILLISECONDS, new LinkedBlockingQueue<>(),
            Thread.ofPlatform().name("sqlite-write-race-", 0).factory())) {
            Future<Integer> held = workers.submit(() -> write.execute(status -> {
                int changed = update("UPDATE schedule_setting SET focus_minutes = 53 WHERE id=1");
                writeOpened.countDown();
                await(endWrite);
                return changed;
            }));
            try {
                await(writeOpened);
                ArrayList<Future<Integer>> contending = new ArrayList<>();
                for (int index = 0; index < CONTENDING_WRITES; index++) {
                    contending.add(workers.submit(() -> {
                        try {
                            write
                                .execute(status -> update("UPDATE schedule_setting SET focus_minutes = 71 WHERE id=1"));
                            return 0;
                        } catch (TransactionException e) {
                            return sqliteCode(e);
                        }
                    }));
                }
                ArrayList<Integer> sqliteCodes = new ArrayList<>();
                for (Future<Integer> result : contending) {
                    sqliteCodes.add(result.get(10, TimeUnit.SECONDS));
                }
                observed.put("blocked.sqlite_codes", sqliteCodes);
                observed.put("blocked.read_tag_count",
                    read.execute(status -> query("SELECT COUNT(*) FROM activity_tag")));
                observed.put("blocked.focus_minutes",
                    read.execute(status -> query("SELECT focus_minutes FROM schedule_setting WHERE id=1")));
            } finally {
                endWrite.countDown();
            }
            observed.put("long_transaction.write", held.get(10, TimeUnit.SECONDS));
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

    private static void await(CountDownLatch latch) {
        try {
            if (!latch.await(WRITE_LOCK_TIMEOUT_SECONDS, TimeUnit.SECONDS)) {
                throw new IllegalStateException("Timed out while holding SQLite write transaction");
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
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

    private int withConnection(SqlAction action) {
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
     * 允许抛出 SQLException 的 JDBC 写操作，用于在指定连接上制造或观测写锁竞争。
     *
     * @author silas
     * @since 2026-11-20
     */
    @FunctionalInterface
    private interface SqlAction {
        /**
         * 在传入的连接上执行一次测试写操作。
         *
         * @param connection 用于执行写入的 JDBC 连接
         * @return 写操作影响的行数
         * @throws SQLException JDBC 写入失败时
         */
        int execute(Connection connection) throws SQLException;
    }
}
