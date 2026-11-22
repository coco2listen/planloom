package com.planloom.snapshot.service.impl;

import static com.planloom.snapshot.service.impl.SnapshotStateServiceImpl.ROW_ID;

import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.config.LocalEnvironment;
import com.planloom.setup.model.enums.LocalPath;
import com.planloom.setup.model.vo.PlanningSpaceVO;
import com.planloom.setup.service.PlanningSpaceService;
import com.planloom.snapshot.mapper.SnapshotStateMapper;
import com.planloom.snapshot.model.entity.SnapshotState;
import com.planloom.snapshot.model.enums.SnapshotFailureCode;
import com.planloom.snapshot.model.enums.SnapshotFileState;
import com.planloom.snapshot.model.enums.SnapshotStaleCause;
import com.planloom.snapshot.model.vo.SnapshotFailureVO;
import com.planloom.snapshot.model.vo.SnapshotGenerationFailureVO;
import com.planloom.snapshot.model.vo.SnapshotResidueVO;
import com.planloom.snapshot.model.vo.SnapshotStatusVO;
import com.planloom.snapshot.service.SnapshotContentService;
import com.planloom.snapshot.service.SnapshotContentService.Content;
import com.planloom.snapshot.service.SnapshotService;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.AccessDeniedException;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.FileSystemException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.DirectoryStream;
import java.nio.file.attribute.PosixFilePermissions;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.locks.ReentrantLock;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

/**
 * 在一致读取后生成快照，并在 SQLite 写事务内核对依据和发布。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class SnapshotServiceImpl implements SnapshotService {
    /** 规划空间中的唯一受管快照文件。 */
    private static final String FILE = "snapshot/planloom-snapshot.html";
    private static final String PENDING_PREFIX = ".planloom-snapshot-";
    private static final String PENDING_SUFFIX = ".html.tmp";
    private static final Pattern PENDING_NAME = Pattern.compile("\\.planloom-snapshot-[0-9]{1,20}\\.html\\.tmp");
    private static final long WAIT_SECONDS = 5;

    private final SnapshotStateMapper state;
    private final SnapshotContentService contents;
    private final PlanningSpaceService spaces;
    private final PlatformTransactionManager transactions;
    private final Clock clock;
    private final LocalEnvironment local;
    private final ObjectMapper json;
    private final ReentrantLock generation = new ReentrantLock(true);

    @Override
    public SnapshotStatusVO status() {
        return status(spaces.planningSpace());
    }

    @Override
    public SnapshotStatusVO generate() {
        PlanningSpaceVO space = spaces.planningSpace();
        requireOutsideTransaction();
        try {
            if (!generation.tryLock(WAIT_SECONDS, TimeUnit.SECONDS)) {
                throw inProgress();
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw inProgress();
        }

        try {
            generateLocked(space);
        } finally {
            generation.unlock();
        }
        return status(space);
    }

    @Override
    public boolean refreshAfterCommit() {
        requireOutsideTransaction();
        return refresh(false);
    }

    @Override
    public boolean refreshOnStartup() {
        return refresh(true);
    }

    private boolean refresh(boolean recover) {
        generation.lock();
        try {
            PlanningSpaceVO space = spaces.planningSpace();
            if (recover) {
                cleanPending(destination(space).getParent());
            }
            generateLocked(space);
            return true;
        } catch (RuntimeException failure) {
            log.warn("未能刷新 HTML 快照");
            return false;
        } finally {
            generation.unlock();
        }
    }

    private void generateLocked(PlanningSpaceVO space) {
        Path destination = destination(space);
        while (true) {
            Content content;
            try {
                content = contents.read(clock.instant());
            } catch (RuntimeException failure) {
                throw generationFailed(SnapshotFailureCode.DATA_READ_FAILED, space, false);
            }

            Path pending = null;
            AtomicBoolean replaced = new AtomicBoolean();
            try {
                Path directory = destination.getParent();
                Files.createDirectories(directory);
                if (!Files.isDirectory(directory, LinkOption.NOFOLLOW_LINKS)) {
                    throw new AccessDeniedException(directory.toString());
                }
                pending = Files.createTempFile(directory, PENDING_PREFIX, PENDING_SUFFIX,
                    PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
                Files.writeString(pending, SnapshotDocument.render(content));

                if (publish(pending, destination, content.basis().getInvalidationSeq(), replaced)) {
                    rememberStatus(space);
                    return;
                }
            } catch (UncheckedIOException failure) {
                throw generationFailed(fileFailure(failure.getCause()), space, replaced.get());
            } catch (IOException failure) {
                throw generationFailed(fileFailure(failure), space, replaced.get());
            } catch (RuntimeException failure) {
                throw generationFailed(SnapshotFailureCode.IO_ERROR, space, replaced.get());
            } finally {
                if (pending != null) {
                    deletePending(pending);
                }
            }
        }
    }

    private boolean publish(Path pending, Path destination, long sequence, AtomicBoolean replaced) {
        // 默认写事务以 BEGIN IMMEDIATE 获取写锁，复核和替换之间不能提交失效标记。
        return Boolean.TRUE.equals(new TransactionTemplate(transactions).execute(status -> {
            SnapshotState latest = state.selectById(ROW_ID);
            if (latest.getInvalidationSeq() != sequence) {
                return false;
            }

            replace(pending, destination);
            replaced.set(true);
            completePublication(sequence, clock.millis());
            return true;
        }));
    }

    private static void replace(Path pending, Path destination) {
        try {
            Files.move(pending, destination, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException failure) {
            throw new UncheckedIOException(failure);
        }
    }

    private void completePublication(long sequence, long millis) {
        int rows = state.update(null, Wrappers.<SnapshotState>update().eq("id", ROW_ID).eq("invalidation_seq", sequence)
            .set("last_success_at", millis).set("updated_at", millis)
            .set("stale_since_at", null).set("stale_by_deletion", false).set("stale_by_notes_excluded", false)
            .set("old_file_removed_at", null).set("residue_at", null));
        if (rows != 1) {
            throw new IllegalStateException("Snapshot publication lost its invalidation basis");
        }
    }

    private BusinessException generationFailed(SnapshotFailureCode code, PlanningSpaceVO space, boolean replaced) {
        SnapshotStatusVO latest;
        try {
            long millis = clock.millis();
            SnapshotState beforeCleanup = state.selectById(ROW_ID);
            UpdateWrapper<SnapshotState> update = Wrappers.<SnapshotState>update().eq("id", ROW_ID)
                .set("last_failure_at", millis).set("last_failure_code", code.name())
                .set("last_failure_detail", null).set("updated_at", millis);
            if (beforeCleanup.getStaleSinceAt() != null) {
                if (replaced) {
                    // 文件已经替换而提交未获确认，前次移除结果已失去依据。
                    update.set("old_file_removed_at", null).set("residue_at", null);
                } else {
                    // 生成锁阻止其他生成在此期间写入文件。新失效原因可照常提交。
                    boolean removed = removeStaleFile(destination(space));
                    update.set("old_file_removed_at", removed ? millis : null)
                        .set("residue_at", removed ? null : millis);
                }
            }
            new TransactionTemplate(transactions).executeWithoutResult(transaction -> state.update(null, update));
            latest = status(space);
            rememberStatus(latest);
        } catch (RuntimeException statusUnavailable) {
            return failure(code, SnapshotFileState.STALE, null);
        }
        return failure(code, latest.fileState(), latest.residue());
    }

    private void rememberStatus(PlanningSpaceVO space) {
        try {
            rememberStatus(status(space));
        } catch (RuntimeException unavailable) {
            log.warn("无法读回本地快照状态供 CLI 使用");
        }
    }

    private void rememberStatus(SnapshotStatusVO observed) {
        try {
            LocalEnvironment.writeAtomically(local.home().resolve("runtime-snapshot-status.json"),
                json.writeValueAsBytes(new LocalSnapshotStatus(observed.file().path(), observed.lastSuccessAt(),
                    observed.lastFailure())));
        } catch (IOException | RuntimeException unavailable) {
            log.warn("无法保存本地快照状态供 CLI 使用");
        }
    }

    private record LocalSnapshotStatus(String path, OffsetDateTime lastSuccessAt, SnapshotFailureVO lastFailure) {
    }

    private static boolean removeStaleFile(Path destination) {
        try {
            Path directory = destination.getParent();
            if (Files.notExists(directory, LinkOption.NOFOLLOW_LINKS)) {
                return true;
            }
            if (Files.isDirectory(directory, LinkOption.NOFOLLOW_LINKS)) {
                if (Files.isRegularFile(destination, LinkOption.NOFOLLOW_LINKS)) {
                    Files.deleteIfExists(destination);
                    return true;
                }
                return Files.notExists(destination, LinkOption.NOFOLLOW_LINKS);
            }
        } catch (IOException failure) {
            // 文件存在但无法移除时，由调用方保留失效原因和残留。
        }
        return false;
    }

    private static void cleanPending(Path directory) {
        if (!Files.isDirectory(directory, LinkOption.NOFOLLOW_LINKS)) {
            return;
        }
        try (DirectoryStream<Path> candidates = Files.newDirectoryStream(directory,
            path -> PENDING_NAME.matcher(path.getFileName().toString()).matches())) {
            for (Path pending : candidates) {
                if (Files.isRegularFile(pending, LinkOption.NOFOLLOW_LINKS)) {
                    deletePending(pending);
                }
            }
        } catch (IOException failure) {
            log.warn("无法检查遗留的 HTML 快照临时文件");
        }
    }

    private static void deletePending(Path pending) {
        try {
            Files.deleteIfExists(pending);
        } catch (IOException failure) {
            log.warn("未能移除 HTML 快照临时文件");
        }
    }

    private SnapshotStatusVO status(PlanningSpaceVO space) {
        SnapshotState row = state.selectById(ROW_ID);
        Path path = destination(space);
        LocalPath file = new LocalPath(space.location().displayPath() + "/" + FILE, path.toString());
        List<SnapshotStaleCause> causes = new ArrayList<>(2);
        if (row.getStaleByDeletion()) {
            causes.add(SnapshotStaleCause.PERMANENT_DELETION);
        }
        if (row.getStaleByNotesExcluded()) {
            causes.add(SnapshotStaleCause.NOTES_EXCLUDED);
        }
        boolean directory = Files.isDirectory(path.getParent(), LinkOption.NOFOLLOW_LINKS);
        boolean absent = Files.notExists(path.getParent(), LinkOption.NOFOLLOW_LINKS)
            || directory && Files.notExists(path, LinkOption.NOFOLLOW_LINKS);
        SnapshotFileState fileState = fileState(row, directory && Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS),
            absent);
        SnapshotFailureVO failure = row.getLastFailureAt() == null ? null
            : new SnapshotFailureVO(at(row.getLastFailureAt()), row.getLastFailureCode(), row.getLastFailureDetail());
        SnapshotResidueVO residue = fileState == SnapshotFileState.RESIDUE
            ? new SnapshotResidueVO(at(row.getResidueAt()), causes, file) : null;
        return new SnapshotStatusVO(file, row.getIncludeNotes(), row.getVersion(), fileState,
            at(row.getLastSuccessAt()), failure, at(row.getStaleSinceAt()), causes, residue,
            generation.isLocked(), space.cloudSync());
    }

    private static SnapshotFileState fileState(SnapshotState row, boolean regular, boolean absent) {
        if (row.getStaleSinceAt() == null) {
            return regular ? SnapshotFileState.CURRENT : SnapshotFileState.NONE;
        }
        if (row.getResidueAt() != null && !absent) {
            return SnapshotFileState.RESIDUE;
        }
        if (row.getOldFileRemovedAt() != null && absent) {
            return SnapshotFileState.REMOVED;
        }
        return SnapshotFileState.STALE;
    }

    private static Path destination(PlanningSpaceVO space) {
        return Path.of(space.location().path()).resolve(FILE);
    }

    private static OffsetDateTime at(Long millis) {
        return millis == null ? null : Instant.ofEpochMilli(millis).atOffset(ZoneOffset.UTC);
    }

    private static SnapshotFailureCode fileFailure(IOException failure) {
        if (failure instanceof AtomicMoveNotSupportedException) {
            return SnapshotFailureCode.ATOMIC_REPLACE_UNSUPPORTED;
        }
        if (failure instanceof AccessDeniedException) {
            return SnapshotFailureCode.PERMISSION_DENIED;
        }
        if (failure instanceof FileSystemException filesystem
            && "No space left on device".equals(filesystem.getReason())) {
            return SnapshotFailureCode.DISK_FULL;
        }
        return SnapshotFailureCode.IO_ERROR;
    }

    private static BusinessException failure(SnapshotFailureCode code, SnapshotFileState fileState,
        SnapshotResidueVO residue) {
        String message = fileState == SnapshotFileState.STALE ? "未能生成 HTML 快照，文件状态尚未确认" : "未能生成 HTML 快照";
        return new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.SNAPSHOT_GENERATION_FAILED,
            message,
            problem -> problem.setSnapshotFailure(new SnapshotGenerationFailureVO(code, null, fileState, residue)));
    }

    private static BusinessException inProgress() {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.SNAPSHOT_GENERATION_IN_PROGRESS, "快照仍在生成");
    }

    private static void requireOutsideTransaction() {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Snapshot generation must run after the business transaction");
        }
    }
}
