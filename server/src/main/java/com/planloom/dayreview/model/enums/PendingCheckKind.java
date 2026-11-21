package com.planloom.dayreview.model.enums;

/**
 * 复盘中提示核对的执行情况。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum PendingCheckKind {
    /** 归属于所选业务日期的运行中计时。 */
    RUNNING_TIMER,
    /** 未结束执行状态且没有运行中计时的计划项。 */
    IN_PROGRESS_ITEM
}
