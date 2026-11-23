package com.planloom.schedule.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * 保存基础模板和可选的整日星期覆盖。
 *
 * @author silas
 * @since 2026-11-21
 */
public record SaveScheduleTemplateDTO(
    @NotNull @Size(max = 1440) List<@NotNull @Valid ScheduleTemplateSlotDTO> baseSlots,
    @NotNull @Size(max = 7) List<@NotNull @Valid WeekdayOverrideDTO> weekdayOverrides) {
}
