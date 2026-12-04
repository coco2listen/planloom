package com.planloom.dayreview.model.enums;

/**
 * 业务日备注在后续规划中的用途。
 *
 * @author silas
 * @since 2026-12-03
 */
public enum DayNoteKind {
    /** 一次发生的事实。 */
    FACT,
    /** 只适用于该业务日期的需求。 */
    DATE_REQUIREMENT,
    /** 可用于相关估算的经验。 */
    EXPERIENCE
}
