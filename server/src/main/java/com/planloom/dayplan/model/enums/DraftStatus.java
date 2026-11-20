package com.planloom.dayplan.model.enums;

/**
 * 草稿在审核流程中的状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum DraftStatus {
    /**
     * 当前可供审核的草稿。
     */
    ACTIVE,
    /**
     * 草稿已发布为正式计划。
     */
    PUBLISHED,
    /**
     * 草稿已被拒绝并保存在历史中。
     */
    REJECTED
}
