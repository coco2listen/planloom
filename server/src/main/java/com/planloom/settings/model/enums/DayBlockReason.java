package com.planloom.settings.model.enums;

/**
 * 业务日期操作受阻的原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum DayBlockReason {
    PLAN_LAYER_FROZEN,
    NO_FORMAL_PLAN,
    FUTURE_DATE,
    REVIEW_ALREADY_CONFIRMED
}
