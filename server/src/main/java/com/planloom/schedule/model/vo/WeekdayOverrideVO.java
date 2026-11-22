package com.planloom.schedule.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 一个星期几的整日覆盖和其时段。
 *
 * @author silas
 * @since 2026-11-21
 */
public record WeekdayOverrideVO(@NotNull Integer weekday, @NotNull List<@Valid ScheduleTemplateSlotVO> slots) {
}
