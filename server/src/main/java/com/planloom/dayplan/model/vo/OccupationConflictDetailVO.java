package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record OccupationConflictDetailVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) String activityName,
    @NotNull @Valid ActivityTagRefVO activityTag,
    @NotNull @Valid TimeRange timeRange) {
}
