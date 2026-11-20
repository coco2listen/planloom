package com.planloom.dayplan.model.vo;

import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.model.enums.PlanVersionChangeKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 正式计划项在相邻版本间的时段差异及当前标题。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PlanVersionChangeVO(
    @Valid TimeRange after,
    @Valid TimeRange before,
    @NotNull Boolean inCurrentPlan,
    @NotNull @Valid PlanVersionChangeKind kind,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
    @NotNull String title) {
}
