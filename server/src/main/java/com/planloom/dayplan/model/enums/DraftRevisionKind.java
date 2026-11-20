package com.planloom.dayplan.model.enums;

/**
 * 草稿修订的生成渠道和用途。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum DraftRevisionKind {
    /**
     * AI 初次生成的草稿修订。
     */
    AI_GENERATED,
    /**
     * AI 整份替换已有草稿产生的修订。
     */
    AI_UPDATED,
    /**
     * 从 Web 编辑草稿产生的修订。
     */
    WEB_EDIT
}
