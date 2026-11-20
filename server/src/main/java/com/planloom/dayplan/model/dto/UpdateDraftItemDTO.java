package com.planloom.dayplan.model.dto;

import com.planloom.common.model.dto.TimeRangeDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record UpdateDraftItemDTO(
    @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    @NotNull @Min(0L) Long baseDraftVersion,
    @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
    @Valid TimeRangeDTO timeRange) {
}
