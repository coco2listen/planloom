package com.planloom.settings.model.enums;

import com.fasterxml.jackson.annotation.JsonProperty;

public interface SettingsEnums {
    public enum BusinessDayExceptionIssueKind {
        ZERO_LENGTH,
        OVERLAP,
        GAP,
        NOT_COVERED,
        INVALID_OFFSET
    }

    public enum DayAction {
        CREATE_PLAN_ITEM,
        CREATE_UNPLANNED_ACTIVITY,
        ADJUST_SCHEDULE
    }

    public enum DayBlockReason {
        PLAN_LAYER_FROZEN,
        NO_FORMAL_PLAN,
        FUTURE_DATE
    }

    public enum DayRelation {
        PAST,
        TODAY,
        FUTURE
    }

    public enum HealthServiceName {
        @JsonProperty("planloom") PLANLOOM
    }

    public enum HealthStatus {
        UP
    }
}
