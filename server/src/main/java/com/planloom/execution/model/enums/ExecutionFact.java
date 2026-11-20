package com.planloom.execution.model.enums;

/**
 * 限制计划层编辑的有效执行事实类型。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum ExecutionFact {
    /**
     * 已记录执行状态。
     */
    STATUS,
    /**
     * 已记录执行时段。
     */
    SEGMENT,
    /**
     * 已记录快捷反馈。
     */
    QUICK_FEEDBACK,
    /**
     * 已记录执行备注。
     */
    NOTE,
    /**
     * 已记录估计进度。
     */
    ESTIMATED_PROGRESS,
    /**
     * 已记录执行位置。
     */
    EXECUTION_POSITION,
    /**
     * 已记录遇到的问题。
     */
    ISSUE,
    /**
     * 已记录处置意愿。
     */
    DISPOSITION
}
