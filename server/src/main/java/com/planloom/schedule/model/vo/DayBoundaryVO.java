package com.planloom.schedule.model.vo;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 日界时刻及其业务时区。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DayBoundaryVO(
    @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$") String localTime,
    @NotNull String timezone) {
}
