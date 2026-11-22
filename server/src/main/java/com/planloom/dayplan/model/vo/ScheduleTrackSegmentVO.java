package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 日计划页作息轨道上展示的时段及固定占用状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public record ScheduleTrackSegmentVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) String activityName,
    @NotNull @Valid ActivityTagRefVO activityTag,
    @NotNull Boolean fixedOccupation,
    @NotNull @Valid TimeRange timeRange,
    @JsonInclude(JsonInclude.Include.ALWAYS) String continuedFrom,
    @JsonInclude(JsonInclude.Include.ALWAYS) String continuesUntil) {
}
