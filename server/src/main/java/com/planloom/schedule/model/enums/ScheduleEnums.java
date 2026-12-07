package com.planloom.schedule.model.enums;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public interface ScheduleEnums {
    public enum ActivityTagAction {
        UPDATE,
        DISABLE,
        ENABLE
    }

    public enum ActivityTagCategory {
        TASK,
        LIFE;

        @JsonCreator
        public static ActivityTagCategory fromValue(String value) {
            return valueOf(value);
        }
    }

    public enum ColorKey {
        STUDY("study"),
        REVIEW("review"),
        PRACTICE("practice"),
        WORK("work"),
        PLANNING("planning"),
        MEAL("meal"),
        EXERCISE("exercise"),
        SLEEP("sleep"),
        REST("rest"),
        FREE("free");

        private final String wireValue;

        ColorKey(String wireValue) {
            this.wireValue = wireValue;
        }

        @JsonValue
        public String wireValue() {
            return wireValue;
        }

        @JsonCreator
        public static ColorKey fromValue(String wireValue) {
            for (ColorKey color : values()) {
                if (color.wireValue.equals(wireValue)) {
                    return color;
                }
            }
            throw new IllegalArgumentException("Unexpected value '" + wireValue + "'");
        }
    }

    public enum CoverageIssueKind {
        GAP,
        ZERO_LENGTH,
        OUTSIDE_DAY,
        OVERLAP
    }

    public enum EffectiveScheduleSource {
        BASE_TEMPLATE,
        EXCEPTION,
        UNCONFIGURED,
        UNSCHEDULED,
        MIXED
    }
}
