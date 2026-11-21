package com.planloom.goal.model.vo;

import java.util.List;

/** 目标详情的一次聚合读取。 */
public record GoalDetailVO(GoalHeaderVO goal, List<PendingChangeSummaryVO> pendingChanges, List<PhaseVO> phases,
    List<MilestoneVO> milestones, GoalProgressVO progress, List<GoalHistoryEntryVO> recentHistory) {
}
