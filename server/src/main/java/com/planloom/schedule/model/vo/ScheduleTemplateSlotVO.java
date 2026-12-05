package com.planloom.schedule.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record ScheduleTemplateSlotVO(
    @NotNull String startTime,
    @NotNull String endTime,
    @NotNull Boolean crossesMidnight,
    @NotNull @Valid ActivityTagRefVO activityTag,
    @NotNull Boolean fixedOccupied,
    @NotNull Boolean allocatable) {
}
