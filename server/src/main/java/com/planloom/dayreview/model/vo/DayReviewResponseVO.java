package com.planloom.dayreview.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.FormalPlanSummaryVO;
import com.planloom.dayreview.model.enums.DayNoteKind;
import com.planloom.execution.model.vo.ExecutionResponseVO.ExecutionSegmentVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.UnplannedActivityVO;
import com.planloom.settings.model.vo.SettingsResponseVO.BusinessDayVO;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public interface DayReviewResponseVO {
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record DayNoteVO(LocalDate businessDate, DayNoteKind kind, String content, OffsetDateTime updatedAt) {
    }

    public record DayNotesVO(List<DayNoteVO> items, int total) {
    }

    public record DayReviewItemVO(DayPlanItemVO item,
        @JsonInclude(JsonInclude.Include.ALWAYS) Long actualMinusPlannedSeconds) {
    }

    public record DayReviewSummaryVO(
        @JsonInclude(JsonInclude.Include.ALWAYS) Long plannedMinutes, long plannedActualSeconds,
        long unplannedActualSeconds,
        long totalActualSeconds, @JsonInclude(JsonInclude.Include.ALWAYS) Long reviewActualSeconds,
        long itemsWithRecords, long unplannedActivityCount, long unfinishedSegmentCount,
        @JsonInclude(JsonInclude.Include.ALWAYS) OffsetDateTime unfinishedSince) {
    }

    public record DayReviewVO(BusinessDayVO day, FormalPlanSummaryVO formalPlan, DayReviewSummaryVO summary,
        List<DayReviewItemVO> items, List<UnplannedActivityVO> unplannedActivities,
        ExecutionSegmentVO runningTimer, List<ExecutionSegmentVO> actualSegments,
        @JsonInclude(JsonInclude.Include.NON_EMPTY) List<DayNoteVO> dayNotes) {
    }
}
