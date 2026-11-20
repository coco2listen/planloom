package com.planloom.execution.model.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

public enum ExecutionStatus {
    NOT_STARTED,
    IN_PROGRESS,
    COMPLETED,
    INCOMPLETE;

    @JsonCreator
    public static ExecutionStatus fromValue(String value) {
        return valueOf(value);
    }
}
