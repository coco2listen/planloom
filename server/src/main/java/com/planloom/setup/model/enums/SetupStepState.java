package com.planloom.setup.model.enums;

/**
 * 初始化步骤的执行状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SetupStepState {
    /** 步骤尚未开始。 */
    PENDING,
    /** 步骤正在执行。 */
    RUNNING,
    /** 步骤已完成。 */
    DONE,
    /** 步骤执行失败。 */
    FAILED,
    /** 步骤在完成前中断。 */
    INTERRUPTED
}
