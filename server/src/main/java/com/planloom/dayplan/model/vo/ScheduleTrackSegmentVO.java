package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record ScheduleTrackSegmentVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) String activityName,
    @NotNull @Valid ActivityTagRefVO activityTag,
    @NotNull Boolean fixedOccupation,
    @NotNull @Valid TimeRange timeRange) {
}
