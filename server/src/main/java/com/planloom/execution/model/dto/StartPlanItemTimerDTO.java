package com.planloom.execution.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 开始计划项计时并可指定要结束的现有计时。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record StartPlanItemTimerDTO(
    @NotNull @Min(0L) Long baseVersion,
    Boolean resumeExecution,
    @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId) {
}
