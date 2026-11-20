package com.planloom.settings.model.enums;

/**
 * 使业务日期区间固定的记录类型。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum BusinessDayFixingKind {
    /** 草稿已引用该业务日期。 */
    DRAFT,
    /** 正式计划已引用该业务日期。 */
    FORMAL_PLAN,
    /** 执行时段已引用该业务日期。 */
    EXECUTION_SEGMENT,
    /** 计划外活动已引用该业务日期。 */
    UNPLANNED_ACTIVITY,
    /** 复习达标事实已引用该业务日期。 */
    REVIEW_PASS
}
