package com.planloom.settings.model.enums;

/**
 * 业务日期设置变更无法应用的原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum BusinessDayChangeBlockReason {
    /** 已有尚未生效的业务日期设置变更。 */
    SCHEDULED_CHANGE_EXISTS,
    /** 拟定的日界与业务时区和当前配置相同。 */
    NO_CHANGE,
    /** 按拟定配置解析后存在无效的作息例外。 */
    SCHEDULE_EXCEPTION_INVALID,
    /** 拟定配置会产生无效的业务日区间或过渡日已开始。 */
    INVALID_INTERVAL
}
