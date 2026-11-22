package com.planloom.schedule.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 一个模板版本的基础时段与整日星期覆盖。
 *
 * @author silas
 * @since 2026-11-21
 */
public record ScheduleTemplateVO(
    @NotNull @Valid ScheduleTemplateVersionVO version,
    @NotNull List<@Valid ScheduleTemplateSlotVO> baseSlots,
    @NotNull List<@Valid WeekdayOverrideVO> weekdayOverrides) {
}
