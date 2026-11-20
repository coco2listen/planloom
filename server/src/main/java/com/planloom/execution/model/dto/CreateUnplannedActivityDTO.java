package com.planloom.execution.model.dto;

import com.planloom.common.model.dto.TimeRangeDTO;
import com.planloom.repetition.model.dto.ReviewRefDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 新增计划外活动并可在同一请求中补录时段。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record CreateUnplannedActivityDTO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    @NotNull @Size(min = 1, max = 200) String name,
    @Size(max = 4000) String note,
    @Valid ReviewRefDTO review,
    @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
    @Valid TimeRangeDTO timeRange) {
}
