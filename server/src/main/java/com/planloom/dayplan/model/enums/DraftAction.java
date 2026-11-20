package com.planloom.dayplan.model.enums;

/**
 * 草稿级别的审核操作。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum DraftAction {
    /**
     * 新增草稿计划项。
     */
    CREATE_ITEM,
    /**
     * 将草稿发布为正式计划。
     */
    PUBLISH,
    /**
     * 拒绝该草稿。
     */
    REJECT
}
