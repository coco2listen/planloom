package com.planloom.task.model.enums;

/**
 * 后端判定的任务排程状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SchedulabilityStatus {
    /** 可以安排任务。 */
    SCHEDULABLE,
    /** 可以安排复习轮次。 */
    REVIEW_SCHEDULABLE,
    /** 已完成或已取消，且没有可排程复习。 */
    NOT_PARTICIPATING,
    /** 有可说明的排程阻断。 */
    NOT_SCHEDULABLE
}
