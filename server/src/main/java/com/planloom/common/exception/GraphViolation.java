package com.planloom.common.exception;

import java.util.List;

public record GraphViolation(Relation relation, Kind kind, List<String> path) {
    public enum Relation {
        TASK_DEPENDENCY,
        TASK_PARENT,
        PHASE_PRECEDENCE,
        GOAL_PRECEDENCE,
        CROSS_LAYER_DEPENDENCY,
        DECISION_DEPENDENCY
    }

    public enum Kind {
        CYCLE,
        ANCESTOR,
        DESCENDANT
    }
}
