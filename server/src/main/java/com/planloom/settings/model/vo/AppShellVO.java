package com.planloom.settings.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

/**
 * Web 应用外壳所需的初始化与待确认变更信息。
 *
 * @author silas
 * @since 2026-11-20
 */
public record AppShellVO(
    @Valid LocalDate currentBusinessDate,
    @NotNull Boolean initialized,
    @NotNull @Min(0) Integer pendingGoalChangeCount,
    @NotNull @Min(0) Integer pendingRuleChangeCount,
    @NotNull @Min(0) Integer pendingTaskChangeCount) {
}
