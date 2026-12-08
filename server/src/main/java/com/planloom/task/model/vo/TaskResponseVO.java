package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.execution.model.enums.ExecutionEnums.ExecutionStatus;
import com.planloom.execution.model.enums.ExecutionEnums.SegmentOwnerType;
import com.planloom.execution.model.vo.ExecutionResponseVO.DispositionVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.ExecutionSegmentVO;
import com.planloom.execution.model.vo.ExecutionResponseVO.QuickFeedbackVO;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.vo.GoalResponseVO.DueHintVO;
import com.planloom.repetition.model.vo.RepetitionResponseVO.ReviewSequenceVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ActivityTagRefVO;
import com.planloom.task.model.enums.TaskEnums.NotSchedulableReason;
import com.planloom.task.model.enums.TaskEnums.SchedulabilityStatus;
import com.planloom.task.model.enums.TaskEnums.TaskAction;
import com.planloom.task.model.enums.TaskEnums.TaskField;
import com.planloom.task.model.enums.TaskEnums.TaskNoteKind;
import com.planloom.task.model.enums.TaskEnums.TaskStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL;

public interface TaskResponseVO {
    public record CollectionItemVO(String itemId, String title, @JsonInclude(ALWAYS) String content) {
    }

    public record ItemCollectionDetailVO(String collectionId, String name, List<CollectionItemVO> items) {
    }

    public record ItemCollectionListVO(List<ItemCollectionVO> items, long total) {
    }

    public record ItemCollectionVO(String collectionId, String name) {
    }

    public record ItemProcessingHistoryVO(List<ItemProcessingRecordVO> items, long total,
        @JsonInclude(ALWAYS) String nextCursor) {
    }

    public record ItemProcessingRecordVO(String recordId, String taskId, String taskName, LocalDate businessDate,
        @JsonInclude(ALWAYS) String result, Instant recordedAt) {
    }

    public record TaskBlockedActionVO(
        TaskAction action, Reason reason) {

        public enum Reason {
            HAS_SUBTASKS
        }

    }

    public record TaskCompletionPreviewVO(
        PreviewRefVO task, @JsonInclude(ALWAYS) String completionCriteria,
        List<PreviewRefVO> incompleteDescendants, List<TaskField> lockedFields,
        LocalDate completionBusinessDate, boolean reviewSequenceWillStart,
        @JsonInclude(ALWAYS) LocalDate firstReviewDueDate) {
    }

    public record TaskCompletionResultVO(
        TaskVO task, String taskId, LocalDate completedBusinessDate,
        boolean reviewSequenceStarted, @JsonInclude(ALWAYS) String reviewSequenceId) {
    }

    public record TaskCompletionUndoPreviewVO(
        @JsonInclude(ALWAYS) PreviewRefVO reviewSequenceToVoid, int passedRoundCount,
        List<PreviewRefVO> successorsBecomingUnmet) {
    }

    public record TaskDeletionPreviewVO(boolean deletable, List<DeletionBlockerVO> blockers,
        List<PreviewRefVO> attributionGoals, Integer noteCount) {
    }

    public record TaskDetailVO(
        TaskVO task, TaskStartedVO started, List<SubtaskVO> subtasks, SubtaskCountsVO subtaskCounts,
        List<PredecessorVO> predecessors, List<SuccessorVO> successors, List<TaskAttributionVO> attributions,
        SchedulabilityVO schedulability, List<PreviewRefVO> unmetPredecessorPhases,
        List<PreviewRefVO> unmetPredecessorGoals,
        TaskInvestmentVO investment, TaskReviewVO review,
        List<TaskExecutionDayVO> recentExecutionDays, int executionDayCount,
        @JsonInclude(ALWAYS) String executionHistoryNextCursor) {

        public record TaskStartedVO(boolean started, @JsonInclude(ALWAYS) LocalDate firstExecutedDate) {
        }

        public record SubtaskVO(PreviewRefVO task, TaskStatus status, @JsonInclude(ALWAYS) Long ownActualSeconds) {
        }

        public record SubtaskCountsVO(long done, long total) {
        }

        public record PredecessorVO(PreviewRefVO task, TaskStatus status, boolean satisfied, boolean cancelled,
            UnmetReasonVO unmetReason) {
        }

        public record UnmetReasonVO(String text, Instant recordedAt) {
        }

        public record SuccessorVO(PreviewRefVO task, TaskStatus status) {
        }

        @JsonInclude(ALWAYS)
        public record TaskAttributionVO(PreviewRefVO goal, Goal.Status goalStatus, PreviewRefVO phase,
            Phase.Status phaseStatus, boolean pathValid) {
        }

        public record SchedulabilityVO(SchedulabilityStatus result, List<NotSchedulableReason> reasons) {
        }

        @JsonInclude(ALWAYS)
        public record TaskInvestmentVO(Integer estimatedMinutes, Long ownActualSeconds, Long includingSubtasksSeconds) {
        }

        public record TaskExecutionDayVO(LocalDate businessDate, @JsonInclude(ALWAYS) Long ownActualSeconds,
            List<TaskExecutionEntryVO> entries) {
        }

        @JsonInclude(ALWAYS)
        public record TaskExecutionEntryVO(SegmentOwnerType kind, String id, String title, TimeRange plannedTimeRange,
            ExecutionStatus executionStatus, Long actualSeconds, Integer estimatedProgress,
            List<ExecutionSegmentVO> segments,
            List<QuickFeedbackVO> quickFeedback, String executionPosition, String issue, DispositionVO disposition,
            String note, Integer reviewRound, Instant reviewPassConfirmedAt) {
        }

        public record TaskReviewVO(boolean needsReview, boolean locked, List<ReviewSequenceVO> sequences) {
        }
    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record TaskExecutionFactVO(LocalDate businessDate, SegmentOwnerType kind, String id, String title,
        ExecutionStatus executionStatus, Long actualSeconds, List<ExecutionSegmentVO> segments,
        String executionPosition,
        String issue, String note, boolean noteVoided) {
    }

    public record TaskExecutionFactsPageVO(List<TaskExecutionFactVO> items, int total,
        @JsonInclude(JsonInclude.Include.ALWAYS) String nextCursor) {
    }

    public record TaskExecutionHistoryPageVO(List<TaskDetailVO.TaskExecutionDayVO> items, int total,
        @JsonInclude(JsonInclude.Include.ALWAYS) String nextCursor) {
    }

    public record TaskListAttributionVO(
        PreviewRefVO goal, @JsonInclude(ALWAYS) PreviewRefVO phase) {

    }

    public record TaskListItemVO(
        String taskId, String name, @JsonInclude(ALWAYS) PreviewRefVO parent, TaskStatus status, boolean archived,
        boolean started, List<TaskListAttributionVO> attributions, @JsonInclude(ALWAYS) ActivityTagRefVO activityTag,
        Priority priority, @JsonInclude(ALWAYS) LocalDate dueDate, DueHintVO dueHint,
        @JsonInclude(ALWAYS) Long ownActualSeconds, @JsonInclude(ALWAYS) Integer estimatedMinutes,
        List<NotSchedulableReason> notSchedulableReasons,
        @JsonInclude(ALWAYS) Instant lastExecutedAt, Instant updatedAt,
        @JsonInclude(NON_NULL) List<@NotNull @Valid TaskUnmetPredecessorVO> unmetPredecessors,
        List<PreviewRefVO> unmetPredecessorPhases, List<PreviewRefVO> unmetPredecessorGoals,
        @JsonInclude(NON_NULL) Long liveActualSeconds, @JsonInclude(NON_NULL) Boolean timerPaused,
        @JsonInclude(NON_NULL) TaskPlanningScopeVO scope) {

    }

    public record TaskListVO(
        List<TaskListItemVO> items, long total) {

    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record TaskNoteVO(String taskId, String stageName, TaskNoteKind kind, String content,
        OffsetDateTime updatedAt) {
    }

    public record TaskNotesVO(List<TaskNoteVO> items, int total) {
    }

    public record TaskPlanningScopeVO(@JsonInclude(ALWAYS) String description,
        @JsonInclude(ALWAYS) String executionScope,
        @JsonInclude(ALWAYS) String completionCriteria) {
    }

    public record TaskUnmetPredecessorVO(@NotNull RefTargetType type,
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String id,
        @NotNull String name, boolean deleted, @NotNull TaskStatus status) {
    }

    public record TaskVO(
        String taskId, String name, @JsonInclude(ALWAYS) ActivityTagRefVO activityTag,
        @JsonInclude(ALWAYS) String description, Priority priority, @JsonInclude(ALWAYS) LocalDate dueDate,
        @JsonInclude(ALWAYS) Integer estimatedMinutes, @JsonInclude(ALWAYS) String completionCriteria,
        @JsonInclude(ALWAYS) String executionScope, @JsonInclude(ALWAYS) String materials,
        @JsonInclude(ALWAYS) String steps,
        boolean needsReview, TaskStatus status, @JsonInclude(ALWAYS) Instant archivedAt,
        @JsonInclude(ALWAYS) LocalDate completedBusinessDate, @JsonInclude(ALWAYS) String phaseId,
        @JsonInclude(ALWAYS) PreviewRefVO parent,
        @JsonInclude(ALWAYS) PreviewRefVO root, DueHintVO dueHint, List<TaskField> lockedFields,
        List<TaskAction> allowedActions, List<TaskBlockedActionVO> blockedActions, String waitingFor) {

    }
}
