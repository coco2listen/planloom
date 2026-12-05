package com.planloom.schedule.model.vo;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record DayBoundaryVO(
    @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$") String localTime,
    @NotNull String timezone) {
}
