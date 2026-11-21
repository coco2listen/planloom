package com.planloom.goal.model.vo;

import java.util.List;

/**
 * 组合筛选后的目标列表。
 *
 * @author silas
 * @since 2026-11-20
 */
public record GoalListVO(List<GoalListItemVO> items, int total) {
}
