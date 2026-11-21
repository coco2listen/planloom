package com.planloom.goal.model.vo;

/**
 * 变更目标属性后仍待推进的关联对象数量。
 *
 * @author silas
 * @since 2026-11-20
 */
public record GoalImpactVO(long openMilestoneCount, long todoTaskCount) {
}
