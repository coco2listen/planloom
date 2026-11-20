package com.planloom.schedule.model.enums;

/**
 * 周模板版本的生效状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum WeekTemplateVersionState {
    /**
     * 当前业务日正在使用的周模板版本。
     */
    CURRENT,
    /**
     * 生效业务日期晚于当前业务日期的版本。
     */
    PENDING,
    /**
     * 已被后续生效版本替代的周模板版本。
     */
    PAST
}
