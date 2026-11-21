package com.planloom.pendingchange.model.enums;

/**
 * 待确认变更的生命周期。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum PendingChangeStatus {
    /** 待确认。 */
    PENDING,

    /** 已执行。 */
    APPLIED,

    /** 已拒绝。 */
    REJECTED,

    /** 已失效。 */
    INVALIDATED,

    /** 已被取代。 */
    SUPERSEDED
}
