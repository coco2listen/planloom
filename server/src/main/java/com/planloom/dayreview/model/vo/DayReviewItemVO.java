package com.planloom.dayreview.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.dayplan.model.vo.DayPlanItemVO;

public record DayReviewItemVO(DayPlanItemVO item,
    @JsonInclude(JsonInclude.Include.ALWAYS) Long actualMinusPlannedSeconds) {
}
