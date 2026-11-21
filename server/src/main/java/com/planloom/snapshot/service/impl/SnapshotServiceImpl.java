package com.planloom.snapshot.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.setup.model.enums.LocalPath;
import com.planloom.setup.model.vo.PlanningSpaceVO;
import com.planloom.setup.service.SetupService;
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
import java.nio.file.AccessDeniedException;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 串行生成和发布 HTML 快照，并读取其真实文件状态。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
public class SnapshotServiceImpl implements SnapshotService {
    /** 规划空间中的唯一受管快照文件。 */
    private static final String FILE = "snapshot/planloom-snapshot.html";
    private static final long ROW_ID = 1L;
    private static final long WAIT_SECONDS = 5;

    private final SnapshotStateMapper state;
    private final SnapshotContentService contents;
    private final SetupService setup;
    private final Clock clock;
    private final ReentrantLock generation = new ReentrantLock(true);

    @Override
    public SnapshotStatusVO status() {
        return status(setup.planningSpace());
    }

    @Override
    public SnapshotStatusVO generate() {
        PlanningSpaceVO space = setup.planningSpace();
        try {
            if (!generation.tryLock(WAIT_SECONDS, TimeUnit.SECONDS)) {
                throw inProgress();
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw inProgress();
        }

        try {
            Instant now = clock.instant();
            Content content;
            try {
                content = contents.read(now);
            } catch (RuntimeException failure) {
                throw generationFailed(SnapshotFailureCode.DATA_READ_FAILED, space, now);
            }
            try {
                publish(Path.of(space.location().path()).resolve(FILE), content);
                state.update(null, Wrappers.<SnapshotState>lambdaUpdate().eq(SnapshotState::getId, ROW_ID)
                    .set(SnapshotState::getLastSuccessAt, now.toEpochMilli())
                    .set(SnapshotState::getUpdatedAt, now.toEpochMilli()));
            } catch (AtomicMoveNotSupportedException failure) {
                throw generationFailed(SnapshotFailureCode.ATOMIC_REPLACE_UNSUPPORTED, space, now);
            } catch (AccessDeniedException failure) {
                throw generationFailed(SnapshotFailureCode.PERMISSION_DENIED, space, now);
            } catch (IOException failure) {
                throw generationFailed(SnapshotFailureCode.IO_ERROR, space, now);
            }
        } finally {
            generation.unlock();
        }
        return status(space);
    }

    private static void publish(Path destination, Content content) throws IOException {
        Path directory = destination.getParent();
        Files.createDirectories(directory);
        if (!Files.isDirectory(directory, LinkOption.NOFOLLOW_LINKS)) {
            throw new AccessDeniedException(directory.toString());
        }
        Path pending = Files.createTempFile(directory, ".planloom-snapshot-", ".html.tmp",
            PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
        try {
            Files.writeString(pending, SnapshotDocument.render(content));
            Files.move(pending, destination, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(pending);
        }
    }

    private BusinessException generationFailed(SnapshotFailureCode code, PlanningSpaceVO space, Instant now) {
        try {
            state.update(null, Wrappers.<SnapshotState>lambdaUpdate().eq(SnapshotState::getId, ROW_ID)
                .set(SnapshotState::getLastFailureAt, now.toEpochMilli())
                .set(SnapshotState::getLastFailureCode, code.name())
                .set(SnapshotState::getLastFailureDetail, null)
                .set(SnapshotState::getUpdatedAt, now.toEpochMilli()));
            SnapshotStatusVO latest = status(space);
            return new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.SNAPSHOT_GENERATION_FAILED,
                "未能生成 HTML 快照", problem -> problem.setSnapshotFailure(
                    new SnapshotGenerationFailureVO(code, null, latest.fileState(), latest.residue())));
        } catch (RuntimeException statusUnavailable) {
            return new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.SNAPSHOT_GENERATION_FAILED,
                "未能生成 HTML 快照，文件状态尚未确认", problem -> problem.setSnapshotFailure(
                    new SnapshotGenerationFailureVO(code, null, SnapshotFileState.STALE, null)));
        }
    }

    private SnapshotStatusVO status(PlanningSpaceVO space) {
        SnapshotState row = state.selectById(ROW_ID);
        LocalPath file = new LocalPath(space.location().displayPath() + "/" + FILE,
            Path.of(space.location().path()).resolve(FILE).toString());
        List<SnapshotStaleCause> causes = new ArrayList<>(2);
        if (row.getStaleByDeletion())
            causes.add(SnapshotStaleCause.PERMANENT_DELETION);
        if (row.getStaleByNotesExcluded())
            causes.add(SnapshotStaleCause.NOTES_EXCLUDED);
        SnapshotFileState fileState = causes.isEmpty()
            ? Files.isRegularFile(Path.of(file.path()), LinkOption.NOFOLLOW_LINKS) ? SnapshotFileState.CURRENT
                : SnapshotFileState.NONE
            : row.getResidueAt() != null ? SnapshotFileState.RESIDUE
                : row.getOldFileRemovedAt() != null ? SnapshotFileState.REMOVED : SnapshotFileState.STALE;
        SnapshotFailureVO failure = row.getLastFailureAt() == null ? null
            : new SnapshotFailureVO(at(row.getLastFailureAt()), row.getLastFailureCode(), row.getLastFailureDetail());
        SnapshotResidueVO residue = fileState == SnapshotFileState.RESIDUE
            ? new SnapshotResidueVO(at(row.getResidueAt()), causes, file) : null;
        return new SnapshotStatusVO(file, row.getIncludeNotes(), row.getVersion(), fileState,
            at(row.getLastSuccessAt()),
            failure, at(row.getStaleSinceAt()), causes, residue, generation.isLocked(), space.cloudSync());
    }

    private static OffsetDateTime at(Long millis) {
        return millis == null ? null : Instant.ofEpochMilli(millis).atOffset(ZoneOffset.UTC);
    }

    private static BusinessException inProgress() {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.SNAPSHOT_GENERATION_IN_PROGRESS, "快照仍在生成");
    }
}
