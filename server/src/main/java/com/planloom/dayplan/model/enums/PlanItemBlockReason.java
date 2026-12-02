package com.planloom.dayplan.model.enums;

/**
 * 正式计划项操作受限的原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum PlanItemBlockReason {
    /**
     * 关联普通任务的直接前置任务尚未完成。
     */
    EXECUTION_DEPENDENCY_UNMET,
    /**
     * 历史记录关联的任务已删除，不能开始执行。
     */
    TASK_DELETED,
    /**
     * 已存在有效执行事实，禁止更改计划层。
     */
    HAS_EXECUTION_FACTS,
    /**
     * 计划项首次执行后锁定原定时段。
     */
    PLAN_ITEM_TIME_RANGE_LOCKED,
    /**
     * 业务日已结束，计划层已冻结。
     */
    PLAN_LAYER_FROZEN,
    /**
     * 未来业务日只允许编辑执行备注。
     */
    FUTURE_DATE_NOTE_ONLY,
    /**
     * 尚未恢复执行，相关执行操作受限。
     */
    EXECUTION_NOT_RESUMED,
    /**
     * 未关联任务，无法执行该任务操作。
     */
    NOT_LINKED_TO_TASK,
    /**
     * 后续复习轮次已经达标。
     */
    LATER_ROUND_PASSED
}
