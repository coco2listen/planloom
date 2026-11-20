package com.planloom.execution.model.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

public enum DispositionKind {
    CONTINUE,
    DEFER,
    PAUSE,
    CANCEL;

    @JsonCreator
    public static DispositionKind fromValue(String value) {
        return valueOf(value);
    }
}
