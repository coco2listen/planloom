package com.planloom.schedule.model.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

/**
 * 活动标签所属的类别。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum ActivityTagCategory {
    /**
     * 可用于任务排程的活动标签。
     */
    TASK,
    /**
     * 用于生活活动的标签，其作息时段不可分配给任务。
     */
    LIFE;

    @JsonCreator
    public static ActivityTagCategory fromValue(String value) {
        return valueOf(value);
    }
}
