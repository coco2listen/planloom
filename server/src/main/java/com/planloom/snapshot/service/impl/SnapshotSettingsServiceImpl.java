package com.planloom.snapshot.service.impl;

import static com.planloom.snapshot.service.impl.SnapshotStateServiceImpl.ROW_ID;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.model.enums.LastChange;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldValue;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.VersionConflict;
import com.planloom.common.exception.VersionConflictField;
import com.planloom.snapshot.mapper.SnapshotStateMapper;
import com.planloom.snapshot.model.dto.UpdateSnapshotSettingsDTO;
import com.planloom.snapshot.model.entity.SnapshotState;
import com.planloom.snapshot.model.enums.SnapshotStaleCause;
import com.planloom.snapshot.service.SnapshotSettingsService;
import com.planloom.snapshot.service.SnapshotStateService;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 保存快照备注与反馈开关，提供设置冲突溯源及幂等。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
public class SnapshotSettingsServiceImpl implements SnapshotSettingsService {
    /** 快照设置写入的 operationId。 */
    private static final String UPDATE = "updateSnapshotSettings";

    /** 用于设置冲突溯源的内部实体类型。 */
    private static final String SNAPSHOT = "SNAPSHOT_STATE";

    /** 可修改及检查版本冲突的唯一字段。 */
    private static final String INCLUDE_NOTES = "includeNotes";

    private final SnapshotStateMapper settings;
    private final SnapshotStateService state;
    private final AuditService audit;
    private final Clock clock;

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public boolean updateSettings(String key, UpdateSnapshotSettingsDTO request) {
        if (audit.replay(key, UPDATE, false, request, null, ignored -> false) != null) {
            return false;
        }

        SnapshotState row = settings.selectById(ROW_ID);
        checkVersion(row, request);
        Instant now = clock.instant();
        long operation = audit.operation(UPDATE, false, now);
        boolean changed = !row.getIncludeNotes().equals(request.includeNotes());
        boolean refresh = changed && !request.includeNotes();
        if (changed) {
            long version = row.getVersion() + 1;
            settings.update(null, Wrappers.<SnapshotState>update().eq("id", ROW_ID)
                .set("include_notes", request.includeNotes())
                .set("version", version)
                .set("updated_at", now.toEpochMilli()));
            audit.revision(operation, SNAPSHOT, ROW_ID, version, INCLUDE_NOTES, row.getIncludeNotes(),
                request.includeNotes());
        }
        if (refresh) {
            state.markStale(SnapshotStaleCause.NOTES_EXCLUDED, now);
        }
        audit.record(key, UPDATE, false, request, null, 200, SNAPSHOT, ROW_ID, operation, now);
        return refresh;
    }

    private void checkVersion(SnapshotState row, UpdateSnapshotSettingsDTO request) {
        if (request.baseVersion() > row.getVersion()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "编辑版本无效");
        }
        if (request.baseVersion().equals(row.getVersion())) {
            return;
        }
        audit.source(SNAPSHOT, ROW_ID, INCLUDE_NOTES, request.baseVersion()).ifPresent(source -> {
            throw conflict(row, request, source);
        });
    }

    private static BusinessException conflict(SnapshotState row, UpdateSnapshotSettingsDTO request, LastChange source) {
        VersionConflictField field = new VersionConflictField(INCLUDE_NOTES, FieldValue.bool(row.getIncludeNotes()),
            JsonNullable.of(FieldValue.bool(request.includeNotes())), source);
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, "快照设置已有更新",
            problem -> problem.setVersionConflict(
                new VersionConflict(row.getVersion(), VersionConflict.OperationEnum.MODIFY, List.of(field))));
    }
}
