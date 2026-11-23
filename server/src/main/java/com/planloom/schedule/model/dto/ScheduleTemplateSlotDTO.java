package com.planloom.schedule.model.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 按本地钟面时刻定义的作息时段。
 *
 * @author silas
 * @since 2026-11-21
 */
public record ScheduleTemplateSlotDTO(
    @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$") String startTime,
    @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$") String endTime,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    @NotNull Boolean fixedOccupied) {
}
