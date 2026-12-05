package com.planloom.schedule.model.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

public enum ActivityTagCategory {
    TASK,
    LIFE;

    @JsonCreator
    public static ActivityTagCategory fromValue(String value) {
        return valueOf(value);
    }
}
