package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.model.enums.PlanItemAction;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.dayplan.model.enums.PlanWorkIntent;
import com.planloom.execution.model.vo.PlanItemExecutionVO;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.repetition.model.vo.ReviewRoundVO;
import com.planloom.task.model.vo.TaskDetailVO.PredecessorVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;

/**
 * 正式计划项的计划层内容、执行层现状和操作提示。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DayPlanItemVO(
    @NotNull @Valid ActivityTagRefVO activityTag,
    @JsonInclude(JsonInclude.Include.ALWAYS) String aiReason,
    @NotNull List<PlanItemAction> allowedActions,
    @NotNull List<@Valid PlanItemBlockedActionVO> blockedActions,
    @NotNull @Valid PlanItemExecutionVO execution,
    @JsonInclude(JsonInclude.Include.NON_EMPTY) List<@Valid PredecessorVO> executionDependencies,
    @NotNull @Valid PlanItemHintsVO hints,
    @NotNull @Valid PlanItemKind kind,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
    @NotNull @Min(0L) Long planVersion,
    @NotNull @Min(0) Integer plannedMinutes,
    @NotNull List<@Valid SchedulingConflictVO> schedulingConflicts,
    @NotNull @Valid TimeRange timeRange,
    @NotNull String title,
    @Valid TaskRefVO task,
    @Valid ReviewRoundVO review,
    PlanWorkIntent workIntent,
    @Valid DelayedRestVO delayedRest) {
}
