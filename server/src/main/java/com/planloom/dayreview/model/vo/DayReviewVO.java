package com.planloom.dayreview.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.dayplan.model.vo.FormalPlanSummaryVO;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import com.planloom.settings.model.vo.BusinessDayVO;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 业务日期复盘的正式计划及执行事实。
 *
 * @author silas
 * @since 2026-11-21
 */
public record DayReviewVO(BusinessDayVO day, FormalPlanSummaryVO formalPlan, DayReviewSummaryVO summary,
    List<DayReviewItemVO> items, List<UnplannedActivityVO> unplannedActivities,
    ExecutionSegmentVO runningTimer, List<ExecutionSegmentVO> actualSegments, OffsetDateTime historicalConfirmedAt,
    @JsonInclude(JsonInclude.Include.NON_EMPTY) List<DayNoteVO> dayNotes) {
}
