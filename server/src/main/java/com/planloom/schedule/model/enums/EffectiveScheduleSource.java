package com.planloom.schedule.model.enums;

/**
 * 业务日期有效作息的来源。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum EffectiveScheduleSource {
    /**
     * 取业务日期适用的周模板。
     */
    WEEK_TEMPLATE,
    /**
     * 取业务日期的整日作息例外。
     */
    EXCEPTION,
    /**
     * 该业务日期没有生效的周模板或作息例外。
     */
    NOT_CONFIGURED
}
