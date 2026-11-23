package com.planloom.setup.model.vo;

import com.planloom.setup.model.enums.LocalPath;
import com.planloom.setup.model.enums.PlanningSpaceStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * 规划空间位置、可用状态与重启操作结果。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PlanningSpaceVO(
    @NotNull @Valid LocalPath appDirectory,
    @NotNull @Valid CloudSyncVO cloudSync,
    @NotNull @Valid LocalPath database,
    @NotNull @Valid LocalPath location,
    @NotNull @Valid LocalPath logDirectory,
    @NotBlank String directory,
    @NotNull PlanningSpaceStatus status,
    String reason,
    String backupPath,
    String residualPath,
    String relocationFailure,
    String relocationFailureTargetPath,
    @Valid PendingRelocationVO pendingRelocation) {
}
