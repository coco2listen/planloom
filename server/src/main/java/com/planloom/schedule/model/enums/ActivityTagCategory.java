package com.planloom.schedule.model.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

/**
 * 活动标签所属的类别。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum ActivityTagCategory {
    TASK,
    LIFE;

    @JsonCreator
    public static ActivityTagCategory fromValue(String value) {
        return valueOf(value);
    }
}
