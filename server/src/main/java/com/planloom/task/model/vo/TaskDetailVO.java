package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.execution.model.enums.ExecutionStatus;
import com.planloom.execution.model.vo.DispositionVO;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.execution.model.vo.ExecutionSegmentVO;
import com.planloom.execution.model.vo.QuickFeedbackVO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Phase;
import com.planloom.repetition.model.vo.ReviewSequenceVO;
import com.planloom.task.model.enums.NotSchedulableReason;
import com.planloom.task.model.enums.SchedulabilityStatus;
import com.planloom.task.model.enums.TaskStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

public record TaskDetailVO(
    TaskVO task, TaskStartedVO started, List<SubtaskVO> subtasks, SubtaskCountsVO subtaskCounts,
    List<PredecessorVO> predecessors, List<SuccessorVO> successors, List<TaskAttributionVO> attributions,
    SchedulabilityVO schedulability, TaskInvestmentVO investment, TaskReviewVO review,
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
