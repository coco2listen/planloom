package com.planloom.settings.model.enums;

/**
 * 保存业务日期设置的处理结果。
 *
 * @author silas
 * @since 2026-11-23
 */
public enum BusinessDaySettingsOutcome {
    /** 替换初始配置并立即生效。 */
    IMMEDIATE,
    /** 保存一项尚未生效的配置。 */
    SCHEDULED,
    /** 取消尚未生效的配置。 */
    CANCELLED
}
