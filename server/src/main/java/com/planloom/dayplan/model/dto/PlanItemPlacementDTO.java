package com.planloom.dayplan.model.dto;

import com.planloom.common.model.dto.TimeRangeDTO;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.repetition.model.dto.ReviewRefDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * 把一个计划项排入现有正式计划的参数。
 *
 * @author silas
 * @since 2026-12-03
 */
public record PlanItemPlacementDTO(
    @NotNull PlanItemKind kind,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
    @Valid ReviewRefDTO review,
    @NotNull @Valid TimeRangeDTO timeRange,
    @Size(max = 2000) String aiReason) {
}
