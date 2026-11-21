package com.planloom.dayreview.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.dayplan.model.vo.DayPlanItemVO;

/**
 * 正式计划项及已结束的有效投入与计划时长之差。
 *
 * @author silas
 * @since 2026-11-21
 */
public record DayReviewItemVO(DayPlanItemVO item,
    @JsonInclude(JsonInclude.Include.ALWAYS) Long actualMinusPlannedSeconds) {
}
