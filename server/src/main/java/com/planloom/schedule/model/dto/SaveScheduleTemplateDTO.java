package com.planloom.schedule.model.dto;

import com.planloom.schedule.model.enums.TodayRemaining;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * 保存基础模板、整日星期覆盖及当天剩余时间的处理方式。
 *
 * @author silas
 * @since 2026-11-21
 */
public record SaveScheduleTemplateDTO(
    @NotNull @Size(max = 1440) List<@NotNull @Valid ScheduleTemplateSlotDTO> baseSlots,
    @NotNull @Size(max = 7) List<@NotNull @Valid WeekdayOverrideDTO> weekdayOverrides,
    @JsonSetter(nulls = Nulls.SET) TodayRemaining todayRemaining) {
}
