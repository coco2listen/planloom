package com.planloom.goal.model.entity;

/** 目标路线的一个阶段。 */
public record Phase(
    long id, long goalId, String name, String description, Status status, Long completedAt, Long skipConfirmedAt,
    int displayOrder, long version, long createdAt, long updatedAt) {
    public enum Status {
        NOT_STARTED, IN_PROGRESS, COMPLETED, CANCELLED
    }
}
