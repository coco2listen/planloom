package com.planloom.execution.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record CompletePlanItemWithTaskDTO(
    @NotNull @Min(0L) Long baseVersion,
    @NotNull @Min(0L) Long taskBaseVersion,
    @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId) {
}
