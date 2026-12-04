package com.planloom.dayplan.model.dto;

import com.planloom.common.model.dto.TimeRangeDTO;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.dayplan.model.enums.PlanWorkIntent;
import com.planloom.repetition.model.dto.ReviewRefDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * 排入正式计划的计划项及其安排理由。
 *
 * @author silas
 * @since 2026-12-03
 */
@Builder
@Jacksonized
public record CreateDayPlanItemDTO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    JsonNullable<@Size(max = 2000) String> aiReason,
    @NotNull @Valid PlanItemKind kind,
    @Valid ReviewRefDTO review,
    @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
    @NotNull @Valid TimeRangeDTO timeRange,
    PlanWorkIntent workIntent,
    @Valid DelayedRestDTO confirmedDelayedRest) {
    public CreateDayPlanItemDTO {
        aiReason = aiReason == null ? JsonNullable.undefined() : aiReason;
    }
}
