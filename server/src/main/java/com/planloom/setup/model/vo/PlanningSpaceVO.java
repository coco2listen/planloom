package com.planloom.setup.model.vo;

import com.planloom.setup.model.enums.LocalPath;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 已连接规划空间及其文件位置。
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
    @NotNull String name) {
}
