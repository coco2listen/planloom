package com.planloom.goal.model.vo;

public record DueHintVO(Kind kind, long days) {
    public enum Kind {
        OVERDUE,

        DUE_TODAY,

        DAYS_LEFT
    }
}
