package com.planloom.execution.model.enums;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

/**
 * 可从删除元数据核实的执行对象。备注删除只涉及指定字段。
 *
 * @author silas
 * @since 2026-12-03
 */
@Getter
@RequiredArgsConstructor
public enum ExecutionDeletionTarget {
    /** 执行时段。 */
    EXECUTION_SEGMENT("EXECUTION_SEGMENT", null),
    /** 计划外活动。 */
    UNPLANNED_ACTIVITY("UNPLANNED_ACTIVITY", null),
    /** 快捷反馈。 */
    QUICK_FEEDBACK("QUICK_FEEDBACK", null),
    /** 计划项执行备注，标识是计划项 ID。 */
    PLAN_ITEM_NOTE("PLAN_ITEM_EXECUTION", "note"),
    /** 计划外活动备注，标识是活动 ID。 */
    UNPLANNED_ACTIVITY_NOTE("UNPLANNED_ACTIVITY", "note");

    private final String entityType;
    private final String fieldName;
}
