package com.planloom.dayplan.model.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

/**
 * 区分任务计划项、复习计划项和生活计划项。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum PlanItemKind {
    /**
     * 对应任务的计划项。
     */
    TASK,
    /**
     * 对应复习轮次的计划项。
     */
    REVIEW,
    /**
     * 按活动标签安排的生活计划项。
     */
    LIFE;

    @JsonCreator
    public static PlanItemKind fromValue(String value) {
        return valueOf(value);
    }
}
