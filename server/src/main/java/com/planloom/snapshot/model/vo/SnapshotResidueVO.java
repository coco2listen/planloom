package com.planloom.snapshot.model.vo;

import com.planloom.setup.model.enums.LocalPath;
import com.planloom.snapshot.model.enums.SnapshotStaleCause;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 应用管理的失效快照仍留在文件系统时可公开显示的文件位置与原因。
 *
 * @author silas
 * @since 2026-11-21
 */
public record SnapshotResidueVO(OffsetDateTime detectedAt, List<SnapshotStaleCause> causes, LocalPath file) {
}
