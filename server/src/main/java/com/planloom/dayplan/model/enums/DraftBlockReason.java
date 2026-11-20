package com.planloom.dayplan.model.enums;

/**
 * 草稿级操作受限的原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum DraftBlockReason {
    /**
     * 草稿仍有未解决的排程冲突。
     */
    UNRESOLVED_CONFLICTS,
    /**
     * 尚未配置该日的有效作息。
     */
    SCHEDULE_NOT_CONFIGURED,
    /**
     * 草稿所属业务日已经结束。
     */
    EXPIRED
}
