package com.planloom.goal.model.vo;

import com.planloom.common.exception.DeletionBlockerVO;
import java.util.List;

/**
 * 里程碑永久删除预览。
 *
 * @author silas
 * @since 2026-11-20
 */
public record MilestoneDeletionPreviewVO(String previewBasis, boolean deletable, List<DeletionBlockerVO> blockers,
    int conditionCount, ResidualNoticeVO residue) {
}
