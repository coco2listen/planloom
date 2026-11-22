package com.planloom.setup.service.impl;

import com.planloom.config.LocalEnvironment;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.sql.SQLException;
import java.time.Instant;
import java.util.UUID;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * 将初始数据库或迁移成功的候选库原子发布到正式位置。
 *
 * @author silas
 * @since 2026-11-21
 */
@Component
@RequiredArgsConstructor
class WorkspaceUpgrade {
    /** 应用目录内的启动暂存记录。 */
    private static final String MARKER = "workspace-staging.json";
    /** 规划空间内的暂存目录前缀。 */
    private static final String PREFIX = ".planloom-workspace-";
    /** 经过完整性检查的升级备份文件。 */
    private static final String BACKUP = "backup.db";
    /** 尚未完成检查的备份文件。 */
    private static final String PARTIAL_BACKUP = "backup.partial";

    private final LocalEnvironment environment;
    private final JsonMapper json;
    private final WorkspaceDatabase database;

    /**
     * 标记受管目录，供进程在 SQLite 发布前后重启时复核和清理。
     *
     * @author silas
     * @since 2026-11-21
     */
    record Staging(String workspace, String workspaceKey, UUID id) {
        Path directory() {
            return Path.of(workspace).resolve(PREFIX + id);
        }
    }

    Staging pending(Path workspace) throws IOException {
        Path marker = environment.home().resolve(MARKER);
        if (Files.notExists(marker, LinkOption.NOFOLLOW_LINKS)) {
            return null;
        }
        Staging stage = json.readValue(Files.readAllBytes(marker), Staging.class);
        return workspace.toString().equals(stage.workspace()) && stage.id() != null
            && WorkspaceFiles.identity(workspace).equals(stage.workspaceKey()) ? stage : null;
    }

    private Staging begin(Path workspace, Staging pending) throws IOException {
        if (pending != null) {
            return pending;
        }
        Staging stage = new Staging(workspace.toString(), WorkspaceFiles.identity(workspace), UUID.randomUUID());
        LocalEnvironment.writeAtomically(environment.home().resolve(MARKER), json.writeValueAsBytes(stage));
        return stage;
    }

    Path backupPath(Staging stage) {
        if (stage == null || !Files.isDirectory(stage.directory(), LinkOption.NOFOLLOW_LINKS)) {
            return null;
        }
        Path backup = stage.directory().resolve(BACKUP);
        return Files.isRegularFile(backup, LinkOption.NOFOLLOW_LINKS) ? backup : null;
    }

    void provision(Path workspace, Path file, Staging pending, Instant now) throws IOException, SQLException {
        Staging stage = begin(workspace, pending);
        WorkspaceFiles.deleteTree(stage.directory());
        Path candidate = stageCandidate(stage);
        database.migrate(candidate);
        database.enable(candidate, now);
        database.disengage();
        database.verifyUpgrade(candidate);
        database.checkpoint(candidate);
        try (Stream<Path> entries = Files.list(workspace)) {
            if (entries.anyMatch(entry -> !entry.equals(stage.directory()))) {
                throw new IOException("建库期间目录已有其他文件");
            }
        }
        // 原子发布且拒绝覆盖并发放入的同名文件。
        Files.createLink(file, candidate);
    }

    void upgrade(Path workspace, Path source, Staging pending, Instant now) throws IOException, SQLException {
        Staging stage = begin(workspace, pending);
        Path candidate = stageCandidate(stage);
        Path unfinished = stage.directory().resolve(PARTIAL_BACKUP);
        Path backup = stage.directory().resolve(BACKUP);
        Files.deleteIfExists(unfinished);
        database.backup(source, unfinished);
        database.verifyIntegrity(unfinished);
        Files.move(unfinished, backup, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        WorkspaceFiles.deleteTree(candidate.getParent());
        WorkspaceFiles.createPrivateDirectory(candidate.getParent());
        Files.copy(backup, candidate);
        database.upgrade(candidate);
        database.enable(candidate, now);
        database.disengage();
        database.verifyUpgrade(candidate);
        database.checkpoint(candidate);
        // 旧库的 WAL 内容须先检查点，避免发布的新库打开旧库的 WAL。
        database.checkpoint(source);
        Files.move(candidate, source, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
    }

    private static Path stageCandidate(Staging stage) throws IOException {
        Path directory = stage.directory();
        if (Files.notExists(directory, LinkOption.NOFOLLOW_LINKS)) {
            WorkspaceFiles.createPrivateDirectory(directory);
        }
        if (!Files.isDirectory(directory, LinkOption.NOFOLLOW_LINKS)) {
            throw new IOException("规划空间暂存位置不可访问");
        }
        Path candidate = directory.resolve("candidate");
        WorkspaceFiles.createDirectories(candidate);
        if (!Files.isDirectory(candidate, LinkOption.NOFOLLOW_LINKS)) {
            throw new IOException("规划空间数据库暂存位置不可访问");
        }
        return candidate.resolve(WorkspaceDatabase.DATABASE_NAME);
    }

    Path finish(Staging stage) {
        if (stage == null) {
            return null;
        }
        try {
            WorkspaceFiles.deleteTree(stage.directory());
            Files.deleteIfExists(environment.home().resolve(MARKER));
            return null;
        } catch (IOException e) {
            Path backup = backupPath(stage);
            return backup == null ? stage.directory() : backup;
        }
    }
}
