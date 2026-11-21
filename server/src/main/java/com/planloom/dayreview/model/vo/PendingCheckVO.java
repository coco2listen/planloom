package com.planloom.dayreview.model.vo;

import com.planloom.dayreview.model.enums.PendingCheckKind;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.execution.model.vo.ExecutionSegmentVO;

/**
 * 复盘待核对事项、所属记录及最近相关时段。
 *
 * @author silas
 * @since 2026-11-21
 */
public record PendingCheckVO(PendingCheckKind kind, SegmentOwnerType ownerType, String ownerId, String ownerName,
    ExecutionSegmentVO segment) {
}
