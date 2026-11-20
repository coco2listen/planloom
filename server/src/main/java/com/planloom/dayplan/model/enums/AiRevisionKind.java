package com.planloom.dayplan.model.enums;

/**
 * 最近一次 AI 修订是初次生成还是更新。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum AiRevisionKind {
    /**
     * AI 首次生成草稿。
     */
    GENERATED,
    /**
     * AI 更新已有草稿。
     */
    UPDATED
}
