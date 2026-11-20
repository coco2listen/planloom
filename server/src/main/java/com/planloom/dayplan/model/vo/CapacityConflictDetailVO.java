package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record CapacityConflictDetailVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) @Min(0) Integer allocatableMinutes,
    @NotNull Boolean scheduleNotConfigured,
    @NotNull @Min(0) Integer scheduledMinutes) {
}
