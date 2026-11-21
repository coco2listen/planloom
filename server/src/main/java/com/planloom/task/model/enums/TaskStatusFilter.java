package com.planloom.task.model.enums;

/**
 * 任务列表的状态筛选。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum TaskStatusFilter {
    /** 待办。 */
    TODO,

    /** 已暂停。 */
    PAUSED,

    /** 已完成。 */
    COMPLETED,

    /** 已取消。 */
    CANCELLED,

    /** 不限制状态。 */
    ALL
}
