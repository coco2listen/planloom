package com.planloom.setup.service.impl;

import com.planloom.config.LocalEnvironment;
import com.planloom.config.LocalEnvironment.Cleanup;
import com.planloom.config.LocalEnvironment.Relocation;
import com.planloom.config.LocalEnvironment.Settings;
import com.planloom.setup.model.enums.RelocationMode;
import com.planloom.setup.model.enums.SchemaCompatibility;
import java.io.IOException;
import java.nio.file.DirectoryNotEmptyException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * 在启动时复制或新建规划空间，并持久化目录切换与删除结果。
 *
 * @author silas
 * @since 2026-11-21
 */
@Component
@RequiredArgsConstructor
@Slf4j
class WorkspaceRelocation {
    /** 受管的搬迁临时目录前缀。 */
    private static final String STAGE_PREFIX = ".planloom-relocation-";
    /** 搬迁数据库已完整发布但配置可能尚未切换的标记。 */
    private static final String MARKER = ".planloom-relocation";

    private final LocalEnvironment environment;
    private final WorkspaceDatabase database;

    void validateTarget(Path source, Path target) throws IOException {
        verifySeparation(source, target);
        if (!WorkspaceFiles.empty(target)) {
            throw new IOException("新位置必须为空或不存在");
        }
    }

    private void verifySeparation(Path source, Path target) throws IOException {
        boolean protectedHome = target.equals(Path.of(System.getProperty("user.home")));
        boolean separate = !WorkspaceFiles.overlaps(source, target);
        if (protectedHome || !separate || overlapsApplication(target)) {
            throw new IOException("新位置必须与当前规划空间、应用目录和日志目录分开");
        }
    }

    String checkDelete(Path source) throws IOException {
        Path userHome = Path.of(System.getProperty("user.home")).toRealPath();
        if (userHome.startsWith(source) || overlapsApplication(source) || !source.equals(source.toRealPath())) {
            throw new IOException("当前规划空间目录不可安全删除");
        }
        return WorkspaceFiles.identity(source);
    }

    private boolean overlapsApplication(Path path) {
        Path application = environment.home();
        boolean affectsApplication = application.startsWith(path)
            || !environment.isolated() && path.startsWith(application);
        return affectsApplication || WorkspaceFiles.overlaps(environment.logDirectory(), path);
    }

    void apply(Instant now) throws IOException {
        Settings settings = environment.settings();
        Relocation request = settings.pendingRelocation();
        if (request == null) {
            return;
        }
        Path source = Path.of(settings.workspace());
        Path target = Path.of(request.directory());
        Path staging = target.resolveSibling(STAGE_PREFIX + request.id());
        boolean published = false;
        try {
            verifySeparation(source, target);
            boolean verifySource = request.mode() == RelocationMode.MOVE || request.deleteOldDirectory();
            if (verifySource && !Objects.equals(request.sourceKey(), checkDelete(source))) {
                throw new IOException("当前规划空间目录已更换");
            }
            published = marked(target, request.id());
            if (!published) {
                if (!target.equals(WorkspaceFiles.physicalPath(target)) || !WorkspaceFiles.empty(target)) {
                    throw new IOException("新位置不再为空或已更换");
                }
                if (request.mode() == RelocationMode.MOVE) {
                    request = recordMoveSource(settings, source, request);
                }
                populate(source, staging, request, now);
                Files.move(staging, target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
                published = true;
            }
            Path candidate = target.resolve(WorkspaceDatabase.DATABASE_NAME);
            database.verifyUpgrade(candidate);
            database.enable(candidate, now);
            database.disengage();
            Cleanup cleanup = new Cleanup(request.id(), source.toString(), originalDirectoryKey(source, request),
                request.mode() == RelocationMode.NEW && request.deleteOldDirectory(), WorkspaceFiles.identity(target),
                WorkspaceFiles.databaseIdentity(candidate), request.mode(), request.sourceDatabaseVersion());
            environment.save(new Settings(settings.port(), target.toString(), null, cleanup, null,
                null, settings.residualPath()));
        } catch (IOException | SQLException | RuntimeException failure) {
            database.disengage();
            log.warn("规划空间搬迁失败", failure);
            String residue = clearFailedCopy(staging, target, request.id(), published);
            String detail = failure instanceof IOException ? failure.getMessage() : "复制或校验新规划空间失败";
            environment.save(new Settings(settings.port(), settings.workspace(), null, null, detail,
                target.toString(), residue == null ? settings.residualPath() : residue));
        }
    }

    private Relocation recordMoveSource(Settings settings, Path source, Relocation request) throws IOException {
        Path file = source.resolve(WorkspaceDatabase.DATABASE_NAME);
        String databaseKey = WorkspaceFiles.databaseIdentity(file);
        if (request.sourceDatabaseKey() != null && !request.sourceDatabaseKey().equals(databaseKey)) {
            throw new IOException("当前规划空间数据库已更换");
        }
        // 复制前记录原库和 WAL 的状态，重启恢复时用它判断原库是否仍可清理。
        Relocation verified = new Relocation(request.id(), request.mode(), request.directory(), false,
            request.sourceKey(), databaseKey, WorkspaceFiles.databaseVersion(file));
        environment.save(new Settings(settings.port(), settings.workspace(), verified, settings.cleanup(),
            settings.relocationFailure(), settings.relocationFailureTargetPath(), settings.residualPath()));
        return verified;
    }

    private static String originalDirectoryKey(Path source, Relocation request) {
        if (request.sourceKey() != null) {
            return request.sourceKey();
        }
        try {
            return WorkspaceFiles.identity(source);
        } catch (IOException ignored) {
            return null;
        }
    }

    void restoreIfTargetWasReplaced() throws IOException {
        Settings settings = environment.settings();
        Cleanup cleanup = settings.cleanup();
        if (cleanup == null || matchesPublishedTarget(settings, cleanup)) {
            return;
        }
        Path old = Path.of(cleanup.directory());
        Path oldDatabase = old.resolve(WorkspaceDatabase.DATABASE_NAME);
        if (!Files.isDirectory(old, LinkOption.NOFOLLOW_LINKS) || cleanup.key() == null
            || !cleanup.key().equals(WorkspaceFiles.identity(old))) {
            throw new IOException("搬迁目标已丢失或更换，无法验证原规划空间");
        }
        SchemaCompatibility status = database.inspect(oldDatabase);
        if (status == SchemaCompatibility.UNREADABLE || status == SchemaCompatibility.NEWER_THAN_APP) {
            throw new IOException("搬迁目标已丢失或更换，原规划空间不可用");
        }
        // 保留用户放到目标位置的内容，也不执行曾安排的删除。
        environment.save(new Settings(settings.port(), old.toString(), null, null,
            "搬迁目标已丢失或更换，继续使用原规划空间", settings.workspace(), settings.residualPath()));
    }

    boolean publishedTargetAvailable() {
        Settings settings = environment.settings();
        Cleanup cleanup = settings.cleanup();
        return cleanup == null || matchesPublishedTarget(settings, cleanup);
    }

    private static boolean matchesPublishedTarget(Settings settings, Cleanup cleanup) {
        Path target = Path.of(settings.workspace());
        try {
            Path candidate = target.resolve(WorkspaceDatabase.DATABASE_NAME);
            return WorkspaceFiles.identity(target).equals(cleanup.targetKey())
                && WorkspaceFiles.databaseIdentity(candidate).equals(cleanup.targetDatabaseKey());
        } catch (IOException invalid) {
            return false;
        }
    }

    private void populate(Path source, Path staging, Relocation request, Instant now) throws SQLException, IOException {
        if (marked(staging, request.id()) || WorkspaceFiles.empty(staging)) {
            WorkspaceFiles.deleteTree(staging);
        }
        WorkspaceFiles.createDirectories(staging.getParent());
        WorkspaceFiles.createPrivateDirectory(staging);
        Files.writeString(staging.resolve(MARKER), request.id().toString(), StandardOpenOption.CREATE_NEW,
            StandardOpenOption.SYNC);
        Path candidate = staging.resolve(WorkspaceDatabase.DATABASE_NAME);
        if (request.mode() == RelocationMode.MOVE) {
            Path current = source.resolve(WorkspaceDatabase.DATABASE_NAME);
            if (!Objects.equals(WorkspaceFiles.identity(source), request.sourceKey())) {
                throw new IOException("当前规划空间目录已更换");
            }
            verifyMoveDatabase(current, request.sourceDatabaseVersion());
            database.backup(current, candidate);
            verifyMoveDatabase(current, request.sourceDatabaseVersion());
            SchemaCompatibility status = database.inspect(candidate);
            if (status == SchemaCompatibility.LEGACY_WEEK_TEMPLATE) {
                throw new IOException(WorkspaceDatabase.LEGACY_WEEK_TEMPLATE_REASON);
            }
            if (status == SchemaCompatibility.UPGRADE_REQUIRED) {
                database.upgrade(candidate);
            }
        } else {
            database.migrate(candidate);
        }
        database.enable(candidate, now);
        database.disengage();
        database.verifyUpgrade(candidate);
        database.checkpoint(candidate);
    }

    private String clearFailedCopy(Path staging, Path target, UUID id, boolean published) {
        Path directory = published ? target : staging;
        try {
            if (marked(directory, id)) {
                WorkspaceFiles.deleteTree(directory);
            }
            return null;
        } catch (IOException e) {
            log.warn("无法移除搬迁留下的暂存目录", e);
            return directory.toString();
        }
    }

    void finishCleanup() throws IOException {
        Settings settings = environment.settings();
        Cleanup cleanup = settings.cleanup();
        if (cleanup == null) {
            return;
        }
        if (!matchesPublishedTarget(settings, cleanup)) {
            throw new IOException("搬迁目标已丢失或更换，保留原规划空间");
        }
        Path target = Path.of(settings.workspace());
        String residue = settings.residualPath();
        try {
            if (marked(target, cleanup.id())) {
                Files.delete(target.resolve(MARKER));
            }
        } catch (IOException failure) {
            log.warn("无法移除规划空间搬迁标记", failure);
            residue = target.resolve(MARKER).toString();
        }
        boolean move = cleanup.mode() == RelocationMode.MOVE && cleanup.sourceDatabaseVersion() != null;
        boolean deleteTree = cleanup.mode() == RelocationMode.NEW && cleanup.deleteOldDirectory();
        // 旧清理回执无法区分 MOVE 与明确确认删除的 NEW，保守保留原目录。
        if (move || deleteTree) {
            Path old = Path.of(cleanup.directory());
            if (!matchesPublishedTarget(settings, cleanup)) {
                throw new IOException("搬迁目标已丢失或更换，保留原规划空间");
            }
            try {
                verifySeparation(old, target);
                if (!Files.notExists(old, LinkOption.NOFOLLOW_LINKS)) {
                    if (!Objects.equals(checkDelete(old), cleanup.key())) {
                        throw new IOException("目录已更换，未删除");
                    }
                    if (move) {
                        cleanMigratedDatabase(old, cleanup.sourceDatabaseVersion());
                    } else {
                        WorkspaceFiles.deleteOwnedTree(old, cleanup.key());
                    }
                }
            } catch (IOException failure) {
                log.warn("无法删除原规划空间目录", failure);
                residue = old.toString();
            }
        }
        environment.save(new Settings(settings.port(), settings.workspace(), null, null, null, null, residue));
    }

    private static void verifyMoveDatabase(Path file, String version) throws IOException {
        if (!Objects.equals(WorkspaceFiles.databaseVersion(file), version)) {
            throw new IOException("当前规划空间数据库已更换或修改");
        }
    }

    private static void cleanMigratedDatabase(Path directory, String version) throws IOException {
        Path oldDatabase = directory.resolve(WorkspaceDatabase.DATABASE_NAME);
        if (!Files.notExists(oldDatabase, LinkOption.NOFOLLOW_LINKS)) {
            verifyMoveDatabase(oldDatabase, version);
            Files.delete(oldDatabase);
        }
        try {
            Files.deleteIfExists(directory);
        } catch (DirectoryNotEmptyException userFiles) {
            // 搬迁只删除已复制的数据库。数据库之外的文件仍属于用户。
        }
    }

    private static boolean marked(Path directory, UUID id) throws IOException {
        Path marker = directory.resolve(MARKER);
        return Files.isDirectory(directory, LinkOption.NOFOLLOW_LINKS)
            && Files.isRegularFile(marker, LinkOption.NOFOLLOW_LINKS)
            && Files.readString(marker).equals(id.toString());
    }
}
