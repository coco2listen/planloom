package com.planloom.setup;

import static org.assertj.core.api.Assertions.assertThat;

import com.planloom.config.RoutingDataSource;
import com.planloom.generated.model.SetupStatus;
import com.planloom.generated.model.StartSetupDTO;
import com.planloom.setup.service.SetupService;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.time.Duration;
import java.util.LinkedHashMap;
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

@SpringBootTest
@ActiveProfiles("test")
class PersistenceRoutingTest {
    @TempDir static Path directory;
    @Autowired SetupService setup;
    @Autowired RoutingDataSource dataSource;
    @Autowired PlatformTransactionManager transactionManager;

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
        setup.start(new StartSetupDTO("持久化联验", workspace.toString(), "UTC", "04:00"));
        long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (setup.state().getStatus() == SetupStatus.IN_PROGRESS && System.nanoTime() < deadline) {
            Thread.sleep(Duration.ofMillis(25));
        }
        var observed = new LinkedHashMap<String, Object>();
        observed.put("setup", setup.state().getStatus());
        var read = new TransactionTemplate(transactionManager);
        read.setReadOnly(true);
        var write = new TransactionTemplate(transactionManager);

        observed.put("read.query_only", read.execute(status -> query("PRAGMA query_only")));
        observed.put("read.foreign_keys", read.execute(status -> query("PRAGMA foreign_keys")));
        observed.put("write.query_only", write.execute(status -> query("PRAGMA query_only")));
        observed.put("write.foreign_keys", write.execute(status -> query("PRAGMA foreign_keys")));

        try (var blocker = DriverManager.getConnection("jdbc:sqlite:" + workspace.resolve("planloom.db"));
             var statement = blocker.createStatement()) {
            statement.execute("BEGIN IMMEDIATE");
            int blocked = 0;
            for (int index = 0; index < 5; index++) {
                try {
                    write.execute(status -> query("SELECT 1"));
                } catch (TransactionException e) {
                    if (sqliteCode(e) == 5) {
                        blocked++;
                    }
                }
            }
            observed.put("blocked.at_begin", blocked);
            observed.put("blocked.read_tag_count", read.execute(status -> query("SELECT COUNT(*) FROM activity_tag")));
            statement.execute("ROLLBACK");
        }
        observed.put("recovery.write", write.execute(status -> update("UPDATE schedule_setting SET focus_minutes = 55 WHERE id = 1")));
        observed.put("recovery.focus_minutes", read.execute(status -> query("SELECT focus_minutes FROM schedule_setting WHERE id=1")));
        String projection = observed.entrySet().stream().map(entry -> entry.getKey() + "=" + entry.getValue())
                .collect(java.util.stream.Collectors.joining("\n", "", "\n"));
        try (var expected = new ClassPathResource("expect/persistence-routing.snap").getInputStream()) {
            assertThat(projection).isEqualTo(new String(expected.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8));
        }
    }

    private int query(String sql) {
        return withConnection(connection -> {
            try (var statement = connection.createStatement(); var row = statement.executeQuery(sql)) {
                return row.next() ? row.getInt(1) : -1;
            }
        });
    }

    private int update(String sql) {
        return withConnection(connection -> {
            try (var statement = connection.createStatement()) {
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

    @FunctionalInterface
    private interface SqlAction {
        int execute(Connection connection) throws SQLException;
    }
}
