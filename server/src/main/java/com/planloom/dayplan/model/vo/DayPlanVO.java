package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.ExecutionStatusCountsVO;
import com.planloom.execution.model.vo.UnplannedActivityVO;
import com.planloom.schedule.model.vo.ScheduleExceptionVO;
import com.planloom.settings.model.vo.BusinessDayVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.List;

/**
 * 日计划页所需的业务日、作息、正式计划和执行情况聚合数据。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DayPlanVO(
    @NotNull @Valid BusinessDayVO day,
    @Valid DraftSummaryVO draftSummary,
    @Valid FormalPlanSummaryVO formalPlan,
    @NotNull List<@Valid DayPlanItemVO> items,
    @Valid ExecutionSegmentVO runningTimer,
    @NotNull List<@Valid ScheduleTrackSegmentVO> scheduleTrack,
    @NotNull @Valid ExecutionStatusCountsVO statusCounts,
    @NotNull List<@Valid UnplannedActivityVO> unplannedActivities,
    @JsonInclude(JsonInclude.Include.NON_EMPTY) List<@Valid UnplannedActivityVO> scheduleActivities,
    @NotNull List<@Valid FreeSlotVO> freeSlots,
    @Valid ScheduleExceptionVO scheduleException,
    @JsonInclude(JsonInclude.Include.NON_NULL) Instant businessNow) {

    /**
     * 为 Web 日计划附加本次读取的业务时刻。
     *
     * @param now 请求采样时刻
     * @return 附带时刻的日计划
     */
    public DayPlanVO at(Instant now) {
        return new DayPlanVO(day, draftSummary, formalPlan, items, runningTimer, scheduleTrack, statusCounts,
            unplannedActivities, scheduleActivities, freeSlots, scheduleException, now);
    }
}
