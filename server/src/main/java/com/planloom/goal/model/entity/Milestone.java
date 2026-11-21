package com.planloom.goal.model.entity;

import java.time.LocalDate;

/** 直接归属目标的里程碑。 */
public record Milestone(
    long id, long goalId, Long phaseId, String name, String description, LocalDate expectedDate,
    Status status, Long achievedAt, long version, long createdAt, long updatedAt) {
    public enum Status {
        NOT_ACHIEVED, PAUSED, ACHIEVED, CANCELLED
    }
}
