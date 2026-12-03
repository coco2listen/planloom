package com.planloom.dayplan.model.dto;

import com.planloom.common.model.dto.TimeRangeDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 修改正式计划项时段的请求，兼容旧客户端的基准版本。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdatePlanItemDTO(
    @Min(0L) Long basePlanVersion,
    @NotNull @Valid TimeRangeDTO timeRange) {
}
