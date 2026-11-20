package com.planloom.settings.model.enums;

/**
 * 业务日期操作受阻的原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum DayBlockReason {
    /** 业务日期已过去，计划层已冻结。 */
    PLAN_LAYER_FROZEN,
    /** 该业务日期还没有正式计划。 */
    NO_FORMAL_PLAN,
    /** 该业务日期尚未开始，不能写入执行事实。 */
    FUTURE_DATE,
    /** 该业务日期的复盘已经确认。 */
    REVIEW_ALREADY_CONFIRMED
}
