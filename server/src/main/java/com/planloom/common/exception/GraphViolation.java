package com.planloom.common.exception;

import java.util.List;

/** 图约束错误的关系、原因及涉及的对象。 */
public record GraphViolation(Relation relation, Kind kind, List<String> path) {
    public enum Relation {
        TASK_DEPENDENCY, TASK_PARENT, PHASE_PRECEDENCE, DECISION_DEPENDENCY
    }

    public enum Kind {
        CYCLE, ANCESTOR, DESCENDANT
    }
}
