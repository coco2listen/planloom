package com.planloom.goal.model.entity;

/**
 * 同一目标内的有向阶段先后关系。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PhasePrecedence(long goalId, long predecessorPhaseId, long successorPhaseId) {
}
