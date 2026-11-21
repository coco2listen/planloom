package com.planloom.repetition.model.enums;

/**
 * 复习序列的持久化状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum ReviewSequenceStatus {
    /** 进行中。 */
    ACTIVE,
    /** 已暂停。 */
    PAUSED,
    /** 已结束。 */
    ENDED,
    /** 已作废。 */
    VOIDED
}
