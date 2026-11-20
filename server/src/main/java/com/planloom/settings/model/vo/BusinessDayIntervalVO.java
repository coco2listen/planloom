package com.planloom.settings.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * 业务日期及其实际起止时刻与时长。
 *
 * @author silas
 * @since 2026-11-20
 */
public record BusinessDayIntervalVO(
    @NotNull @Valid LocalDate businessDate,
    @NotNull @Min(1) Integer durationMinutes,
    @NotNull @Valid OffsetDateTime endAt,
    @NotNull @Valid OffsetDateTime startAt) {
}
