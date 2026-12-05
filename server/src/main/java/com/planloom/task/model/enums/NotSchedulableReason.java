package com.planloom.task.model.enums;

public enum NotSchedulableReason {
    TASK_PAUSED,

    TASK_CANCELLED,

    TASK_COMPLETED,

    ANCESTOR_PAUSED_OR_CANCELLED,

    NO_ACTIVE_ATTRIBUTION_PATH,

    DEPENDENCY_UNMET,

    REVIEW_NOT_SCHEDULABLE
}
