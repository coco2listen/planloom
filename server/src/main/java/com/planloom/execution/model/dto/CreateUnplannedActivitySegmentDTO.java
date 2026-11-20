package com.planloom.execution.model.dto;

import com.planloom.common.model.dto.TimeRangeDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record CreateUnplannedActivitySegmentDTO(
    @NotNull @Valid TimeRangeDTO timeRange) {
}
