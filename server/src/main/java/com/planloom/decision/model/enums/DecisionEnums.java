package com.planloom.decision.model.enums;

public interface DecisionEnums {
    public enum DecisionStatus {
        PENDING,
        CONFIRMED,
        SKIPPED
    }

    public enum LinkTargetType {
        GOAL,
        PHASE,
        TASK,
        RULE
    }
}
