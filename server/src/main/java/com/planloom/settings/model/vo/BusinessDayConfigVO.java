package com.planloom.settings.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;

public record BusinessDayConfigVO(
    @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$") String boundaryTime,
    @NotNull @Valid LocalDate effectiveFromDate,
    @NotNull String zoneDisplayName,
    @NotNull String zoneId) {
}
