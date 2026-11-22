package com.planloom.schedule.model.enums;

/**
 * 作息时段的覆盖问题类型。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum CoverageIssueKind {
    /**
     * 作息时段未覆盖的一段时间。
     */
    GAP,
    /** 时段没有正的实际时长。 */
    ZERO_LENGTH,
    /** 例外时段位于业务日区间之外。 */
    OUTSIDE_DAY,
    /**
     * 多个作息时段重叠的一段时间。
     */
    OVERLAP
}
