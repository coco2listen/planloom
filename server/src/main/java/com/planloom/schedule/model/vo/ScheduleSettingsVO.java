package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

@JsonPropertyOrder({"focusMinutes", "researchAdviceEnabled", "restMinutes"})
public record ScheduleSettingsVO(
    @NotNull @Min(1) Integer focusMinutes,
    @NotNull @Min(0) Integer restMinutes,
    @NotNull Boolean researchAdviceEnabled) {
}
