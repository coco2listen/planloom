package com.planloom.snapshot.model.vo;

import com.planloom.setup.model.enums.LocalPath;
import com.planloom.setup.model.vo.CloudSyncVO;
import com.planloom.snapshot.model.enums.SnapshotFileState;
import com.planloom.snapshot.model.enums.SnapshotStaleCause;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * HTML 快照设置、受控文件位置及已核实的最近生成结果。
 *
 * @author silas
 * @since 2026-11-21
 */
public record SnapshotStatusVO(LocalPath file, boolean includeNotes, long version, SnapshotFileState fileState,
    OffsetDateTime lastSuccessAt, SnapshotFailureVO lastFailure, OffsetDateTime staleSinceAt,
    List<SnapshotStaleCause> staleCauses, SnapshotResidueVO residue, boolean generationInProgress,
    CloudSyncVO cloudSync) {
}
