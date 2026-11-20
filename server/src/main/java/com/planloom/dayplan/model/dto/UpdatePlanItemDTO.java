package com.planloom.dayplan.model.dto;

import com.planloom.common.model.dto.TimeRangeDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record UpdatePlanItemDTO(
    @NotNull @Min(0L) Long basePlanVersion,
    @NotNull @Valid TimeRangeDTO timeRange) {
}
