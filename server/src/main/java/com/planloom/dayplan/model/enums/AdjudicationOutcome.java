package com.planloom.dayplan.model.enums;

/**
 * AI 再次排程时对 Web 编辑的采纳结果。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum AdjudicationOutcome {
    /**
     * AI 调整了 Web 编辑的值。
     */
    AI_CHANGED_WEB_EDIT,
    /**
     * AI 保留了 Web 编辑的值。
     */
    AI_KEPT_WEB_EDIT
}
