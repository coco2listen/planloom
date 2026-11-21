package com.planloom.snapshot.model.vo;

import com.planloom.snapshot.model.enums.SnapshotFailureCode;
import com.planloom.snapshot.model.enums.SnapshotFileState;

/**
 * 单次请求失败后实际核实的文件状态。
 *
 * @author silas
 * @since 2026-11-21
 */
public record SnapshotGenerationFailureVO(SnapshotFailureCode code, String detail, SnapshotFileState fileState,
    SnapshotResidueVO residue) {
}
