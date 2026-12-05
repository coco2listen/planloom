package com.planloom.execution.model.dto;

import com.planloom.common.model.dto.TimeRangeDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record UpdateExecutionSegmentDTO(
    @NotNull @Min(0L) Long baseVersion,
    @NotNull @Valid TimeRangeDTO timeRange) {
}
