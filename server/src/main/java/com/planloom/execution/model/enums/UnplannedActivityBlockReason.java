package com.planloom.execution.model.enums;

public enum UnplannedActivityBlockReason {
    EXECUTION_DEPENDENCY_UNMET,
    TASK_DELETED,
    NOT_LINKED_TO_TASK,
    CARRIES_REVIEW_PASS,
    NOT_VOIDED,
    TIMER_RUNNING,
    LATER_ROUND_PASSED
}
