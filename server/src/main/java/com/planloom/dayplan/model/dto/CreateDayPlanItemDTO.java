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

@Builder
@Jacksonized
public record CreateDayPlanItemDTO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    JsonNullable<@Size(max = 2000) String> aiReason,
    @NotNull @Valid PlanItemKind kind,
    @Valid ReviewRefDTO review,
    @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
    @NotNull @Valid TimeRangeDTO timeRange,
    PlanWorkIntent workIntent) {
    public CreateDayPlanItemDTO {
        aiReason = aiReason == null ? JsonNullable.undefined() : aiReason;
    }
}
