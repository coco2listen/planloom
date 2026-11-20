package com.planloom.dayplan.model.enums;

public enum SchedulingConflictType {
    TIME_OVERLAP,
    CAPACITY_EXCEEDED,
    DEPENDENCY_UNMET,
    FIXED_OCCUPATION,
    SLEEP_OR_FREE_TIME,
    MISSING_BREAK,
    NOT_SCHEDULABLE
}
