package com.planloom.config;

import com.planloom.IsolatedWorkspace;
import com.planloom.PlanloomApplication;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.scheduling.TaskScheduler;
import org.sqlite.SQLiteDataSource;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DatabaseStartupTest {
    @Test
    void backupCapturesCommittedWalAndSurvivesRestart(@TempDir Path temporary) throws Exception {
        Path database = temporary.resolve("planloom.db");
        SQLiteDataSource source = IsolatedWorkspace.sqlite(database);
        Flyway.configure().dataSource(source).target("28").load().migrate();

        Path backup = temporary.resolve("planloom.db.pre-upgrade");
        try (Connection writer = source.getConnection(); Statement sql = writer.createStatement()) {
            sql.execute("PRAGMA journal_mode=WAL");
            sql.execute("""
                INSERT INTO planning_space (id, setup_completed_at, created_at, updated_at) VALUES (1, 1, 1, 1)
                """);
            sql.execute("""
                INSERT INTO schedule_setting (id, focus_minutes, rest_minutes, updated_at) VALUES (1, 73, 10, 1)
                """);
            sql.execute("INSERT INTO repetition_setting (id, updated_at) VALUES (1, 1)");
            sql.execute("""
                INSERT INTO operation_record (id, channel, operation_type, occurred_at)
                VALUES (1, 'SYSTEM', 'PROVISION_PLANNING_SPACE', 1)
                """);
            sql.execute("""
                INSERT INTO day_boundary_setting (id, effective_from_date, boundary_time, zone_id, operation_id,
                    created_at) VALUES (1, '2026-12-05', '00:00', 'UTC', 1, 1)
                """);
            assertThat(Files.size(temporary.resolve("planloom.db-wal"))).isPositive();
            try (ConfigurableApplicationContext service = start(database)) {
                assertThat(service.getBean(TaskScheduler.class)).isNotNull();
                assertThat(number(IsolatedWorkspace.sqlite(backup), "SELECT focus_minutes FROM schedule_setting"))
                    .isEqualTo(73);
                assertThat(version(IsolatedWorkspace.sqlite(backup))).isEqualTo(28);
                assertThat(version(source)).isGreaterThan(28);
            }
        }

        byte[] previousBackup = Files.readAllBytes(backup);
        try (ConfigurableApplicationContext service = start(database)) {
            assertThat(service.isActive()).isTrue();
            assertThat(Files.readAllBytes(backup)).isEqualTo(previousBackup);
        }
    }

    @Test
    void unresolvedBackupDestinationPreventsMigration(@TempDir Path temporary) throws Exception {
        Path database = temporary.resolve("planloom.db");
        SQLiteDataSource source = IsolatedWorkspace.sqlite(database);
        Flyway.configure().dataSource(source).target("28").load().migrate();
        Path blocked = Files.createDirectory(temporary.resolve("planloom.db.pre-upgrade"));
        Path protectedFile = Files.writeString(blocked.resolve("existing"), "keep");

        assertThatThrownBy(() -> start(database)).hasStackTraceContaining("Planloom database startup failed");
        assertThat(version(source)).isEqualTo(28);
        assertThat(Files.readString(protectedFile)).isEqualTo("keep");
    }

    private static ConfigurableApplicationContext start(Path database) {
        return new SpringApplicationBuilder(PlanloomApplication.class).run(
            "--spring.datasource.url=jdbc:sqlite:" + database, "--planloom.notification.executable=/dev/null",
            "--server.port=0");
    }

    private static int version(SQLiteDataSource source) throws SQLException {
        return number(source, "SELECT MAX(CAST(version AS INTEGER)) FROM flyway_schema_history WHERE success = 1");
    }

    private static int number(SQLiteDataSource source, String query) throws SQLException {
        try (Connection connection = source.getConnection(); Statement statement = connection.createStatement();
            ResultSet rows = statement.executeQuery(query)) {
            if (!rows.next()) {
                throw new SQLException("No row");
            }
            return rows.getInt(1);
        }
    }
}
