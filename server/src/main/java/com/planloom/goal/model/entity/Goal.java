package com.planloom.goal.model.entity;

import java.time.LocalDate;

/** 已持久化的目标属性。 */
public record Goal(
    long id, String name, String description, String currentLevel, String expectedOutcome,
    String completionCriteria, LocalDate deadlineDate, String resourceLimits, Priority priority, Status status,
    Long archivedAt, long version, long createdAt, long updatedAt) {
    public enum Priority {
        HIGH, MEDIUM, LOW
    }

    public enum Status {
        ACTIVE, PAUSED, COMPLETED, CANCELLED
    }
}
