package com.planloom.goal.model.entity;

public record PhasePrecedence(long goalId, long predecessorPhaseId, long successorPhaseId) {
}
