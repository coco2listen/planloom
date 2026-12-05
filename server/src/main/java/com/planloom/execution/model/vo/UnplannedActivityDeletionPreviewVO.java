package com.planloom.execution.model.vo;

import com.planloom.execution.model.enums.UnplannedActivityBlockReason;
import java.util.List;

/**
 * 永久删除计划外活动的影响范围与自由文本预览。
 *
 * @author silas
 * @since 2026-11-21
 */
public record UnplannedActivityDeletionPreviewVO(String unplannedActivityId, boolean deletable,
    List<UnplannedActivityBlockReason> blockedReasons, int segmentCount, int dispositionCount,
    int revokedReviewPassCount) {
}
