package com.planloom.dayplan.model.enums;

/**
 * 正式计划相邻版本中的计划项变更类型。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum PlanVersionChangeKind {
    /**
     * 新增计划项。
     */
    ADDED,
    /**
     * 移除计划项。
     */
    REMOVED,
    /**
     * 计划项的时段改变。
     */
    MOVED
}
