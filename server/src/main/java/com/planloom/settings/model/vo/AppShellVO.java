package com.planloom.settings.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

/**
 * Web 应用顶栏所需的业务日期、待确认变更数和可选的计时修订标识。
 *
 * @author silas
 * @since 2026-11-20
 */
public record AppShellVO(
    @Valid LocalDate currentBusinessDate,
    @NotNull @Min(0) Integer pendingGoalChangeCount,
    @NotNull @Min(0) Integer pendingRuleChangeCount,
    @NotNull @Min(0) Integer pendingTaskChangeCount,
    String runningTimerRevision) {
}
