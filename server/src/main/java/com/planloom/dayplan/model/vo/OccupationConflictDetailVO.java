package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 计划项与作息时段冲突时的占用详情。
 *
 * @author silas
 * @since 2026-11-20
 */
public record OccupationConflictDetailVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) String activityName,
    @NotNull @Valid ActivityTagRefVO activityTag,
    @NotNull @Valid TimeRange timeRange) {
}
