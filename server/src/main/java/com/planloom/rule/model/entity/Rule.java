package com.planloom.rule.model.entity;

import java.time.LocalDate;

/**
 * 规则的当前内容和持久化状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public record Rule(long id, String body, LocalDate dateFrom, LocalDate dateTo, Status status,
    DisabledReason disabledReason, long version, long createdAt, long updatedAt) {
    /**
     * 规则的持久化启停状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Status {
        /** 未停用。 */
        ACTIVE,
        /** 已停用。 */
        DISABLED
    }

    /**
     * 规则停用时记录的原因。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum DisabledReason {
        /** 用户确认停用。 */
        USER,
        /** 永久删除目标后适用目标集合清空。 */
        GOAL_SCOPE_EMPTIED
    }
}
