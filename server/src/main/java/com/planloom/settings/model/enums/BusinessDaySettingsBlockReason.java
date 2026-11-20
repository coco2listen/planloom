package com.planloom.settings.model.enums;

/**
 * 业务日期设置操作受阻的原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum BusinessDaySettingsBlockReason {
    /** 已有待生效变更，暂不能再提交一项。 */
    SCHEDULED_CHANGE_EXISTS
}
