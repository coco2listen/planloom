package com.planloom.dayplan.model.vo;

import com.planloom.common.model.enums.TimeRange;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record OccupationConflictDetailVO(
    @NotNull @Valid ActivityTagRefVO activityTag,
    @NotNull @Valid TimeRange timeRange) {
}
