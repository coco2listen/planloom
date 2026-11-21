package com.planloom.goal.model.entity;

/** 同一目标内的有向阶段先后关系。 */
public record PhasePrecedence(long goalId, long predecessorPhaseId, long successorPhaseId) {
}
