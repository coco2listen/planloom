package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record GoalWriteOutcomeVO(Outcome outcome, GoalHeaderVO goal) {
    public enum Outcome {
        APPLIED
    }
}
