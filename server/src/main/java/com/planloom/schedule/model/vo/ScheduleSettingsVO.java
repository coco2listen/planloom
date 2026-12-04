package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 专注、休息与深度研究建议偏好。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"focusMinutes", "requireOnTimeRest", "researchAdviceEnabled", "restMinutes", "version"})
public record ScheduleSettingsVO(
    @NotNull @Min(0L) Long version,
    @NotNull @Min(1) Integer focusMinutes,
    @NotNull @Min(0) Integer restMinutes,
    @NotNull Boolean researchAdviceEnabled,
    @JsonInclude(JsonInclude.Include.NON_DEFAULT) boolean requireOnTimeRest) {
}
