package com.planloom.setup.service.impl;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.planloom.config.RoutingDataSource;
import com.planloom.config.SqliteDataSources;
import com.planloom.generated.model.SchemaCompatibility;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import org.flywaydb.core.Flyway;
import org.sqlite.SQLiteConfig;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

@Component
class WorkspaceDatabase {
    static final String DATABASE_NAME = "planloom.db";
    static final String SCHEMA_VERSION = "1";
    private final RoutingDataSource routing;
    private final IdentifierGenerator identifiers;
    private final JsonMapper json;

    WorkspaceDatabase(RoutingDataSource routing, IdentifierGenerator identifiers, JsonMapper json) {
        this.routing = routing;
        this.identifiers = identifiers;
        this.json = json;
    }

    record Inspection(String name, long completedAt, Long lastUsedAt, String version, SchemaCompatibility compatibility) {}

    Inspection inspect(Path file) throws SQLException {
        try (var connection = openReadOnly(file); var statement = connection.createStatement()) {
            statement.setQueryTimeout(2);
            try (var row = statement.executeQuery("SELECT name, setup_completed_at FROM planning_space WHERE id=1 AND setup_completed_at IS NOT NULL")) {
                if (!row.next()) {
                    return null;
                }
                String name = row.getString(1);
                long completedAt = row.getLong(2);
                Long lastUsedAt;
                try (var latest = statement.executeQuery("SELECT MAX(occurred_at) FROM operation_record")) {
                    latest.next();
                    lastUsedAt = latest.getObject(1) == null ? null : latest.getLong(1);
                }
                String version = version(statement);
                var compatibility = classify(file, version);
                return new Inspection(name, completedAt, lastUsedAt,
                        compatibility == SchemaCompatibility.UNREADABLE ? null : version, compatibility);
            }
        }
    }

    private SchemaCompatibility classify(Path file, String version) {
        if (version == null) {
            return SchemaCompatibility.UNREADABLE;
        }
        if (!SCHEMA_VERSION.equals(version)) {
            try {
                var applied = org.flywaydb.core.api.MigrationVersion.fromVersion(version);
                var expected = org.flywaydb.core.api.MigrationVersion.fromVersion(SCHEMA_VERSION);
                return applied.compareTo(expected) > 0 ? SchemaCompatibility.NEWER_THAN_APP : SchemaCompatibility.UPGRADE_REQUIRED;
            } catch (RuntimeException e) {
                return SchemaCompatibility.UNREADABLE;
            }
        }
        try {
            var properties = new java.util.Properties();
            properties.setProperty("busy_timeout", "1500");
            String url = readOnlyUrl(file);
            var dataSource = new org.sqlite.SQLiteDataSource(new SQLiteConfig(properties));
            dataSource.setUrl(url);
            return flyway(dataSource).validateWithResult().validationSuccessful
                    ? SchemaCompatibility.CURRENT : SchemaCompatibility.UNREADABLE;
        } catch (SQLException | RuntimeException e) {
            return SchemaCompatibility.UNREADABLE;
        }
    }

    boolean migrated(Path file) {
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
            return false;
        }
        try (var connection = openReadOnly(file); var statement = connection.createStatement()) {
            return SCHEMA_VERSION.equals(version(statement)) && classify(file, SCHEMA_VERSION) == SchemaCompatibility.CURRENT;
        } catch (SQLException e) {
            return false;
        }
    }

    private static String version(java.sql.Statement statement) {
        try (var row = statement.executeQuery("SELECT version, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 1")) {
            return row.next() && row.getBoolean(2) ? row.getString(1) : null;
        } catch (SQLException e) {
            return null;
        }
    }

    private static Connection openReadOnly(Path file) throws SQLException {
        return DriverManager.getConnection(readOnlyUrl(file));
    }

    private static String readOnlyUrl(Path file) throws SQLException {
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
            throw new SQLException("Invalid planning space database");
        }
        Path wal = file.resolveSibling(DATABASE_NAME + "-wal");
        Path sharedMemory = file.resolveSibling(DATABASE_NAME + "-shm");
        boolean pendingWal = Files.exists(wal, LinkOption.NOFOLLOW_LINKS);
        if (Files.isSymbolicLink(wal) || Files.isSymbolicLink(sharedMemory)
                || pendingWal && !Files.isRegularFile(sharedMemory, LinkOption.NOFOLLOW_LINKS)) {
            throw new SQLException("Cannot inspect this database without creating SQLite sidecars");
        }
        // WAL 未检查点时以只读方式打开既有索引。无 WAL 时用 immutable 避免创建辅助文件。
        return "jdbc:sqlite:" + file.toUri().toASCIIString() + "?mode=ro&readonly_shm=1" + (pendingWal ? "" : "&immutable=1");
    }

    void migrate(Path file) {
        flyway(SqliteDataSources.writable(file, SQLiteConfig.TransactionMode.DEFERRED)).migrate();
    }

    private static Flyway flyway(javax.sql.DataSource dataSource) {
        return Flyway.configure().dataSource(dataSource).locations("classpath:db/migration").load();
    }

    void initialize(Path file, String name, ZoneId zone, LocalTime boundary, Instant now, boolean resuming) throws SQLException {
        try (var connection = SqliteDataSources.writable(file, SQLiteConfig.TransactionMode.IMMEDIATE).getConnection()) {
            connection.setAutoCommit(false);
            try {
                try (var query = connection.createStatement();
                     var existing = query.executeQuery("SELECT setup_completed_at FROM planning_space WHERE id=1")) {
                    if (existing.next() && existing.getObject(1) != null) {
                        connection.commit();
                        return;
                    }
                }
                long at = now.toEpochMilli();
                long operation = id();
                var local = now.atZone(zone);
                var day = local.toLocalDate();
                if (local.toInstant().isBefore(day.atTime(boundary).atZone(zone).toInstant())) {
                    day = day.minusDays(1);
                }
                write(connection, "INSERT INTO operation_record (id, channel, operation_type, occurred_at) VALUES (?, 'WEB', ?, ?)",
                        operation, resuming ? "RESUME_SETUP" : "START_SETUP", at);
                write(connection, """
                    INSERT INTO planning_space (id, name, setup_completed_at, created_at, updated_at)
                    VALUES (1, ?, ?, ?, ?)
                    ON CONFLICT (id) DO UPDATE SET name=excluded.name, setup_completed_at=excluded.setup_completed_at, updated_at=excluded.updated_at
                    """, name, at, at, at);
                write(connection, """
                    INSERT INTO day_boundary_setting (id, effective_from_date, boundary_time, zone_id, operation_id, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """, id(), day.toString(), boundary.toString(), zone.getId(), operation, at);
                for (var tag : BuiltinTag.values()) {
                    long tagId = id();
                    write(connection, """
                        INSERT INTO activity_tag (id, name, category, builtin_code, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?)
                        """, tagId, tag.label, tag.category, tag.name(), at, at);
                    addRevision(connection, operation, tagId, "name", tag.label);
                    addRevision(connection, operation, tagId, "category", tag.category);
                    addRevision(connection, operation, tagId, "builtinCode", tag.name());
                    addRevision(connection, operation, tagId, "includeInPlan", false);
                }
                write(connection, "INSERT INTO schedule_setting (id, focus_minutes, rest_minutes, updated_at) VALUES (1, 50, 10, ?)", at);
                write(connection, "INSERT INTO repetition_setting (id, updated_at) VALUES (1, ?)", at);
                write(connection, "INSERT INTO snapshot_state (id, updated_at) VALUES (1, ?)", at);
                connection.commit();
            } catch (RuntimeException | SQLException e) {
                connection.rollback();
                throw e;
            }
        }
    }

    private void addRevision(Connection connection, long operation, long tag, String field, Object value) throws SQLException {
        write(connection, """
            INSERT INTO field_revision (id, operation_id, entity_type, entity_id, entity_version, field_name, new_value)
            VALUES (?, ?, 'ACTIVITY_TAG', ?, 0, ?, ?)
            """, id(), operation, tag, field, json.writeValueAsString(value));
    }

    private long id() {
        return identifiers.nextId(this).longValue();
    }

    void activate(Path database) throws SQLException {
        var read = SqliteDataSources.pool(database, true);
        var write = SqliteDataSources.pool(database, false);
        try {
            try (var connection = read.getConnection(); var query = connection.createStatement();
                 var row = query.executeQuery("SELECT setup_completed_at FROM planning_space WHERE id=1")) {
                if (!row.next() || row.getObject(1) == null) {
                    throw new SQLException("Planning space was not initialized");
                }
            }
            try (var connection = write.getConnection(); var query = connection.createStatement();
                 var row = query.executeQuery("PRAGMA foreign_keys")) {
                if (!row.next() || row.getInt(1) != 1) {
                    throw new SQLException("SQLite foreign keys are unavailable");
                }
            }
            routing.activate(database, read, write);
        } catch (SQLException | RuntimeException e) {
            try (read; write) {
                throw e;
            }
        }
    }

    private static void write(Connection connection, String sql, Object... parameters) throws SQLException {
        try (var statement = connection.prepareStatement(sql)) {
            for (int index = 0; index < parameters.length; index++) {
                statement.setObject(index + 1, parameters[index]);
            }
            statement.executeUpdate();
        }
    }

    private enum BuiltinTag {
        STUDY("学习", "TASK"),
        REVIEW("复习", "TASK"),
        PRACTICE("实践", "TASK"),
        WORK("工作", "TASK"),
        PLANNING("规划", "TASK"),
        MEAL("用餐", "LIFE"),
        EXERCISE("运动", "LIFE"),
        SLEEP("睡眠", "LIFE"),
        REST("休息", "LIFE"),
        FREE("自由", "LIFE");

        private final String label;
        private final String category;

        BuiltinTag(String label, String category) {
            this.label = label;
            this.category = category;
        }
    }
}
