package com.planloom.task.model.enums;

/**
 * 任务的生命周期状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum TaskStatus {
    /** 待办。 */
    TODO,

    /** 已暂停。 */
    PAUSED,

    /** 已完成。 */
    COMPLETED,

    /** 已取消。 */
    CANCELLED
}
