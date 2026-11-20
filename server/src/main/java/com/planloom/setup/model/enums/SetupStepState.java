package com.planloom.setup.model.enums;

/**
 * 初始化步骤的执行状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SetupStepState {
    PENDING,
    RUNNING,
    DONE,
    FAILED,
    INTERRUPTED
}
