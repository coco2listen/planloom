package com.planloom.schedule.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 基于编辑版本局部修改作息设置的参数。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateScheduleSettingsDTO(
    @NotNull @Min(0L) Long baseVersion,
    @Min(1) Integer focusMinutes,
    Boolean requireOnTimeRest,
    Boolean researchAdviceEnabled,
    @Min(0) Integer restMinutes) {
}
