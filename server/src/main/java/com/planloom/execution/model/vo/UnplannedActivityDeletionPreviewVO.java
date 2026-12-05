package com.planloom.execution.model.vo;

import com.planloom.execution.model.enums.UnplannedActivityBlockReason;
import java.util.List;

public record UnplannedActivityDeletionPreviewVO(String unplannedActivityId, boolean deletable,
    List<UnplannedActivityBlockReason> blockedReasons, int segmentCount, int dispositionCount,
    int revokedReviewPassCount) {
}
