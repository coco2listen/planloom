package com.planloom.execution.model.enums;

/**
 * 计划外活动可用或受限的执行操作。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum UnplannedActivityAction {
    /**
     * 编辑计划外活动的执行信息。
     */
    EDIT,
    /**
     * 编辑活动的处置意愿。
     */
    EDIT_DISPOSITION,
    /**
     * 开始为该记录计时。
     */
    START_TIMER,
    /**
     * 结束该记录正在进行的计时。
     */
    STOP_TIMER,
    /**
     * 补录执行时段。
     */
    ADD_SEGMENT,
    /**
     * 作废计划外活动。
     */
    VOID,
    /**
     * 恢复已作废的计划外活动。
     */
    RESTORE,
    /**
     * 永久删除已作废的计划外活动。
     */
    DELETE,
    /**
     * 完成计划外活动关联的任务。
     */
    COMPLETE_TASK,
    /**
     * 确认关联复习轮次达标。
     */
    CONFIRM_REVIEW_PASS,
    /**
     * 撤销关联复习轮次的达标确认。
     */
    UNDO_REVIEW_PASS
}
