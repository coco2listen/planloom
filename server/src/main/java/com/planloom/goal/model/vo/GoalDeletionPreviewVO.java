package com.planloom.goal.model.vo;

import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.PreviewRefVO;
import java.util.List;

/**
 * 目标永久删除的预览。
 *
 * @author silas
 * @since 2026-11-21
 */
public record GoalDeletionPreviewVO(String previewBasis, boolean deletable, List<DeletionBlockerVO> blockers,
    List<PreviewRefVO> phases, List<PreviewRefVO> milestones, int conditionCount,
    List<PreviewRefVO> exclusiveTasksToDelete, List<PreviewRefVO> tasksKeepingOtherGoals,
    List<SharedTaskAttributionVO> sharedTaskAttributions, List<PreviewRefVO> rulesToDisable,
    List<PreviewRefVO> rulesWithReducedScope, ResidualNoticeVO residue) {
}
