package com.planloom.execution.model.dto;

import com.planloom.common.model.dto.TimeRangeDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 按基准版本更正已结束执行时段的请求。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateExecutionSegmentDTO(
    @NotNull @Min(0L) Long baseVersion,
    @NotNull @Valid TimeRangeDTO timeRange) {
}
