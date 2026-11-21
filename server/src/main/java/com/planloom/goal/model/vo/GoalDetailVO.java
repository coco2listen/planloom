package com.planloom.goal.model.vo;

import com.planloom.audit.model.vo.HistoryEntryVO;
import com.planloom.pendingchange.model.vo.PendingChangeVO;
import java.util.List;

/**
 * 目标详情的一次聚合读取。
 *
 * @author silas
 * @since 2026-11-20
 */
public record GoalDetailVO(GoalHeaderVO goal, List<PendingChangeVO> pendingChanges, List<PhaseVO> phases,
    List<MilestoneVO> milestones, GoalProgressVO progress, List<HistoryEntryVO> recentHistory) {
}
