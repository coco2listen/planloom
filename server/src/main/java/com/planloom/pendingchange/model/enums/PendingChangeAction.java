package com.planloom.pendingchange.model.enums;

/**
 * Web 可以处理提议的动作。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum PendingChangeAction {
    /** 确认执行。 */
    CONFIRM,

    /** 拒绝。 */
    REJECT,

    /** 重新校验。 */
    REVALIDATE
}
