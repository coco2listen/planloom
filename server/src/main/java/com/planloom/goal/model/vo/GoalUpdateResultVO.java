package com.planloom.goal.model.vo;

/**
 * 当前目标属性与本次属性变更的影响提示。
 *
 * @author silas
 * @since 2026-11-20
 */
public record GoalUpdateResultVO(GoalHeaderVO goal, GoalImpactVO impact) {
}
