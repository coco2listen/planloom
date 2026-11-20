package com.planloom.dayplan.model.vo;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record UnscheduledTaskVO(
    @NotNull String name,
    @NotNull String reason,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String taskId) {
}
