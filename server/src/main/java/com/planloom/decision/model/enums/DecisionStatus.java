package com.planloom.decision.model.enums;

/**
 * 决策状态，按规则页分组顺序排列。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum DecisionStatus {
    /** 等待规划处理。 */
    PENDING,
    /** 已有确定的规划结论。 */
    CONFIRMED,
    /** 已跳过该问题。 */
    SKIPPED
}
