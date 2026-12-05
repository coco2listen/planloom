package com.planloom.task.model.enums;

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
