package com.planloom.execution.model.enums;

/**
 * 对排程时长或时机的一键反馈类型。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum QuickFeedbackKind {
    /**
     * 计划分配的时间不足。
     */
    TIME_SHORT,
    /**
     * 计划分配的时间过长。
     */
    TIME_LONG,
    /**
     * 当前时机不适合执行。
     */
    NOT_NOW
}
