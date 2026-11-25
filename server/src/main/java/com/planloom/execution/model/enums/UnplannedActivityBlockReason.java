package com.planloom.execution.model.enums;

/**
 * 计划外活动操作受限的原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum UnplannedActivityBlockReason {
    /**
     * 关联普通任务的直接前置任务尚未完成。
     */
    EXECUTION_DEPENDENCY_UNMET,
    /**
     * 历史记录关联的任务已删除，不能开始执行。
     */
    TASK_DELETED,
    /**
     * 未关联任务，无法执行该任务操作。
     */
    NOT_LINKED_TO_TASK,
    /**
     * 活动承载复习达标记录，不能执行该操作。
     */
    CARRIES_REVIEW_PASS,
    /**
     * 活动尚未作废，不能永久删除。
     */
    NOT_VOIDED,
    /**
     * 活动仍有正在进行的计时。
     */
    TIMER_RUNNING,
    /**
     * 后续复习轮次已经达标。
     */
    LATER_ROUND_PASSED
}
