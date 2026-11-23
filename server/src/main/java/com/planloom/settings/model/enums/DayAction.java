package com.planloom.settings.model.enums;

/**
 * 可针对业务日期执行的操作。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum DayAction {
    /** 在正式计划中创建计划项。 */
    CREATE_PLAN_ITEM,
    /** 记录计划外活动。 */
    CREATE_UNPLANNED_ACTIVITY,
    /** 确认该业务日期的复盘。 */
    CONFIRM_REVIEW,
    /** 调整该业务日期的作息例外。 */
    ADJUST_SCHEDULE
}
