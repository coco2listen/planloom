package com.planloom.execution.model.enums;

/**
 * 执行时段的归属类型。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SegmentOwnerType {
    /**
     * 时段归属于正式计划项。
     */
    PLAN_ITEM,
    /**
     * 时段归属于计划外活动。
     */
    UNPLANNED_ACTIVITY
}
