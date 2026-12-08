package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.model.enums.DayPlanEnums.PlanItemAction;
import com.planloom.dayplan.model.enums.DayPlanEnums.PlanItemBlockReason;
import com.planloom.dayplan.model.enums.DayPlanEnums.PlanItemKind;
import com.planloom.dayplan.model.enums.DayPlanEnums.PlanWorkIntent;
import com.planloom.dayplan.model.enums.DayPlanEnums.SchedulingConflictType;
import com.planloom.execution.model.enums.ExecutionEnums.ExecutionFact;
import com.planloom.execution.model.vo.ExecutionResponseVO.ExecutionSegmentVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.ExecutionStatusCountsVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.PlanItemExecutionVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.UnplannedActivityVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewRoundVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ActivityTagRefVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ScheduleExceptionVO;
import com.planloom.settings.model.vo.SettingsResponseVO.BusinessDayVO;
import com.planloom.task.model.enums.TaskEnums.NotSchedulableReason;
import com.planloom.task.model.vo.DependencyLockVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.PredecessorVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public interface DayPlanResponseVO {
    public record CapacityConflictDetailVO(
        @JsonInclude(JsonInclude.Include.ALWAYS) @Min(0) Integer allocatableMinutes,
        @NotNull Boolean scheduleNotConfigured,
        @NotNull @Min(0) Integer scheduledMinutes) {
    }

    public record CreateDayPlanVO(
        @NotNull @Valid FormalPlanSummaryVO formalPlan,
        @NotNull List<@Valid DayPlanItemVO> items) {
    }

    public record DayPlanItemVO(
        @NotNull @Valid ActivityTagRefVO activityTag,
        @JsonInclude(JsonInclude.Include.ALWAYS) String aiReason,
        @NotNull List<PlanItemAction> allowedActions,
        @NotNull List<@Valid PlanItemBlockedActionVO> blockedActions,
        @NotNull @Valid PlanItemExecutionVO execution,
        @JsonInclude(JsonInclude.Include.NON_EMPTY) List<@Valid PredecessorVO> executionDependencies,
        @JsonInclude(JsonInclude.Include.NON_NULL) @Valid DependencyLockVO dependencyLock,
        @NotNull @Valid PlanItemHintsVO hints,
        @NotNull @Valid PlanItemKind kind,
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
        @NotNull @Min(0) Integer plannedMinutes,
        @NotNull List<@Valid SchedulingConflictVO> schedulingConflicts,
        @NotNull @Valid TimeRange timeRange,
        @NotNull String title,
        @Valid TaskRefVO task,
        @Valid ReviewRoundVO review,
        PlanWorkIntent workIntent) {
    }

    public record DayPlanVO(
        @NotNull @Valid BusinessDayVO day,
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

        public DayPlanVO at(Instant now) {
            return new DayPlanVO(day, formalPlan, items, runningTimer, scheduleTrack, statusCounts,
                unplannedActivities, scheduleActivities, freeSlots, scheduleException, now);
        }
    }

    public record DependencyConflictDetailVO(String taskId, String taskName, Boolean predecessorCancelled,
        @Valid PreviewRefVO phase, @Valid PreviewRefVO goal) {
    }

    public record FormalPlanSummaryVO(
        @NotNull @Valid LocalDate businessDate,
        @NotNull @Min(0) Integer itemCount,
        @NotNull @Min(0) Integer lifeItemCount,
        @NotNull @Valid OffsetDateTime publishedAt) {
    }

    public record FreeSlotVO(
        @NotNull OffsetDateTime startAt,
        @NotNull OffsetDateTime endAt,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Valid ActivityTagRefVO activityTag) {
    }

    public record MissingBreakConflictDetailVO(@Min(0) long gapMinutes, @Min(0) int requiredMinutes,
        @Min(1) Integer focusLimitMinutes,
        @JsonInclude(JsonInclude.Include.NON_DEFAULT) boolean delayedRestUnavailable) {
    }

    public record NotSchedulableConflictDetailVO(String taskId, NotSchedulableReason reason) {
    }

    public record OccupationConflictDetailVO(
        @NotNull @Valid ActivityTagRefVO activityTag,
        @NotNull @Valid TimeRange timeRange) {
    }

    public record PlanItemBlockedActionVO(
        @NotNull @Valid PlanItemAction action,
        List<ExecutionFact> facts,
        @NotNull @Valid PlanItemBlockReason reason) {
    }

    public record PlanItemChangeVO(
        @NotNull LocalDate businessDate,
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
        @Valid DayPlanItemVO item) {
    }

    public record PlanItemHintsVO(
        @NotNull Boolean overPlannedDuration,
        @NotNull Boolean reachedPlannedTime) {
    }

    public record ScheduleTrackSegmentVO(
        @NotNull @Valid ActivityTagRefVO activityTag,
        @NotNull Boolean fixedOccupation,
        @NotNull @Valid TimeRange timeRange,
        @JsonInclude(JsonInclude.Include.ALWAYS) String continuedFrom,
        @JsonInclude(JsonInclude.Include.ALWAYS) String continuesUntil) {
    }

    public record SchedulingConflictVO(
        @NotNull @Valid OffsetDateTime anchorAt,
        @Valid CapacityConflictDetailVO capacity,
        @Valid OccupationConflictDetailVO occupation,
        @NotNull @Size(min = 1) List<@Pattern(regexp = "^[0-9]{1,19}$") String> planItemIds,
        @NotNull @Valid SchedulingConflictType type,
        @Valid DependencyConflictDetailVO dependency,
        @Valid NotSchedulableConflictDetailVO notSchedulable,
        @Valid MissingBreakConflictDetailVO missingBreak) {
        public SchedulingConflictVO(OffsetDateTime anchorAt, CapacityConflictDetailVO capacity,
            OccupationConflictDetailVO occupation, List<String> planItemIds, SchedulingConflictType type) {
            this(anchorAt, capacity, occupation, planItemIds, type, null, null, null);
        }
    }

    public record TaskRefVO(String taskId, String name, List<String> goalPath) {
    }
}
