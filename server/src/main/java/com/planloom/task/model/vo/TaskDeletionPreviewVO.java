package com.planloom.task.model.vo;

import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.PreviewRefVO;
import java.util.List;

/**
 * 任务永久删除的预览。
 *
 * @author silas
 * @since 2026-11-21
 */
public record TaskDeletionPreviewVO(boolean deletable, List<DeletionBlockerVO> blockers,
    List<PreviewRefVO> attributionGoals, Integer noteCount) {
}
