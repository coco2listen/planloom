package com.planloom.decision.model.vo;

import com.planloom.decision.model.enums.DecisionStatus;

/**
 * 直接依赖决策的标识、当前问题与状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DecisionDependencyVO(String decisionId, String question, DecisionStatus status) {
}
