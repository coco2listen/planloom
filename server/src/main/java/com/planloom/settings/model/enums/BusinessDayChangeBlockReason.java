package com.planloom.settings.model.enums;

/**
 * 业务日期设置变更无法应用的原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum BusinessDayChangeBlockReason {
    SCHEDULED_CHANGE_EXISTS,
    NO_CHANGE,
    SCHEDULE_EXCEPTION_INVALID,
    INVALID_INTERVAL
}
