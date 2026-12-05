package com.planloom.execution.model.dto;

import com.planloom.execution.model.enums.ExecutionStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record UpdateExecutionStatusDTO(
    @NotNull @Min(0L) Long baseVersion,
    @NotNull @Valid ExecutionStatus status,
    @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId) {
}
