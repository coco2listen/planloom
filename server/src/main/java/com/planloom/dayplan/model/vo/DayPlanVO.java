package com.planloom.dayplan.model.vo;

import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.ExecutionStatusCountsVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import com.planloom.settings.model.vo.BusinessDayVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record DayPlanVO(
    @NotNull @Valid BusinessDayVO day,
    @Valid DraftSummaryVO draftSummary,
    @Valid FormalPlanSummaryVO formalPlan,
    @NotNull List<@Valid DayPlanItemVO> items,
    @Valid ExecutionSegmentVO runningTimer,
    @NotNull List<@Valid ScheduleTrackSegmentVO> scheduleTrack,
    @NotNull @Valid ExecutionStatusCountsVO statusCounts,
    @NotNull List<@Valid UnplannedActivityVO> unplannedActivities) {
}
