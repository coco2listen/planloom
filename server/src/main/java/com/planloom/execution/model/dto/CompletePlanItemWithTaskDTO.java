package com.planloom.execution.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 同时确认计划项和任务完成时的版本、预览与计时依据。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record CompletePlanItemWithTaskDTO(
    @NotNull @Min(0L) Long baseVersion,
    @NotNull @Min(0L) Long taskBaseVersion,
    @NotNull @Pattern(regexp = "^pv1:[0-9a-f]{64}$") String taskPreviewBasis,
    @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId) {
}
