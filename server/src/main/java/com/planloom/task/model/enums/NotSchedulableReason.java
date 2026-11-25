package com.planloom.task.model.enums;

/**
 * 任务不具备排程条件的原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum NotSchedulableReason {
    /** 任务已暂停。 */
    TASK_PAUSED,

    /** 任务已取消。 */
    TASK_CANCELLED,

    /** 任务已完成。 */
    TASK_COMPLETED,

    /** 上级任务已暂停或已取消。 */
    ANCESTOR_PAUSED_OR_CANCELLED,

    /** 没有完整有效的目标归属路径。 */
    NO_ACTIVE_ATTRIBUTION_PATH,

    /** 至少一个直接前置任务尚未完成。 */
    DEPENDENCY_UNMET,

    /** 复习不可排程。 */
    REVIEW_NOT_SCHEDULABLE
}
