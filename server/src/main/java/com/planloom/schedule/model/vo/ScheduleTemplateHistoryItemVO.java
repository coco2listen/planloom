package com.planloom.schedule.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record ScheduleTemplateHistoryItemVO(
    @NotNull @Valid ScheduleTemplateVO template) {
}
