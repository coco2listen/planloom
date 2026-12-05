package com.planloom.task.model.enums;

import java.util.Arrays;
import java.util.List;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public enum TaskField {
    NAME("name"),

    ACTIVITY_TAG("activityTag"),

    DESCRIPTION("description"),

    PRIORITY("priority"),

    DUE_DATE("dueDate"),

    ESTIMATED_MINUTES("estimatedMinutes"),

    COMPLETION_CRITERIA("completionCriteria"),

    EXECUTION_SCOPE("executionScope"),

    WAITING_FOR("waitingFor"),

    MATERIALS("materials"),

    STEPS("steps"),

    NEEDS_REVIEW("needsReview");

    private final String editName;

    public static List<TaskField> lockedAt(TaskStatus status) {
        return Arrays.stream(values()).filter(field -> field.locked(status)).toList();
    }

    private boolean locked(TaskStatus status) {
        return switch (this) {
            case COMPLETION_CRITERIA, EXECUTION_SCOPE, MATERIALS, STEPS ->
                status == TaskStatus.CANCELLED || status == TaskStatus.COMPLETED;
            case NEEDS_REVIEW -> status == TaskStatus.COMPLETED;
            default -> false;
        };
    }
}
