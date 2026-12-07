package com.planloom.execution.model.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

public interface ExecutionEnums {

    public enum ActivityExecutionResult {
        COMPLETED,
        INCOMPLETE
    }

    public enum DispositionKind {
        CONTINUE,
        DEFER,
        PAUSE,
        CANCEL;

        @JsonCreator
        public static DispositionKind fromValue(String value) {
            return valueOf(value);
        }
    }

    public enum ExecutionFact {
        STATUS,
        SEGMENT,
        QUICK_FEEDBACK,
        NOTE,
        ESTIMATED_PROGRESS,
        EXECUTION_POSITION,
        ISSUE,
        DISPOSITION
    }

    public enum ExecutionStatus {
        NOT_STARTED,
        IN_PROGRESS,
        COMPLETED,
        INCOMPLETE;

        @JsonCreator
        public static ExecutionStatus fromValue(String value) {
            return valueOf(value);
        }
    }

    public enum QuickFeedbackKind {
        TIME_SHORT,
        TIME_LONG,
        NOT_NOW
    }

    public enum SegmentOwnerType {
        PLAN_ITEM,
        UNPLANNED_ACTIVITY
    }

    public enum SegmentState {
        RUNNING,
        ENDED
    }

    public enum SegmentVoidSource {
        SELF,
        ACTIVITY
    }

    public enum UnplannedActivityAction {
        EDIT,
        EDIT_DISPOSITION,
        START_TIMER,
        STOP_TIMER,
        ADD_SEGMENT,
        VOID,
        RESTORE,
        DELETE,
        COMPLETE_TASK,
        CONFIRM_REVIEW_PASS,
        UNDO_REVIEW_PASS
    }

    public enum UnplannedActivityBlockReason {
        EXECUTION_DEPENDENCY_UNMET,
        TASK_DELETED,
        NOT_LINKED_TO_TASK,
        CARRIES_REVIEW_PASS,
        NOT_VOIDED,
        TIMER_RUNNING,
        LATER_ROUND_PASSED
    }
}
