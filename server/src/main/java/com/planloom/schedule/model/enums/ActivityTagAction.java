package com.planloom.schedule.model.enums;

/**
 * 可针对活动标签执行的操作。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum ActivityTagAction {
    /**
     * 修改允许编辑的活动标签属性。
     */
    UPDATE,
    /**
     * 停用活动标签。
     */
    DISABLE,
    /**
     * 恢复启用活动标签。
     */
    ENABLE
}
