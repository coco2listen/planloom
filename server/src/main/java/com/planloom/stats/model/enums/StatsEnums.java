package com.planloom.stats.model.enums;

public interface StatsEnums {
    public enum StatsCategoryKind {
        GOAL,
        PHASE,
        ACTIVITY_TAG,
        UNASSIGNED
    }

    public enum StatsDimension {
        GOAL,
        PHASE,
        ACTIVITY_TAG
    }

    public enum StatsFilterKind {
        ALL,
        UNASSIGNED,
        OBJECT
    }

    public enum StatsPeriod {
        DAY,
        WEEK,
        MONTH
    }
}
