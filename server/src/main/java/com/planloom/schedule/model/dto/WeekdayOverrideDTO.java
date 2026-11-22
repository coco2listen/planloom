package com.planloom.schedule.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * 一个星期几的整日覆盖。
 *
 * @author silas
 * @since 2026-11-21
 */
public record WeekdayOverrideDTO(
    @NotNull @Min(1) @Max(7) Integer weekday,
    @NotNull @Size(max = 1440) List<@NotNull @Valid ScheduleTemplateSlotDTO> slots) {
}
