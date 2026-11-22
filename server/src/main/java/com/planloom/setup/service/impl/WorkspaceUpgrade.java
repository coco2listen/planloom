package com.planloom.setup.service.impl;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.config.LocalEnvironment;
import com.planloom.setup.model.enums.SetupFailureCode;
import com.planloom.setup.model.enums.SetupStep;
import java.io.IOException;
import java.io.InputStream;
import java.nio.channels.FileChannel;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.nio.file.attribute.FileAttribute;
import java.nio.file.attribute.PosixFilePermission;
import java.nio.file.attribute.PosixFilePermissions;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.flywaydb.core.api.MigrationVersion;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * 保存升级授权与备份身份，核实中断后仍可使用的数据库和恢复文件。
 *
 * @author silas
 * @since 2026-11-21
 */
@Component
@RequiredArgsConstructor
class WorkspaceUpgrade {
    /** 独立于新建空间的初始化标记，允许在升级期间重新找到恢复依据。 */
    private static final String MARKER_NAME = "planloom-upgrade.json";
    /** 临时备份文件名的受控前缀。 */
    private static final String BACKUP_PREFIX = ".planloom-upgrade-";

    private final JsonMapper json;
    private final WorkspaceDatabase database;

    /**
     * 绑定位置、文件身份及用户确认的版本，记录已经持久化的工作阶段。
     *
     * @author silas
     * @since 2026-11-21
     */
    record Upgrade(String location, String name, String databaseKey, String from, String to, UUID backupId,
        @JsonSetter(nulls = Nulls.SET) String backupKey, SetupStep phase,
        @JsonSetter(nulls = Nulls.SET) SetupFailureCode failure, Instant startedAt, Instant lastAttemptAt) {
        Upgrade advance(SetupStep next, String key) {
            return new Upgrade(location, name, databaseKey, from, to, backupId, key, next, null, startedAt,
                lastAttemptAt);
        }

        Upgrade retry(Instant now) {
            return new Upgrade(location, name, databaseKey, from, to, backupId, backupKey, phase, null, startedAt, now);
        }

        Upgrade failed(SetupFailureCode code) {
            return new Upgrade(location, name, databaseKey, from, to, backupId, backupKey, phase, code, startedAt,
                lastAttemptAt);
        }

        Upgrade renewBackupId() {
            return new Upgrade(location, name, databaseKey, from, to, UUID.randomUUID(), null, phase, failure,
                startedAt,
                lastAttemptAt);
        }

        Path backup() {
            return Path.of(location).resolve(BACKUP_PREFIX + backupId + ".db");
        }
    }

    Upgrade prepare(Path path, String name, String key, String from, String target, Instant now) throws IOException {
        Upgrade upgrade = new Upgrade(path.toString(), name, key, from, target, UUID.randomUUID(), null,
            SetupStep.CHECK_LOCATION, null, now, now);
        // 发布写完的授权标记，已有标记时保留原记录。
        Path temporary = Files.createTempFile(path, BACKUP_PREFIX, ".tmp",
            PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
        try {
            Files.write(temporary, json.writeValueAsBytes(upgrade), StandardOpenOption.WRITE, StandardOpenOption.SYNC);
            Files.createLink(path.resolve(MARKER_NAME), temporary);
        } finally {
            Files.deleteIfExists(temporary);
        }
        return upgrade;
    }

    Upgrade read(Path path) throws IOException {
        Path marker = path.resolve(MARKER_NAME);
        if (Files.notExists(marker, LinkOption.NOFOLLOW_LINKS)) {
            return null;
        }
        if (!Files.isRegularFile(marker, LinkOption.NOFOLLOW_LINKS)) {
            throw new IOException("Invalid upgrade marker");
        }
        try (InputStream input = Files.newInputStream(marker, LinkOption.NOFOLLOW_LINKS)) {
            Upgrade upgrade = json.readValue(input, Upgrade.class);
            if (upgrade == null || upgrade.location() == null || upgrade.name() == null || upgrade.databaseKey() == null
                || upgrade.from() == null || upgrade.to() == null || upgrade.backupId() == null
                || upgrade.startedAt() == null || upgrade.lastAttemptAt() == null
                || !validPhase(upgrade.phase(), upgrade.backupKey())) {
                throw new IOException("Invalid upgrade marker");
            }
            return upgrade;
        } catch (RuntimeException e) {
            throw new IOException("Invalid upgrade marker", e);
        }
    }

    private static boolean validPhase(SetupStep phase, String key) {
        return phase == SetupStep.CHECK_LOCATION || phase == SetupStep.BACKUP_DATABASE
            || key != null && (phase == SetupStep.MIGRATE_SCHEMA || phase == SetupStep.VERIFY_DATABASE
                || phase == SetupStep.REMOVE_BACKUP);
    }

    void save(Path path, Upgrade upgrade) throws IOException {
        LocalEnvironment.writeAtomically(path.resolve(MARKER_NAME), json.writeValueAsBytes(upgrade));
    }

    void finish(Path path) throws IOException {
        Files.delete(path.resolve(MARKER_NAME));
    }

    boolean authorized(Path path, Upgrade upgrade, WorkspaceDatabase.Inspection actual) throws IOException {
        if (!database.schemaVersion().equals(upgrade.to()) || actual == null || actual.version() == null
            || !hasDatabaseIdentity(path, upgrade)) {
            return false;
        }
        MigrationVersion version = MigrationVersion.fromVersion(actual.version());
        MigrationVersion from = MigrationVersion.fromVersion(upgrade.from());
        MigrationVersion to = MigrationVersion.fromVersion(upgrade.to());
        if (from.compareTo(to) >= 0 || version.compareTo(from) < 0 || version.compareTo(to) > 0) {
            return false;
        }
        return switch (upgrade.phase()) {
            case CHECK_LOCATION, BACKUP_DATABASE -> version.equals(from);
            case MIGRATE_SCHEMA -> true;
            case VERIFY_DATABASE, REMOVE_BACKUP -> version.equals(to);
            default -> false;
        };
    }

    boolean hasDatabaseIdentity(Path path, Upgrade upgrade) {
        try {
            return path.toString().equals(upgrade.location()) && path.equals(path.toRealPath())
                && fileKey(path.resolve(WorkspaceDatabase.DATABASE_NAME)).equals(upgrade.databaseKey());
        } catch (IOException e) {
            return false;
        }
    }

    Upgrade reserveBackup(Path path, Upgrade upgrade) throws IOException {
        if (upgrade.backupKey() != null) {
            return upgrade;
        }
        FileAttribute<Set<PosixFilePermission>> permissions =
            PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------"));
        Upgrade candidate = upgrade;
        try {
            Files.createFile(candidate.backup(), permissions);
        } catch (FileAlreadyExistsException unverifiedFile) {
            // 占位文件可能先于其身份标记落盘，接续时保留该文件并改用新路径。
            candidate = upgrade.renewBackupId();
            save(path, candidate);
            Files.createFile(candidate.backup(), permissions);
        }
        Upgrade reserved = candidate.advance(SetupStep.BACKUP_DATABASE, fileKey(candidate.backup()));
        save(path, reserved);
        return reserved;
    }

    void createBackup(Path file, Upgrade upgrade) throws IOException, SQLException {
        if (!ownedBackup(upgrade)) {
            throw new IOException("The reserved upgrade backup is missing");
        }
        Path backup = upgrade.backup();
        if (usableBackup(upgrade)) {
            return;
        }
        // 只允许重写本次仍处于备份阶段的预留文件，保留已验证的副本。
        try (FileChannel output = FileChannel.open(backup, StandardOpenOption.WRITE,
            StandardOpenOption.TRUNCATE_EXISTING, LinkOption.NOFOLLOW_LINKS)) {
            output.force(true);
        }
        database.backup(file, backup);
        verifyBackup(upgrade);
        try (FileChannel output = FileChannel.open(backup, StandardOpenOption.WRITE, LinkOption.NOFOLLOW_LINKS)) {
            output.force(true);
        }
    }

    void verifyBackup(Upgrade upgrade) throws IOException, SQLException {
        if (!ownedBackup(upgrade) || !usableBackup(upgrade)) {
            throw new SQLException("The upgrade backup does not match the confirmed source");
        }
    }

    private boolean usableBackup(Upgrade upgrade) {
        try {
            WorkspaceDatabase.Inspection backup = database.inspect(upgrade.backup());
            if (backup == null || !upgrade.from().equals(backup.version())) {
                return false;
            }
            database.verifyIntegrity(upgrade.backup());
            return true;
        } catch (SQLException e) {
            return false;
        }
    }

    void removeBackup(Upgrade upgrade) throws IOException {
        if (ownedBackup(upgrade)) {
            Files.deleteIfExists(upgrade.backup());
        }
    }

    private static boolean ownedBackup(Upgrade upgrade) throws IOException {
        Path backup = upgrade.backup();
        if (Files.notExists(backup, LinkOption.NOFOLLOW_LINKS)) {
            return false;
        }
        if (upgrade.backupKey() == null || !upgrade.backupKey().equals(fileKey(backup))) {
            throw new IOException("The upgrade backup path has changed");
        }
        return true;
    }

    static String fileKey(Path path) throws IOException {
        BasicFileAttributes attributes =
            Files.readAttributes(path, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
        if (!attributes.isRegularFile() || attributes.fileKey() == null) {
            throw new IOException("Cannot identify the planning space file");
        }
        return attributes.fileKey().toString();
    }
}
