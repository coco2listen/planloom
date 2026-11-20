package com.planloom.dayplan.model.enums;

/**
 * 计划项排程冲突的分类。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SchedulingConflictType {
    /**
     * 计划项的时段相互重叠。
     */
    TIME_OVERLAP,
    /**
     * 排程超出可分配预算。
     */
    CAPACITY_EXCEEDED,
    /**
     * 任务依赖尚未满足。
     */
    DEPENDENCY_UNMET,
    /**
     * 计划项侵占固定占用时段。
     */
    FIXED_OCCUPATION,
    /**
     * 计划项侵占睡眠或自由时间。
     */
    SLEEP_OR_FREE_TIME,
    /**
     * 排程缺少所需的休息间隔。
     */
    MISSING_BREAK,
    /**
     * 计划项关联的内容当前不可排程。
     */
    NOT_SCHEDULABLE
}
