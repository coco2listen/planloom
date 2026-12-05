package com.planloom.task.model.vo;

import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.PreviewRefVO;
import java.util.List;

public record TaskDeletionPreviewVO(boolean deletable, List<DeletionBlockerVO> blockers,
    List<PreviewRefVO> attributionGoals, Integer noteCount) {
}
