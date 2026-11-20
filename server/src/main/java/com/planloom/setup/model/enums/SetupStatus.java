package com.planloom.setup.model.enums;

/**
 * 初始化任务的状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum SetupStatus {
    /** 尚未提交初始化任务。 */
    NOT_STARTED,
    /** 初始化任务正在处理。 */
    IN_PROGRESS,
    /** 初始化任务遇到错误并停止。 */
    FAILED,
    /** 先前的初始化任务未完成，可重新检查并接续。 */
    INTERRUPTED,
    /** 规划空间已初始化，数据库已启用。 */
    COMPLETED
}
