package com.planloom.task.model.enums;

import java.util.Arrays;
import java.util.List;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

public interface TaskEnums {
    public enum NotSchedulableReason {
        TASK_PAUSED,
        TASK_CANCELLED,
        TASK_COMPLETED,
        ANCESTOR_PAUSED_OR_CANCELLED,
        NO_ACTIVE_ATTRIBUTION_PATH,
        DEPENDENCY_UNMET,
        PHASE_PRECEDENCE_UNMET,
        GOAL_PRECEDENCE_UNMET,
        REVIEW_NOT_SCHEDULABLE
    }

    public enum SchedulabilityStatus {
        SCHEDULABLE,
        REVIEW_SCHEDULABLE,
        NOT_PARTICIPATING,
        NOT_SCHEDULABLE
    }

    public enum StartedFilter {
        STARTED,
        NOT_STARTED
    }

    public enum TaskAction {
        UPDATE_DETAILS,
        PAUSE,
        RESUME,
        CANCEL,
        RESTORE,
        COMPLETE,
        UNDO_COMPLETION,
        ARCHIVE,
        UNARCHIVE,
        DELETE,
        CORRECT_ATTRIBUTION;

        public TaskStatus transitionFrom(TaskStatus status) {
            return switch (this) {
                case PAUSE -> status == TaskStatus.TODO ? TaskStatus.PAUSED : null;
                case RESUME -> status == TaskStatus.PAUSED ? TaskStatus.TODO : null;
                case CANCEL -> status == TaskStatus.TODO || status == TaskStatus.PAUSED ? TaskStatus.CANCELLED : null;
                case RESTORE -> status == TaskStatus.CANCELLED ? TaskStatus.TODO : null;
                default -> null;
            };
        }
    }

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

    public enum TaskNoteKind {
        FACT,
        EXPERIENCE
    }

    public enum TaskSort {
        DUE_DATE,
        PRIORITY,
        LAST_EXECUTED,
        UPDATED_AT,
        NAME
    }

    public enum TaskStatus {
        TODO,
        PAUSED,
        COMPLETED,
        CANCELLED
    }

    public enum TaskStatusFilter {
        TODO,
        PAUSED,
        COMPLETED,
        CANCELLED,
        ALL
    }
}
