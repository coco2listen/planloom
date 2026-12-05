package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

@JsonPropertyOrder({"days", "focusMinutes", "researchAdviceEnabled", "restMinutes"})
public record EffectiveScheduleVO(
    @NotNull List<@Valid EffectiveScheduleDayVO> days,
    @NotNull @Min(1) Integer focusMinutes,
    @NotNull @Min(0) Integer restMinutes,
    @NotNull Boolean researchAdviceEnabled) {
}
