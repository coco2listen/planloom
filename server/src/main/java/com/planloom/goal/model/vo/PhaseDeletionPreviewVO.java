package com.planloom.goal.model.vo;

import com.planloom.common.exception.DeletionBlockerVO;
import com.planloom.common.exception.PreviewRefVO;
import java.util.List;

/**
 * 阶段永久删除预览。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PhaseDeletionPreviewVO(String previewBasis, boolean deletable, List<DeletionBlockerVO> blockers,
    int conditionCount, List<RemovedPrecedenceVO> removedPrecedences, ResidualNoticeVO residue) {
    /** 将移除的阶段先后关系。 */
    public record RemovedPrecedenceVO(PreviewRefVO predecessor, PreviewRefVO successor) {
    }
}
