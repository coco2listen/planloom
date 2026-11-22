package com.planloom.settings.model.enums;

/**
 * 拟变更的业务日期设置需要延后生效的原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum BusinessDayChangeDelayReason {
    /** 尚未固化任何业务日，立即替换初始设置。 */
    INITIAL_REPLACEMENT,
    /** 当前业务日已开始，最早从下一业务日期生效。 */
    CURRENT_DAY_STARTED,
    /** 已有固化日期，生效日需延后到最后一个固化日期之后。 */
    BUSINESS_DAY_FIXED
}
