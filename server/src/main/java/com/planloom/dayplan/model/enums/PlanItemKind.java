package com.planloom.dayplan.model.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

public enum PlanItemKind {
    TASK,
    REVIEW,
    LIFE;

    @JsonCreator
    public static PlanItemKind fromValue(String value) {
        return valueOf(value);
    }
}
