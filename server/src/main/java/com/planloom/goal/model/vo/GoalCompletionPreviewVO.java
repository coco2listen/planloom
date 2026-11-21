package com.planloom.goal.model.vo;

import com.planloom.common.exception.PreviewRefVO;
import java.util.List;

/**
 * 确认目标完成前仍未结束的关联对象。
 *
 * @author silas
 * @since 2026-11-20
 */
public record GoalCompletionPreviewVO(String previewBasis, List<PreviewRefVO> openMilestones,
    List<PreviewRefVO> activePhases, List<PreviewRefVO> todoTasks) {
}
