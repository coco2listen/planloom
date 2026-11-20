package com.planloom.dayplan.model.enums;

/**
 * 草稿计划项可比较的字段。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum DraftItemField {
    /**
     * 计划项的起止时段。
     */
    TIME_RANGE,
    /**
     * 计划项类型。
     */
    KIND,
    /**
     * 关联的任务。
     */
    TASK,
    /**
     * 关联的复习轮次。
     */
    REVIEW,
    /**
     * 关联的活动标签。
     */
    ACTIVITY_TAG
}
