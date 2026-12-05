package com.planloom.dayplan.model.dto;

import com.planloom.common.model.dto.TimeRangeDTO;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.repetition.model.dto.ReviewRefDTO;
import jakarta.validation.Valid;
import com.planloom.dayplan.model.enums.PlanWorkIntent;
import jakarta.validation.constraints.Size;
import org.openapitools.jackson.nullable.JsonNullable;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 在已有正式计划中新增计划项的请求。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record CreatePlanItemDTO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    JsonNullable<@Size(max = 2000) String> aiReason,
    @NotNull @Valid PlanItemKind kind,
    @Valid ReviewRefDTO review,
    @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
    @NotNull @Valid TimeRangeDTO timeRange,
    PlanWorkIntent workIntent) {
}
