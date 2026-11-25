package com.planloom.dayplan.model.enums;

/**
 * 正式计划项可用或受限的操作。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum PlanItemAction {
    /**
     * 修改正式计划项的起止时段。
     */
    EDIT_TIME_RANGE,
    /**
     * 从正式计划中删除该计划项。
     */
    DELETE,
    /**
     * 开始为该记录计时。
     */
    START_TIMER,
    /**
     * 结束该记录正在进行的计时。
     */
    STOP_TIMER,
    /**
     * 修改计划项的执行状态。
     */
    CHANGE_STATUS,
    /**
     * 将计划项改为进行中受限，其他执行状态仍可修改。
     */
    MARK_IN_PROGRESS,
    /**
     * 同时完成计划项和关联任务。
     */
    COMPLETE_WITH_TASK,
    /**
     * 补录执行时段。
     */
    ADD_SEGMENT,
    /**
     * 编辑执行反馈。
     */
    EDIT_EXECUTION,
    /**
     * 编辑执行备注。
     */
    EDIT_NOTE,
    /**
     * 添加一条快捷反馈。
     */
    ADD_QUICK_FEEDBACK,
    /**
     * 确认关联复习轮次达标。
     */
    CONFIRM_REVIEW_PASS,
    /**
     * 撤销关联复习轮次的达标确认。
     */
    UNDO_REVIEW_PASS
}
