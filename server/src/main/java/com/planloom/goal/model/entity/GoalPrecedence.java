package com.planloom.goal.model.entity;

public record GoalPrecedence(long predecessorGoalId, long successorGoalId) {
}
