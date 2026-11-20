package com.planloom.execution.model.enums;

/**
 * 执行时段被作废的触发来源。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SegmentVoidSource {
    /**
     * 单独作废该执行时段。
     */
    SELF,
    /**
     * 随其归属的计划外活动一并作废。
     */
    ACTIVITY
}
