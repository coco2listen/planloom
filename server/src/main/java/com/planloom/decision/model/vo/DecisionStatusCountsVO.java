package com.planloom.decision.model.vo;

/**
 * 决策的三个状态分组及其条目数。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DecisionStatusCountsVO(long pending, long confirmed, long skipped) {
}
