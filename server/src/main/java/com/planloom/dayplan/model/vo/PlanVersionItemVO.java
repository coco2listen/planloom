package com.planloom.dayplan.model.vo;

import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record PlanVersionItemVO(
    @NotNull @Valid ActivityTagRefVO activityTag,
    @NotNull @Valid PlanItemKind kind,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
    @NotNull @Valid TimeRange timeRange,
    @NotNull String title) {
}
