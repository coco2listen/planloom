package com.planloom.execution.model.dto;

import com.planloom.common.model.dto.TimeRangeDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 为计划外活动补录执行时段的请求。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record CreateUnplannedActivitySegmentDTO(
    @NotNull @Valid TimeRangeDTO timeRange) {
}
