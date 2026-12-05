package com.planloom.dayplan.model.vo;

public record DependencyConflictDetailVO(String taskId, String taskName, boolean predecessorCancelled) {
}
