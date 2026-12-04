package com.planloom.setup.service.impl;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.config.LocalEnvironment;
import com.planloom.config.LocalEnvironment.Relocation;
import com.planloom.config.LocalEnvironment.Settings;
import com.planloom.config.WorkspaceDataSource;
import com.planloom.setup.model.dto.RelocationDTO;
import com.planloom.setup.model.enums.CloudSyncProvider;
import com.planloom.setup.model.enums.CloudSyncState;
import com.planloom.setup.model.enums.LocalPath;
import com.planloom.setup.model.enums.PlanningSpaceStatus;
import com.planloom.setup.model.enums.RelocationMode;
import com.planloom.setup.model.enums.SchemaCompatibility;
import com.planloom.setup.model.vo.CloudSyncVO;
import com.planloom.setup.model.vo.PendingRelocationVO;
import com.planloom.setup.model.vo.PlanningSpaceVO;
import com.planloom.setup.service.PlanningSpaceService;
import com.planloom.setup.service.impl.WorkspaceUpgrade.Staging;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 在 Web 服务开始接收请求前启用规划空间，提供不依赖数据库的设置。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class PlanningSpaceServiceImpl implements PlanningSpaceService, SmartInitializingSingleton {
    private static final Path USER_HOME = Path.of(System.getProperty("user.home"));
    private static final Path ICLOUD_DRIVE = USER_HOME.resolve("Library/Mobile Documents");
    private static final Path DESKTOP = USER_HOME.resolve("Desktop");
    private static final Path DOCUMENTS = USER_HOME.resolve("Documents");

    private final LocalEnvironment environment;
    private final WorkspaceDataSource workspaceDataSource;
    private final WorkspaceDatabase database;
    private final WorkspaceUpgrade upgrades;
    private final WorkspaceRelocation relocations;
    private final Clock clock;

    private String reason;
    private Path backupPath;
    private Path upgradeResidue;
    private String relocationReceiptFailure;
    private String relocationReceiptTargetPath;

    @Override
    public void afterSingletonsInstantiated() {
        Instant now = clock.instant();
        try {
            Path configured = configuredPath().normalize();
            rememberLocation(configured);
            try {
                rememberLocation(WorkspaceFiles.physicalPath(configured));
            } catch (IOException failure) {
                log.warn("无法解析当前规划空间完整路径", failure);
            }
            try {
                relocations.apply(now);
            } catch (IOException failure) {
                relocationReceiptFailure = "无法保存搬迁结果，继续使用当前规划空间";
                Relocation pending = environment.settings().pendingRelocation();
                relocationReceiptTargetPath = pending == null ? null : pending.directory();
                log.warn("无法保存规划空间搬迁结果", failure);
            }
            if (environment.settings().cleanup() != null) {
                String target = environment.settings().workspace();
                try {
                    relocations.restoreIfTargetWasReplaced();
                } catch (IOException failure) {
                    reason = failure.getMessage();
                    relocationReceiptFailure = reason;
                    relocationReceiptTargetPath = target;
                    throw failure;
                }
            }
            prepare(configuredPath(), now);
        } catch (SQLException | IOException | RuntimeException failure) {
            database.disengage();
            log.warn("规划空间不可用", failure);
            if (reason == null) {
                reason = "无法读取或写入规划空间；请检查目录及数据库权限";
            }
            return;
        }

        if (workspaceDataSource.available()) {
            try {
                relocations.finishCleanup();
            } catch (IOException failure) {
                log.warn("无法记录规划空间搬迁清理结果", failure);
                if (!relocations.publishedTargetAvailable()) {
                    database.disengage();
                    String target = environment.settings().workspace();
                    try {
                        relocations.restoreIfTargetWasReplaced();
                        prepare(configuredPath(), now);
                    } catch (SQLException | IOException | RuntimeException restoreFailure) {
                        reason = "搬迁目标已丢失或更换，原规划空间不可用";
                        relocationReceiptFailure = reason;
                        relocationReceiptTargetPath = target;
                        log.warn("无法恢复原规划空间", restoreFailure);
                    }
                }
            }
        }
    }

    private void rememberLocation(Path directory) throws IOException {
        Settings settings = environment.settings();
        if (!directory.toString().equals(settings.workspace())) {
            environment.save(new Settings(settings.port(), directory.toString(), settings.pendingRelocation(),
                settings.cleanup(), settings.relocationFailure(), settings.relocationFailureTargetPath(),
                settings.residualPath()));
        }
    }

    private Path configuredPath() {
        String configured = environment.settings().workspace();
        if (configured != null) {
            return Path.of(configured);
        }
        return (environment.isolated() ? environment.home() : USER_HOME).resolve("Planloom");
    }

    private void prepare(Path workspace, Instant now) throws IOException, SQLException {
        WorkspaceFiles.createDirectories(workspace);
        Path file = workspace.resolve(WorkspaceDatabase.DATABASE_NAME);
        Staging staging = upgrades.pending(workspace);
        if (Files.notExists(file, LinkOption.NOFOLLOW_LINKS)) {
            if (environment.settings().cleanup() != null) {
                throw new IOException("搬迁目标尚待确认，暂不自动建库");
            }
            try (Stream<Path> entries = Files.list(workspace)) {
                if (entries.anyMatch(entry -> staging == null || !entry.equals(staging.directory()))) {
                    reason = "目录非空且不是规划空间";
                    return;
                }
            }
            upgrades.provision(workspace, file, staging, now);
        } else {
            SchemaCompatibility status = database.inspect(file);
            if (status == SchemaCompatibility.NEWER_THAN_APP) {
                reason = "规划空间数据库版本高于当前应用支持的版本";
                return;
            }
            if (status == SchemaCompatibility.UNREADABLE) {
                reason = "无法读取规划空间数据库或验证其结构";
                return;
            }
            if (status == SchemaCompatibility.LEGACY_WEEK_TEMPLATE) {
                reason = WorkspaceDatabase.LEGACY_WEEK_TEMPLATE_REASON;
                return;
            }
            if (status == SchemaCompatibility.UPGRADE_REQUIRED) {
                try {
                    upgrades.upgrade(workspace, file, staging, now);
                } catch (IOException | SQLException | RuntimeException failure) {
                    backupPath = upgrades.backupPath(upgrades.pending(workspace));
                    reason = "规划空间数据库升级失败";
                    throw failure;
                }
            }
        }
        database.enable(file, now);
        upgradeResidue = upgrades.finish(upgrades.pending(workspace));
    }

    @Override
    public synchronized PlanningSpaceVO planningSpace() {
        Path directory = configuredPath();
        Settings settings = environment.settings();
        boolean available = workspaceDataSource.available();
        Relocation pending = settings.pendingRelocation();
        PendingRelocationVO request = pending == null ? null
            : new PendingRelocationVO(pending.id(), pending.mode(), pending.directory(),
                pending.mode() == RelocationMode.NEW && pending.deleteOldDirectory());
        String detail = available ? null : reason == null ? "规划空间数据库不可用" : reason;
        return new PlanningSpaceVO(localPath(environment.home()), cloud(directory),
            localPath(directory.resolve(WorkspaceDatabase.DATABASE_NAME)), localPath(directory),
            localPath(environment.logDirectory()), directory.toString(),
            available ? PlanningSpaceStatus.AVAILABLE : PlanningSpaceStatus.UNAVAILABLE, detail,
            backupPath == null ? null : backupPath.toString(),
            upgradeResidue == null ? settings.residualPath() : upgradeResidue.toString(),
            relocationReceiptFailure == null ? settings.relocationFailure() : relocationReceiptFailure,
            relocationReceiptFailure == null ? settings.relocationFailureTargetPath() : relocationReceiptTargetPath,
            request);
    }

    @Override
    public synchronized PlanningSpaceVO scheduleRelocation(RelocationDTO request) {
        Path source = configuredPath();
        Path destination;
        Settings settings = environment.settings();
        boolean move = request.mode() == RelocationMode.MOVE;
        boolean deleteOld = !move && request.deleteOldDirectory();
        String key = null;
        String databaseKey = null;
        try {
            if (settings.pendingRelocation() != null) {
                throw new IOException("请先取消已安排的更换");
            }
            destination = WorkspaceFiles.physicalPath(requestPath(request.directory()));
            relocations.validateTarget(source, destination);
            if (deleteOld && !source.toString().equals(request.confirmation())) {
                throw new IOException("请完整输入将永久删除的当前规划空间路径");
            }
            if (move) {
                try {
                    databaseKey = WorkspaceFiles.databaseIdentity(source.resolve(WorkspaceDatabase.DATABASE_NAME));
                } catch (IOException failure) {
                    log.warn("安排规划空间搬迁时无法核实源数据库身份，原因={}", failure.getClass().getSimpleName());
                    throw new IOException("无法核实当前规划空间的数据库。请检查原位置的数据库文件是否存在且可读，再重试。", failure);
                }
            }
            if (move || deleteOld) {
                if (!workspaceDataSource.available()) {
                    throw new IOException(move ? "当前规划空间不可用，请选择新建空规划空间" : "无法确认原位置是规划空间，请保留原目录");
                }
                key = relocations.checkDelete(source);
            }
        } catch (IOException | InvalidPathException failure) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.PLANNING_SPACE_LOCATION_INVALID,
                failure.getMessage());
        }

        persistPending(settings, new Relocation(UUID.randomUUID(), request.mode(), destination.toString(),
            deleteOld, key, databaseKey, null));
        return planningSpace();
    }

    @Override
    public synchronized PlanningSpaceVO cancelRelocation(UUID relocationId) {
        Settings settings = environment.settings();
        requirePendingRelocation(settings.pendingRelocation(), relocationId);
        persistPending(settings, null);
        return planningSpace();
    }

    @Override
    public synchronized Runnable prepareRelocationRestart(UUID relocationId, Supplier<Runnable> prepare) {
        requirePendingRelocation(environment.settings().pendingRelocation(), relocationId);
        return prepare.get();
    }

    private static void requirePendingRelocation(Relocation current, UUID expected) {
        UUID actual = current == null ? null : current.id();
        if (expected != null && !expected.equals(actual)) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.PLANNING_SPACE_RELOCATION_CHANGED,
                "规划空间更换安排已变更，请核对当前安排。");
        }
    }

    private void persistPending(Settings settings, Relocation pending) {
        try {
            environment.save(new Settings(settings.port(), configuredPath().toString(), pending,
                settings.cleanup(), settings.relocationFailure(), settings.relocationFailureTargetPath(),
                settings.residualPath()));
            relocationReceiptFailure = null;
            relocationReceiptTargetPath = null;
        } catch (IOException failure) {
            log.warn("无法保存规划空间搬迁请求", failure);
            throw new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTERNAL_ERROR,
                "无法保存规划空间搬迁请求");
        }
    }

    private static Path requestPath(String input) throws IOException {
        Path path = input.startsWith("~/") ? USER_HOME.resolve(input.substring(2)) : Path.of(input);
        if (!path.isAbsolute()) {
            throw new IOException("请输入绝对路径或以 ~/ 开头的位置");
        }
        return path.normalize();
    }

    private static LocalPath localPath(Path path) {
        String display = path.startsWith(USER_HOME)
            ? "~" + (USER_HOME.equals(path) ? "" : "/" + USER_HOME.relativize(path)) : path.toString();
        return new LocalPath(display, path.toString());
    }

    private static CloudSyncVO cloud(Path path) {
        if (path.startsWith(ICLOUD_DRIVE)) {
            return new CloudSyncVO(CloudSyncProvider.ICLOUD_DRIVE, CloudSyncState.SYNCED);
        }
        Path storage = USER_HOME.resolve("Library/CloudStorage");
        if (path.startsWith(storage) && !path.equals(storage)) {
            String name = storage.relativize(path).getName(0).toString().toLowerCase(Locale.ROOT);
            CloudSyncProvider provider = switch (name.split("-")[0]) {
                case "dropbox" -> CloudSyncProvider.DROPBOX;
                case "onedrive" -> CloudSyncProvider.ONEDRIVE;
                case "googledrive" -> CloudSyncProvider.GOOGLE_DRIVE;
                case "box" -> CloudSyncProvider.BOX;
                default -> CloudSyncProvider.OTHER;
            };
            return new CloudSyncVO(provider, CloudSyncState.SYNCED);
        }
        if (path.startsWith(DESKTOP) || path.startsWith(DOCUMENTS)) {
            return new CloudSyncVO(CloudSyncProvider.ICLOUD_DRIVE, CloudSyncState.POSSIBLY_SYNCED);
        }
        return new CloudSyncVO(null, CloudSyncState.NONE);
    }
}
