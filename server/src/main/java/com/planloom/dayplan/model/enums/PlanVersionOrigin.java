package com.planloom.dayplan.model.enums;

/**
 * 正式计划版本的生成来源。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum PlanVersionOrigin {
    /**
     * 旧发布流程生成的首个正式计划版本。
     */
    PUBLISHED_FROM_DRAFT,
    /**
     * 直接创建正式计划时生成的首版。操作渠道记录于 change。
     */
    CREATED_DIRECTLY,
    /**
     * 编辑正式计划时生成的新版本。
     */
    PLAN_EDIT
}
