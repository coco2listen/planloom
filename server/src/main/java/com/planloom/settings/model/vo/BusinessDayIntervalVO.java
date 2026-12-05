package com.planloom.settings.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.OffsetDateTime;

public record BusinessDayIntervalVO(
    @NotNull @Valid LocalDate businessDate,
    @NotNull @Min(1) Integer durationMinutes,
    @NotNull @Valid OffsetDateTime endAt,
    @NotNull @Valid OffsetDateTime startAt) {
}
