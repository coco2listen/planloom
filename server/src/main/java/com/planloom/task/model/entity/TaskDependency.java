package com.planloom.task.model.entity;

public record TaskDependency(
    long taskId, long dependsOnTaskId, String unmetReason, Long unmetReasonAt, long createdAt) {
}
