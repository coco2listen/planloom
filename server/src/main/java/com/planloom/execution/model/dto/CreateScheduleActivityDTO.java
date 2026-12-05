package com.planloom.execution.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.OffsetDateTime;

public record CreateScheduleActivityDTO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    @NotNull @Valid RangeDTO timeRange) {

    public record RangeDTO(@NotNull OffsetDateTime startAt, @NotNull OffsetDateTime endAt) {
    }
}
