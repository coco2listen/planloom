package com.planloom.config;

import com.planloom.IsolatedWorkspace;
import com.planloom.PlanloomApplication;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.api.parallel.ResourceLock;
import org.junit.jupiter.api.parallel.Resources;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.sqlite.SQLiteDataSource;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DatabaseStartupTest {
    private static final String LEGACY_PROPOSAL_LINK = "SELECT supersedes_id FROM pending_change WHERE id = 790002";

    @Test
    void backupCapturesCommittedWalAndSurvivesRestart(@TempDir Path temporary) throws Exception {
        Path database = temporary.resolve("planloom.db");
        SQLiteDataSource source = IsolatedWorkspace.sqlite(database);
        Flyway.configure().dataSource(source).target("29").load().migrate();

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
            seedSupersededProposal(sql);
            assertThat(Files.size(temporary.resolve("planloom.db-wal"))).isPositive();
            try (ConfigurableApplicationContext service = start(database)) {
                assertThat(service.isActive()).isTrue();
                assertThat(number(source, "SELECT focus_minutes FROM global_setting")).isEqualTo(73);
                assertThat(number(IsolatedWorkspace.sqlite(backup), "SELECT focus_minutes FROM schedule_setting"))
                    .isEqualTo(73);
                assertThat(version(IsolatedWorkspace.sqlite(backup))).isEqualTo(29);
                assertThat(version(source)).isEqualTo(31);
                assertThat(number(source, "SELECT count(*) FROM goal_precedence")).isZero();
                assertThat(number(IsolatedWorkspace.sqlite(backup), LEGACY_PROPOSAL_LINK)).isEqualTo(790001);
                assertThat(number(source, "SELECT count(*) FROM sqlite_schema WHERE name = 'pending_change'"))
                    .isZero();
            }
        }

        byte[] previousBackup = Files.readAllBytes(backup);
        try (ConfigurableApplicationContext service = start(database)) {
            assertThat(service.isActive()).isTrue();
            assertThat(Files.readAllBytes(backup)).isEqualTo(previousBackup);
        }
    }

    @Test
    void laterV30FailureRollsBackLegacyProposalPreparation(@TempDir Path temporary) throws SQLException {
        Path database = temporary.resolve("planloom.db");
        SQLiteDataSource source = IsolatedWorkspace.sqlite(database);
        Flyway.configure().dataSource(source).target("29").load().migrate();
        try (Connection writer = source.getConnection(); Statement sql = writer.createStatement()) {
            seedSupersededProposal(sql);
            sql.execute("CREATE TABLE global_setting (guard INTEGER)");
        }

        assertThatThrownBy(() -> start(database)).hasStackTraceContaining("table global_setting already exists");
        assertThat(version(source)).isEqualTo(29);
        assertThat(number(source, LEGACY_PROPOSAL_LINK)).isEqualTo(790001);
        SQLiteDataSource backup = IsolatedWorkspace.sqlite(temporary.resolve("planloom.db.pre-upgrade"));
        assertThat(version(backup)).isEqualTo(29);
        assertThat(number(backup, LEGACY_PROPOSAL_LINK)).isEqualTo(790001);
    }

    @Test
    void unresolvedBackupDestinationPreventsMigration(@TempDir Path temporary) throws Exception {
        Path database = temporary.resolve("planloom.db");
        SQLiteDataSource source = IsolatedWorkspace.sqlite(database);
        Flyway.configure().dataSource(source).target("29").load().migrate();
        Path blocked = Files.createDirectory(temporary.resolve("planloom.db.pre-upgrade"));
        Path protectedFile = Files.writeString(blocked.resolve("existing"), "keep");

        assertThatThrownBy(() -> start(database)).hasStackTraceContaining("Planloom database startup failed");
        assertThat(version(source)).isEqualTo(29);
        assertThat(Files.readString(protectedFile)).isEqualTo("keep");
    }

    @ParameterizedTest
    @ResourceLock(Resources.SYSTEM_PROPERTIES)
    @ValueSource(booleans = {false, true})
    void productionRejectsAlternateDatabaseBeforeTouchingIt(boolean hikariOverride, @TempDir Path temporary)
        throws IOException {

        Path alternate = temporary.resolve("alternate.db");
        Files.writeString(alternate, "keep");
        Path fixed = temporary.resolve("Planloom").resolve("planloom.db");
        String applicationUrl = "jdbc:sqlite:" + (hikariOverride ? fixed : alternate);
        List<String> arguments =
            new ArrayList<>(List.of("--spring.datasource.url=" + applicationUrl, "--server.port=0"));
        if (hikariOverride) {
            arguments.add("--spring.datasource.hikari.jdbc-url=jdbc:sqlite:" + alternate);
        }
        String originalHome = System.setProperty("user.home", temporary.toString());
        try {
            assertThatThrownBy(() -> new SpringApplicationBuilder(PlanloomApplication.class)
                .run(arguments.toArray(String[]::new))).hasStackTraceContaining(
                    "Planloom requires the fixed SQLite path");
        } finally {
            System.setProperty("user.home", originalHome);
        }
        assertThat(Files.readString(alternate)).isEqualTo("keep");
        try (Stream<Path> files = Files.list(temporary)) {
            assertThat(files).containsExactly(alternate);
        }
    }

    @Test
    void rejectsFlywayUsingSeparateDatabaseBeforeOpeningEitherFile(@TempDir Path temporary) throws IOException {
        Path database = temporary.resolve("main.db");
        Path alternate = Files.writeString(temporary.resolve("alternate.db"), "keep");

        assertThatThrownBy(() -> new SpringApplicationBuilder(PlanloomApplication.class).profiles("test").run(
            "--spring.datasource.url=jdbc:sqlite:" + database, "--spring.flyway.url=jdbc:sqlite:" + alternate,
            "--server.port=0"))
            .hasStackTraceContaining("Planloom requires Flyway to use the application DataSource");
        assertThat(database).doesNotExist();
        assertThat(Files.readString(alternate)).isEqualTo("keep");
        try (Stream<Path> files = Files.list(temporary)) {
            assertThat(files).containsExactly(alternate);
        }
    }

    private static void seedSupersededProposal(Statement sql) throws SQLException {
        sql.execute("""
            INSERT INTO operation_record (id, channel, operation_type, occurred_at)
            VALUES (790001, 'MCP', 'PROPOSE_RULE_CHANGE', 1), (790002, 'MCP', 'PROPOSE_RULE_CHANGE', 1),
                (790003, 'MCP', 'PROPOSE_RULE_CHANGE', 2)
            """);
        sql.execute("""
            INSERT INTO pending_change (id, target_type, change_type, payload, preview, bound_versions,
                status, proposed_operation_id, resolved_operation_id, resolved_at, supersedes_id, created_at)
            VALUES (790001, 'RULE', 'RULE_CREATE', '{}', '{}', '{}', 'SUPERSEDED', 790001, 790002, 2, NULL, 1),
                (790002, 'RULE', 'RULE_CREATE', '{}', '{}', '{}', 'PENDING', 790003, NULL, NULL, 790001, 2)
            """);
    }

    private static ConfigurableApplicationContext start(Path database) {
        return new SpringApplicationBuilder(PlanloomApplication.class).profiles("test").run(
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
