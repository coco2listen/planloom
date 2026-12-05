package com.planloom.dayplan.model.vo;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record CreateDayPlanVO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planId,
    @NotNull @Min(1) Integer versionNo) {
}
