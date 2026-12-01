package com.planloom.pendingchange.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.planloom.pendingchange.model.enums.PendingChangeStatus;
import com.planloom.pendingchange.model.enums.PendingChangeTargetType;
import com.planloom.pendingchange.model.enums.PendingChangeType;

/**
 * 数据库保存的原始提议与处理结果。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PendingChange(@TableId(type = IdType.INPUT) long id, PendingChangeTargetType targetType, Long targetId,
    PendingChangeType changeType,
    String payload, String preview, String boundVersions, String aiNote, PendingChangeStatus status,
    String invalidReason, String rejectReason, Long supersedesId, long proposedOperationId,
    Long resolvedOperationId, Long resolvedAt, long createdAt) {
}
