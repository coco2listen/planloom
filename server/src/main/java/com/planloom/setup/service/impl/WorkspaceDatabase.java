package com.planloom.setup.service.impl;

import com.planloom.audit.service.AuditService;
import com.planloom.config.RoutingDataSource;
import com.planloom.config.SqliteDataSources;
import com.planloom.repetition.service.RepetitionSettingService;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.service.BusinessDaySettingsService;
import com.planloom.setup.mapper.PlanningSpaceMapper;
import com.planloom.setup.model.entity.PlanningSpace;
import com.planloom.setup.model.enums.SchemaCompatibility;
import com.zaxxer.hikari.HikariDataSource;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.Objects;
import java.util.Properties;
import javax.sql.DataSource;
import lombok.RequiredArgsConstructor;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.sqlite.SQLiteConfig;
import org.sqlite.SQLiteDataSource;

/**
 * 检查现有 SQLite 文件的兼容性，执行迁移、校验并激活可用数据库。
 *
 * @author silas
 * @since 2026-11-20
 */
@Component
@RequiredArgsConstructor
class WorkspaceDatabase {
    private static final String LEGACY_WEEK_TEMPLATE_VERSION = "1";
    static final String LEGACY_WEEK_TEMPLATE_REASON =
        "数据库包含 V1 旧周模板，暂不能升级。原库已保留。请使用原版本读取旧安排，或在设置中新建空规划空间并保留原目录。";
    /** 规划空间中 SQLite 主数据库的文件名。 */
    static final String DATABASE_NAME = "planloom.db";
    /** Flyway 与目标版本探测共享同一迁移资源目录。 */
    private static final String MIGRATION_DIRECTORY = "db/migration";
    /** SQLite 完整性检查成功时返回的唯一行。 */
    private static final String SQLITE_INTEGRITY_OK = "ok";
    private final MigrationVersion schemaVersion = resolveSchemaVersion();
    private final RoutingDataSource routing;
    private final PlatformTransactionManager transactions;
    private final PlanningSpaceMapper spaces;
    private final AuditService audit;
    private final BusinessDaySettingsService businessDaySettings;
    private final ScheduleService schedules;
    private final RepetitionSettingService repetition;

    SchemaCompatibility inspect(Path file) {
        try (Connection connection = openReadOnly(file); Statement statement = connection.createStatement()) {
            String version = version(statement);
            if (version == null) {
                return SchemaCompatibility.UNREADABLE;
            }
            int comparison = MigrationVersion.fromVersion(version).compareTo(schemaVersion);
            if (comparison > 0) {
                return SchemaCompatibility.NEWER_THAN_APP;
            }
            if (!flyway(readOnlySource(file)).validateWithResult().validationSuccessful) {
                return SchemaCompatibility.UNREADABLE;
            }
            if (comparison < 0 && hasLegacyWeekTemplate(statement, version)) {
                return SchemaCompatibility.LEGACY_WEEK_TEMPLATE;
            }
            return comparison == 0 ? SchemaCompatibility.CURRENT : SchemaCompatibility.UPGRADE_REQUIRED;
        } catch (SQLException | RuntimeException e) {
            return SchemaCompatibility.UNREADABLE;
        }
    }

    private static boolean hasLegacyWeekTemplate(Statement statement, String version) throws SQLException {
        if (!LEGACY_WEEK_TEMPLATE_VERSION.equals(version)) {
            return false;
        }
        try (ResultSet row = statement.executeQuery("""
            SELECT EXISTS (SELECT 1 FROM week_template_version) OR EXISTS (SELECT 1 FROM week_template_slot)
            """)) {
            return row.next() && row.getBoolean(1);
        }
    }

    private static String version(Statement statement) {
        try (ResultSet row = statement
            .executeQuery("SELECT version, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 1")) {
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
        Path wal = file.resolveSibling(file.getFileName() + "-wal");
        Path sharedMemory = file.resolveSibling(file.getFileName() + "-shm");
        boolean pendingWal = Files.exists(wal, LinkOption.NOFOLLOW_LINKS);
        boolean safeSidecars = !Files.isSymbolicLink(sharedMemory) && (!pendingWal
            || Files.isRegularFile(wal, LinkOption.NOFOLLOW_LINKS)
                && Files.isRegularFile(sharedMemory, LinkOption.NOFOLLOW_LINKS));
        if (!safeSidecars) {
            throw new SQLException("Cannot inspect this database without creating SQLite sidecars");
        }
        // WAL 未检查点时以只读方式打开既有索引。无 WAL 时用 immutable 避免创建辅助文件。
        return "jdbc:sqlite:" + file.toUri().toASCIIString() + "?mode=ro&readonly_shm=1"
            + (pendingWal ? "" : "&immutable=1");
    }

    void migrate(Path file) {
        flyway(SqliteDataSources.writable(file, SQLiteConfig.TransactionMode.DEFERRED)).migrate();
    }

    private static MigrationVersion resolveSchemaVersion() {
        try {
            return Arrays.stream(new PathMatchingResourcePatternResolver()
                .getResources("classpath*:" + MIGRATION_DIRECTORY + "/V*__*.sql"))
                .map(resource -> Objects.requireNonNull(resource.getFilename()))
                .map(name -> MigrationVersion.fromVersion(name.substring(1, name.indexOf("__"))))
                .max(MigrationVersion::compareTo).orElseThrow();
        } catch (IOException e) {
            throw new IllegalStateException("Cannot resolve the Planloom migration resources", e);
        }
    }

    private static DataSource readOnlySource(Path file) throws SQLException {
        Properties properties = new Properties();
        properties.setProperty("busy_timeout", "1500");
        SQLiteDataSource dataSource = new SQLiteDataSource(new SQLiteConfig(properties));
        dataSource.setUrl(readOnlyUrl(file));
        return dataSource;
    }

    private static Flyway flyway(DataSource dataSource) {
        return Flyway.configure().dataSource(dataSource).locations("classpath:" + MIGRATION_DIRECTORY)
            .ignoreMigrationPatterns("*:pending").load();
    }

    void upgrade(Path file) throws SQLException {
        try (Connection connection = openReadOnly(file); Statement statement = connection.createStatement()) {
            if (hasLegacyWeekTemplate(statement, version(statement))) {
                throw new SQLException(LEGACY_WEEK_TEMPLATE_REASON);
            }
        }
        Flyway migration = flyway(SqliteDataSources.writable(file, SQLiteConfig.TransactionMode.DEFERRED));
        migration.validate();
        migration.migrate();
    }

    void backup(Path file, Path target) throws SQLException {
        try (Connection connection = DriverManager.getConnection(readOnlyUrl(file));
            PreparedStatement statement = connection.prepareStatement("VACUUM INTO ?")) {
            statement.setQueryTimeout(2);
            statement.setString(1, target.toString());
            statement.execute();
        }
    }

    void verifyIntegrity(Path file) throws SQLException {
        try (Connection connection = openReadOnly(file); Statement statement = connection.createStatement();
            ResultSet integrity = statement.executeQuery("PRAGMA integrity_check")) {
            if (!integrity.next() || !SQLITE_INTEGRITY_OK.equals(integrity.getString(1)) || integrity.next()) {
                throw new SQLException("SQLite integrity check failed");
            }
        }
    }

    void verifyUpgrade(Path file) throws SQLException {
        verifyIntegrity(file);
        if (inspect(file) != SchemaCompatibility.CURRENT) {
            throw new SQLException("Latest schema migration is unavailable");
        }
        try (Connection connection = openReadOnly(file); Statement statement = connection.createStatement()) {
            try (ResultSet violations = statement.executeQuery("PRAGMA foreign_key_check")) {
                if (violations.next()) {
                    throw new SQLException("SQLite foreign key check failed");
                }
            }
            if (hasInitialSettings(statement)) {
                verifySettings(statement);
            }
        }
    }

    private static void requireRow(Statement statement, String sql) throws SQLException {
        try (ResultSet row = statement.executeQuery(sql)) {
            if (!row.next()) {
                throw new SQLException("Required planning space settings are unavailable");
            }
        }
    }

    private static boolean hasInitialSettings(Statement statement) throws SQLException {
        try (ResultSet row = statement.executeQuery(
            "SELECT setup_completed_at FROM planning_space WHERE id=1")) {
            return row.next() && row.getObject(1) != null;
        }
    }

    private static void verifySettings(Statement statement) throws SQLException {
        requireRow(statement, "SELECT zone_id, boundary_time FROM day_boundary_setting LIMIT 1");
        requireRow(statement, "SELECT id FROM schedule_setting WHERE id=1");
        requireRow(statement, "SELECT id FROM repetition_setting WHERE id=1");
    }

    void checkpoint(Path file) throws SQLException {
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + file.toUri().toASCIIString()
            + "?mode=rw"); Statement statement = connection.createStatement();
            ResultSet result = statement.executeQuery("PRAGMA wal_checkpoint(TRUNCATE)")) {
            if (!result.next() || result.getInt(1) != 0) {
                throw new SQLException("SQLite checkpoint incomplete");
            }
        }
        Path wal = file.resolveSibling(file.getFileName() + "-wal");
        Path shm = file.resolveSibling(file.getFileName() + "-shm");
        if (Files.exists(wal, LinkOption.NOFOLLOW_LINKS) || Files.exists(shm, LinkOption.NOFOLLOW_LINKS)) {
            throw new SQLException("SQLite database has active connections");
        }
    }

    void enable(Path file, Instant now) throws SQLException {
        activate(file);
        try {
            try (Connection connection = routing.getConnection(); Statement statement = connection.createStatement()) {
                if (hasInitialSettings(statement)) {
                    verifySettings(statement);
                    return;
                }
            }
            new TransactionTemplate(transactions).executeWithoutResult(status -> initialize(now));
        } catch (SQLException | RuntimeException failure) {
            routing.close();
            throw failure;
        }
    }

    void disengage() {
        routing.close();
    }

    private void initialize(Instant now) {
        PlanningSpace existing = spaces.selectById(1L);
        if (existing != null && existing.getSetupCompletedAt() != null) {
            return;
        }
        long operation = audit.systemOperation("provisionPlanningSpace", now);
        savePlanningSpace(existing, now.toEpochMilli());
        businessDaySettings.initializeDefaults(ZoneId.systemDefault(), LocalTime.MIDNIGHT, operation, now);
        schedules.initializeDefaults(operation, now);
        repetition.initializeDefaults(now);
    }

    private void savePlanningSpace(PlanningSpace existing, long at) {
        PlanningSpace row = existing == null ? new PlanningSpace() : existing;
        row.setId(1L);
        row.setSetupCompletedAt(at);
        row.setUpdatedAt(at);
        if (existing == null) {
            row.setCreatedAt(at);
            row.setVersion(0L);
            spaces.insert(row);
        } else {
            spaces.updateById(row);
        }
    }

    private void activate(Path database) throws SQLException {
        HikariDataSource read = SqliteDataSources.pool(database, true);
        HikariDataSource write = SqliteDataSources.pool(database, false);
        try {
            try (Connection connection = write.getConnection(); Statement query = connection.createStatement();
                ResultSet row = query.executeQuery("PRAGMA foreign_keys")) {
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
}
