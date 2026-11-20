package com.planloom.settings.model.enums;

/**
 * 拟变更日界或业务时区后作息例外不再有效的原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum BusinessDayExceptionIssueKind {
    ZERO_LENGTH,
    OVERLAP,
    GAP,
    NOT_COVERED,
    INVALID_OFFSET
}
