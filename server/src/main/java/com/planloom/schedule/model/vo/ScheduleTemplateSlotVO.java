package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 模板中以本地钟面时刻定义的时段。
 *
 * @author silas
 * @since 2026-11-21
 */
public record ScheduleTemplateSlotVO(
    @NotNull String startTime,
    @NotNull String endTime,
    @NotNull Boolean crossesMidnight,
    @NotNull @Valid ActivityTagRefVO activityTag,
    @JsonInclude(JsonInclude.Include.ALWAYS) String activityName,
    @NotNull Boolean fixedOccupied,
    @NotNull Boolean allocatable) {
}
