package com.planloom.task.model.vo;

import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.vo.ResidualNoticeVO;
import java.util.List;

/**
 * 任务永久删除的预览。
 *
 * @author silas
 * @since 2026-11-21
 */
public record TaskDeletionPreviewVO(String previewBasis, boolean deletable, List<DeletionBlockerVO> blockers,
    List<PreviewRefVO> attributionGoals, ResidualNoticeVO residue, Integer noteCount) {
}
