package com.planloom.execution.model.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

/**
 * 计划项执行层的进展状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum ExecutionStatus {
    /**
     * 计划项尚未开始。
     */
    NOT_STARTED,
    /**
     * 计划项正在执行。
     */
    IN_PROGRESS,
    /**
     * 计划项已完成。
     */
    COMPLETED,
    /**
     * 本次执行未完成计划项。
     */
    INCOMPLETE;

    @JsonCreator
    public static ExecutionStatus fromValue(String value) {
        return valueOf(value);
    }
}
