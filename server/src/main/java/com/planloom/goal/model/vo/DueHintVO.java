package com.planloom.goal.model.vo;

/** 相对于当前业务日期的截止提示。 */
public record DueHintVO(Kind kind, long days) {
    public enum Kind {
        OVERDUE, DUE_TODAY, DAYS_LEFT
    }
}
