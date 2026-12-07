package com.planloom.config;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.zaxxer.hikari.HikariDataSource;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;
import javax.sql.DataSource;
import lombok.extern.slf4j.Slf4j;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.flywaydb.core.api.MigrationInfo;
import org.flywaydb.core.api.MigrationInfoService;
import org.flywaydb.core.api.MigrationState;
import org.flywaydb.core.api.MigrationVersion;
import org.flywaydb.core.api.callback.Callback;
import org.flywaydb.core.api.callback.Context;
import org.flywaydb.core.api.callback.Event;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.flyway.autoconfigure.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.sqlite.SQLiteConnection;
import org.sqlite.SQLiteErrorCode;

@Configuration(proxyBeanMethods = false)
@Slf4j
class DatabaseStartup {
    private static final Profiles TEST_PROFILE = Profiles.of("test");
    private static final String SQLITE = "jdbc:sqlite:";
    private static final String DATASOURCE_URL_PROPERTY = "spring.datasource.url";
    private static final String SQLITE_OK = "ok";
    private static final List<String[]> BUILTIN_TAGS = List.of(
        new String[] {"STUDY", "学习", "TASK"},
        new String[] {"REVIEW", "复习", "TASK"},
        new String[] {"MEAL", "用餐", "LIFE"},
        new String[] {"EXERCISE", "运动", "LIFE"},
        new String[] {"SLEEP", "睡眠", "LIFE"},
        new String[] {"REST", "休息", "LIFE"},
        new String[] {"FREE", "自由", "LIFE"});

    @Bean
    static BeanPostProcessor databasePathCheck(Environment environment) {
        return new BeanPostProcessor() {
            @Override
            public Object postProcessAfterInitialization(Object bean, String beanName) {
                if (bean instanceof DataSource dataSource) {
                    validateDataSource(dataSource, environment);
                }
                return bean;
            }
        };
    }

    private static void validateDataSource(DataSource dataSource, Environment environment) {
        boolean badSource = !(dataSource instanceof HikariDataSource source) || source.getDataSource() != null
            || source.getDataSourceClassName() != null || source.getDataSourceJNDI() != null;
        if (badSource) {
            throw new IllegalArgumentException("Planloom requires a Hikari SQLite DataSource using a JDBC URL");
        }
        String url = ((HikariDataSource)dataSource).getJdbcUrl();
        if (url == null || !url.startsWith(SQLITE) || !Path.of(url.substring(SQLITE.length())).isAbsolute()) {
            throw new IllegalArgumentException("Planloom requires an absolute SQLite database path");
        }
        if (!environment.acceptsProfiles(TEST_PROFILE)) {
            String fixedUrl = SQLITE + Path.of(System.getProperty("user.home"), "Planloom", "planloom.db");
            if (!fixedUrl.equals(url) || !fixedUrl.equals(environment.getProperty(DATASOURCE_URL_PROPERTY))) {
                throw new IllegalArgumentException("Planloom requires the fixed SQLite path ~/Planloom/planloom.db");
            }
        }
    }

    @Bean
    static Callback clearLegacyProposalLinksBeforeV30() {
        MigrationVersion v30 = MigrationVersion.fromVersion("30");
        return new Callback() {
            @Override
            public boolean supports(Event event, Context context) {
                return event == Event.BEFORE_EACH_MIGRATE && context.getMigrationInfo() != null
                    && v30.equals(context.getMigrationInfo().getVersion());
            }

            @Override
            public boolean canHandleInTransaction(Event event, Context context) {
                return true;
            }

            @Override
            public String getCallbackName() {
                return "clearLegacyProposalLinksBeforeV30";
            }

            @Override
            public void handle(Event event, Context context) {
                try (Statement statement = context.getConnection().createStatement()) {
                    if (context.getConnection().getAutoCommit()) {
                        throw new FlywayException("V30 proposal cleanup requires the migration transaction");
                    }
                    statement.executeUpdate(
                        "UPDATE pending_change SET supersedes_id = NULL WHERE supersedes_id IS NOT NULL");
                } catch (SQLException failure) {
                    throw new FlywayException("Could not clear legacy proposal links for V30", failure);
                }
            }
        };
    }

    @Bean
    FlywayMigrationStrategy databaseMigration(HikariDataSource source, Clock clock, IdentifierGenerator ids) {
        Path database = Path.of(source.getJdbcUrl().substring(SQLITE.length()));
        return flyway -> migrate(flyway, source, database, clock, ids);
    }

    private static void migrate(Flyway flyway, DataSource source, Path database, Clock clock, IdentifierGenerator ids) {
        if (flyway.getConfiguration().getDataSource() != source) {
            throw new IllegalArgumentException("Planloom requires Flyway to use the application DataSource");
        }
        Path backup = database.resolveSibling(database.getFileName() + ".pre-upgrade");
        try {
            boolean existing = Files.exists(database, LinkOption.NOFOLLOW_LINKS);
            boolean notRegular = existing && !Files.isRegularFile(database, LinkOption.NOFOLLOW_LINKS);
            boolean empty = existing && !notRegular && Files.size(database) == 0;
            if (notRegular || empty) {
                throw new IOException("SQLite database is not a nonempty regular file");
            }
            if (!existing && Files.exists(backup, LinkOption.NOFOLLOW_LINKS)) {
                throw new IOException("SQLite database is missing but its pre-upgrade backup exists");
            }
            Files.createDirectories(database.getParent());
            if (existing) {
                try (Connection connection = source.getConnection();
                    Statement statement = connection.createStatement()) {
                    checkIntegrity(statement);
                }
            }
            MigrationInfoService info = flyway.info();
            boolean future = Arrays.stream(info.applied()).map(MigrationInfo::getState)
                .anyMatch(state -> state == MigrationState.FUTURE_SUCCESS || state == MigrationState.FUTURE_FAILED);
            if (future) {
                throw new IllegalStateException("SQLite database has migrations from a newer version of Planloom");
            }
            if (existing && info.pending().length > 0) {
                MigrationInfo current = info.current();
                backup(source, backup, flyway.getConfiguration().getTable(),
                    current == null ? null : current.getVersion().getVersion());
            }
            flyway.migrate();
            seedDefaults(source, clock.instant(), ids);
        } catch (IOException | SQLException | RuntimeException failure) {
            log.error("无法启动 Planloom 数据库 {}", database, failure);
            throw new IllegalStateException("Planloom database startup failed", failure);
        }
    }

    private static void backup(DataSource source, Path destination, String historyTable, String expectedVersion)
        throws IOException, SQLException {
        Path temporary = Files.createTempFile(destination.getParent(), ".planloom-backup-", ".db");
        try {
            try (Connection connection = source.getConnection()) {
                int status = connection.unwrap(SQLiteConnection.class).getDatabase()
                    .backup("main", temporary.toString(), null);
                if (status != SQLiteErrorCode.SQLITE_OK.code) {
                    throw new SQLException("SQLite online backup failed: " + SQLiteErrorCode.getErrorCode(status));
                }
            }
            try (Connection snapshot = DriverManager.getConnection(SQLITE + temporary);
                Statement statement = snapshot.createStatement()) {
                statement.execute("PRAGMA journal_mode=DELETE");
                checkIntegrity(statement);
                verifyBackupVersion(statement, historyTable, expectedVersion);
            }
            Files.move(temporary, destination, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            log.info("已保存升级前数据库备份 {}", destination);
        } finally {
            Files.deleteIfExists(temporary);
        }
    }

    private static void verifyBackupVersion(Statement statement, String historyTable, String expectedVersion)
        throws SQLException {
        String quoted = "\"" + historyTable.replace("\"", "\"\"") + "\"";
        try (ResultSet table = statement.executeQuery("PRAGMA table_info(" + quoted + ")")) {
            if (!table.next()) {
                if (expectedVersion == null) {
                    return;
                }
                throw new SQLException("Flyway history is missing from the SQLite backup");
            }
        }
        try (ResultSet rows = statement.executeQuery("SELECT version FROM " + quoted
            + " WHERE success = 1 AND version IS NOT NULL ORDER BY installed_rank DESC LIMIT 1")) {
            if (!Objects.equals(rows.next() ? rows.getString(1) : null, expectedVersion)) {
                throw new SQLException("Flyway version changed while preparing the SQLite backup");
            }
        }
    }

    private static void checkIntegrity(Statement statement) throws SQLException {
        try (ResultSet rows = statement.executeQuery("PRAGMA integrity_check(1)")) {
            if (!rows.next() || !SQLITE_OK.equals(rows.getString(1)) || rows.next()) {
                throw new SQLException("SQLite integrity check failed");
            }
        }
        try (ResultSet rows = statement.executeQuery("PRAGMA foreign_key_check")) {
            if (rows.next()) {
                throw new SQLException("SQLite foreign key check failed for table " + rows.getString(1));
            }
        }
    }

    private static void seedDefaults(DataSource source, Instant now, IdentifierGenerator ids) {
        JdbcTemplate jdbc = new JdbcTemplate(source);
        new TransactionTemplate(new DataSourceTransactionManager(source)).executeWithoutResult(status -> {
            boolean hasSetup = !jdbc.queryForList("SELECT 1 FROM global_setting WHERE setup_completed_at IS NOT NULL")
                .isEmpty();
            boolean hasBoundary = !jdbc.queryForList("SELECT 1 FROM day_boundary_setting").isEmpty();
            if (hasSetup) {
                if (!hasBoundary) {
                    throw new IllegalStateException(
                        "Initialized Planloom database is missing the business day boundary setting");
                }
                return;
            }
            ZoneId zone = ZoneId.systemDefault();
            long millis = now.toEpochMilli();
            jdbc.update("""
                INSERT INTO global_setting (id, setup_completed_at, updated_at) VALUES (1, ?, ?)
                ON CONFLICT (id) DO UPDATE SET setup_completed_at = excluded.setup_completed_at
                """, millis, millis);
            if (!hasBoundary) {
                jdbc.update("""
                    INSERT INTO day_boundary_setting (id, effective_from_date, boundary_time, zone_id, created_at)
                    VALUES (?, ?, '00:00', ?, ?)
                    """, ids.nextId(null), now.atZone(zone).toLocalDate().toString(), zone.getId(), millis);
            }
            for (String[] tag : BUILTIN_TAGS) {
                jdbc.update("""
                    INSERT INTO activity_tag (id, name, category, builtin_code, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING
                    """, ids.nextId(null), tag[1], tag[2], tag[0], millis, millis);
            }
        });
    }
}
