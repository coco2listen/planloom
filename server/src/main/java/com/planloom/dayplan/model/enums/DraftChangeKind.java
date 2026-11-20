package com.planloom.dayplan.model.enums;

/**
 * 草稿中计划项之间的差异类型。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum DraftChangeKind {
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
    MOVED,
    /**
     * 计划项的其他可比较字段改变。
     */
    FIELD_CHANGED
}
