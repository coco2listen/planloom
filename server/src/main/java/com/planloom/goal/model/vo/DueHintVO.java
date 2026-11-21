package com.planloom.goal.model.vo;

/**
 * 相对于当前业务日期的截止提示。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DueHintVO(Kind kind, long days) {
    /**
     * 截止提示类型。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Kind {
        /** 已逾期。 */
        OVERDUE,

        /** 今天到期。 */
        DUE_TODAY,

        /** 剩余天数。 */
        DAYS_LEFT
    }
}
