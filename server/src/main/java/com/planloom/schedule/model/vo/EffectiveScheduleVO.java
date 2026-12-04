package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 一段连续业务日期的有效作息及规划偏好。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"days", "focusMinutes", "requireOnTimeRest", "researchAdviceEnabled", "restMinutes"})
public record EffectiveScheduleVO(
    @NotNull List<@Valid EffectiveScheduleDayVO> days,
    @NotNull @Min(1) Integer focusMinutes,
    @NotNull @Min(0) Integer restMinutes,
    @NotNull Boolean researchAdviceEnabled,
    @JsonInclude(JsonInclude.Include.NON_DEFAULT) boolean requireOnTimeRest) {
}
