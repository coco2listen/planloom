package com.planloom.execution.model.dto;

import com.planloom.common.model.dto.TimeRangeDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 为计划项补录执行时段及可选执行状态变化的请求。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record CreatePlanItemSegmentDTO(
    @NotNull @Min(0L) Long baseVersion,
    @NotNull @Valid TimeRangeDTO timeRange) {
}
