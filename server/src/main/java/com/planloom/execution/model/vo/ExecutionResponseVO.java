package com.planloom.execution.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.DayPlanItemVO;
import com.planloom.dayplan.model.vo.DayPlanResponseVO.TaskRefVO;
import com.planloom.execution.model.enums.ExecutionEnums.ActivityExecutionResult;
import com.planloom.execution.model.enums.ExecutionEnums.DispositionKind;
import com.planloom.execution.model.enums.ExecutionEnums.ExecutionStatus;
import com.planloom.execution.model.enums.ExecutionEnums.QuickFeedbackKind;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentOwnerType;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentState;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentVoidSource;
import com.planloom.execution.model.enums.ExecutionEnums.UnplannedActivityAction;
import com.planloom.execution.model.enums.ExecutionEnums.UnplannedActivityBlockReason;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewRoundVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ActivityTagRefVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskCompletionResultVO;
import com.planloom.task.model.vo.DependencyLockVO;
import com.planloom.task.model.vo.TaskResponseVO.TaskDetailVO.PredecessorVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public interface ExecutionResponseVO {

    public record DispositionVO(
        @NotNull DispositionKind kind,
        @JsonInclude(JsonInclude.Include.ALWAYS) LocalDate notBeforeDate) {
    }

    public record ExecutionNoteVO(
        @NotNull String text,
        @NotNull Boolean voided) {
    }

    public record ExecutionSegmentVO(
        @NotNull @Valid LocalDate businessDate,
        @JsonInclude(JsonInclude.Include.NON_NULL) LocalDate ownerBusinessDate,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Valid OffsetDateTime endedAt,
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String ownerId,
        @NotNull String ownerName,
        @NotNull @Valid SegmentOwnerType ownerType,
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String segmentId,
        @NotNull @Valid OffsetDateTime startedAt,
        @NotNull @Valid SegmentState state,
        @NotNull @Min(0L) Long version,
        @JsonInclude(JsonInclude.Include.ALWAYS) SegmentVoidSource voidSource,
        @NotNull Boolean voided) {
    }

    public record ExecutionStatusCountsVO(
        @NotNull @Min(0) Integer completed,
        @NotNull @Min(0) Integer inProgress,
        @NotNull @Min(0) Integer incomplete,
        @NotNull @Min(0) Integer lifeItemCount,
        @NotNull @Min(0) Integer notStarted,
        @NotNull @Min(0) Integer total) {
    }

    public record PlanItemExecutionVO(
        @JsonInclude(JsonInclude.Include.ALWAYS) @Min(0) Integer actualSeconds,
        @Valid DispositionVO disposition,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Min(0) @Max(100) Integer estimatedProgress,
        @JsonInclude(JsonInclude.Include.ALWAYS) String executionPosition,
        @JsonInclude(JsonInclude.Include.ALWAYS) String issue,
        @Valid ExecutionNoteVO note,
        @NotNull List<@Valid QuickFeedbackVO> quickFeedback,
        @NotNull List<@Valid ExecutionSegmentVO> segments,
        @NotNull @Valid ExecutionStatus status,
        @JsonInclude(JsonInclude.Include.NON_NULL) Boolean timerPaused,
        @NotNull @Min(0L) Long version) {
    }

    public record PlanItemTaskCompletionVO(DayPlanItemVO planItem, TaskCompletionResultVO task) {
    }

    public record QuickFeedbackVO(
        @NotNull @Valid QuickFeedbackKind kind,
        @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
        @NotNull @Pattern(regexp = "^[0-9]{1,19}-(TIME_SHORT|TIME_LONG|NOT_NOW)$") String quickFeedbackId,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Min(1) Integer reasonableMinutes,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Valid LocalDate reconsiderDate,
        @NotNull @Min(0L) Long version,
        @NotNull Boolean voided,
        @Pattern(regexp = "^[0-9]{1,19}$") String unplannedActivityId) {
    }

    public record UnplannedActivityBlockedActionVO(
        @NotNull @Valid UnplannedActivityAction action,
        @NotNull @Valid UnplannedActivityBlockReason reason) {
    }

    public record UnplannedActivityDeletionPreviewVO(String unplannedActivityId, boolean deletable,
        List<UnplannedActivityBlockReason> blockedReasons, int segmentCount, int dispositionCount,
        int revokedReviewPassCount) {
    }

    public record UnplannedActivityVO(
        @NotNull @Valid ActivityTagRefVO activityTag,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Min(0) Integer actualSeconds,
        @NotNull List<UnplannedActivityAction> allowedActions,
        @NotNull List<@Valid UnplannedActivityBlockedActionVO> blockedActions,
        @NotNull @Valid LocalDate businessDate,
        @Valid DispositionVO disposition,
        @JsonInclude(JsonInclude.Include.NON_EMPTY) List<@Valid PredecessorVO> executionDependencies,
        @JsonInclude(JsonInclude.Include.NON_NULL) @Valid DependencyLockVO dependencyLock,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Min(0) @Max(100) Integer estimatedProgress,
        @JsonInclude(JsonInclude.Include.ALWAYS) String executionPosition,
        @JsonInclude(JsonInclude.Include.ALWAYS) String issue,
        @NotNull String name,
        @JsonInclude(JsonInclude.Include.NON_NULL) ActivityExecutionResult executionResult,
        @Valid ExecutionNoteVO note,
        @NotNull List<@Valid QuickFeedbackVO> quickFeedback,
        @Valid ReviewRoundVO review,
        @JsonInclude(JsonInclude.Include.NON_NULL) @Valid TimeRange scheduleTimeRange,
        @NotNull List<@Valid ExecutionSegmentVO> segments,
        TaskRefVO task,
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String unplannedActivityId,
        @JsonInclude(JsonInclude.Include.NON_NULL) Boolean timerPaused,
        @NotNull @Min(0L) Long version,
        @NotNull Boolean voided) {
    }
}
