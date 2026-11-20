package com.planloom.dayplan.model.dto;

import com.planloom.common.model.dto.TimeRangeDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 按草稿基准版本局部更新计划项的请求。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateDraftItemDTO(
    @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    @NotNull @Min(0L) Long baseDraftVersion,
    @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
    @Valid TimeRangeDTO timeRange) {
}
