package com.planloom.decision.model.vo;

import com.planloom.decision.model.enums.DecisionStatus;

public record DecisionDependencyVO(String decisionId, String question, DecisionStatus status) {
}
