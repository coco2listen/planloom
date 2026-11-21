package com.planloom.task.model.enums;

/**
 * 任务列表的排序字段。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum TaskSort {
    /** 期限。 */
    DUE_DATE,

    /** 优先级。 */
    PRIORITY,

    /** 最近执行。 */
    LAST_EXECUTED,

    /** 最近更新。 */
    UPDATED_AT,

    /** 名称。 */
    NAME
}
