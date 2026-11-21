package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import com.planloom.task.model.enums.NotSchedulableReason;
import com.planloom.task.model.enums.SchedulabilityStatus;
import com.planloom.task.model.enums.TaskStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

/**
 * 一次只读事务中的任务详情聚合。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskDetailVO(
    TaskVO task, TaskStartedVO started, List<SubtaskVO> subtasks, SubtaskCountsVO subtaskCounts,
    List<PredecessorVO> predecessors, List<SuccessorVO> successors, List<TaskAttributionVO> attributions,
    boolean inheritedFromRoot, SchedulabilityVO schedulability, TaskInvestmentVO investment, TaskReviewVO review,
    List<Void> recentExecutionDays, int executionDayCount, @JsonInclude(ALWAYS) String executionHistoryNextCursor,
    List<Void> pendingChanges, List<Void> recentHistory) {

    /**
     * 任务本身及其后代的首个执行业务日期。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record TaskStartedVO(boolean started, @JsonInclude(ALWAYS) LocalDate firstExecutedDate) {
    }

    /**
     * 直接子任务的状态与本身有效投入。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record SubtaskVO(PreviewRefVO task, TaskStatus status, @JsonInclude(ALWAYS) Long ownActualSeconds) {
    }

    /**
     * 已完成及未取消的子任务数量。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record SubtaskCountsVO(long done, long total) {
    }

    /**
     * 前置任务的实际满足情况。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record PredecessorVO(PreviewRefVO task, TaskStatus status, boolean satisfied, boolean cancelled,
        UnmetReasonVO unmetReason) {
    }

    /**
     * MCP 记录的未满足原因及记录时间。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record UnmetReasonVO(String text, Instant recordedAt) {
    }

    /**
     * 直接依赖本任务的后续任务。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record SuccessorVO(PreviewRefVO task, TaskStatus status) {
    }

    /**
     * 任务当前归属的一条完整路径及其状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    @JsonInclude(ALWAYS)
    public record TaskAttributionVO(PreviewRefVO goal, Goal.Status goalStatus, PreviewRefVO phase,
        Phase.Status phaseStatus, PreviewRefVO milestone, Milestone.Status milestoneStatus, boolean pathValid) {
    }

    /**
     * 任务本身的排程结果；依赖不满足单独作为冲突处理。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record SchedulabilityVO(SchedulabilityStatus result, List<NotSchedulableReason> reasons) {
    }

    /**
     * 预计耗时及有效时段投入。
     *
     * @author silas
     * @since 2026-11-20
     */
    @JsonInclude(ALWAYS)
    public record TaskInvestmentVO(Integer estimatedMinutes, Long ownActualSeconds, Long includingSubtasksSeconds) {
    }

    /**
     * 是否要求在完成后复习及其序列。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record TaskReviewVO(boolean needsReview, boolean locked, List<Void> sequences) {
    }
}
