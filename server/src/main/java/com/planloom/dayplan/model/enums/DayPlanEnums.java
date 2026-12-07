package com.planloom.dayplan.model.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

public interface DayPlanEnums {
    public enum PlanItemAction {
        EDIT_TIME_RANGE,
        DELETE,
        START_TIMER,
        STOP_TIMER,
        CHANGE_STATUS,
        MARK_IN_PROGRESS,
        COMPLETE_WITH_TASK,
        ADD_SEGMENT,
        EDIT_EXECUTION,
        EDIT_NOTE,
        ADD_QUICK_FEEDBACK,
        CONFIRM_REVIEW_PASS,
        UNDO_REVIEW_PASS
    }

    public enum PlanItemBlockReason {
        EXECUTION_DEPENDENCY_UNMET,
        TASK_DELETED,
        HAS_EXECUTION_FACTS,
        PLAN_ITEM_TIME_RANGE_LOCKED,
        PLAN_LAYER_FROZEN,
        FUTURE_DATE_NOTE_ONLY,
        EXECUTION_NOT_RESUMED,
        NOT_LINKED_TO_TASK,
        LATER_ROUND_PASSED
    }

    public enum PlanItemKind {
        TASK,
        REVIEW,
        LIFE;

        @JsonCreator
        public static PlanItemKind fromValue(String value) {
            return valueOf(value);
        }
    }

    public enum PlanWorkIntent {
        OUTCOME,
        PARTICIPATION
    }

    public enum SchedulingConflictType {
        TIME_OVERLAP,
        CAPACITY_EXCEEDED,
        DEPENDENCY_UNMET,
        FIXED_OCCUPATION,
        SLEEP_OR_FREE_TIME,
        MISSING_BREAK,
        NOT_SCHEDULABLE
    }
}
