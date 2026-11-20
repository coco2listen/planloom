package com.planloom.settings.model.enums;

/**
 * 拟变更日界或业务时区后作息例外不再有效的原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum BusinessDayExceptionIssueKind {
    /** 时段没有正的实际时长。 */
    ZERO_LENGTH,
    /** 作息例外的时段相互重叠。 */
    OVERLAP,
    /** 相邻时段之间存在未覆盖区间。 */
    GAP,
    /** 时段整体未恰好覆盖业务日区间。 */
    NOT_COVERED,
    /** 时段的本地时刻或偏移无法在业务时区中解析。 */
    INVALID_OFFSET
}
