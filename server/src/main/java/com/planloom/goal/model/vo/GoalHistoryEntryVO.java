package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.audit.model.enums.OperationChannel;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.FieldValue;
import com.planloom.pendingchange.model.enums.PendingChangeStatus;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import java.time.Instant;
import java.util.List;

/**
 * 目标历史中的一条创建操作。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record GoalHistoryEntryVO(String operationId, Instant occurredAt, OperationChannel channel,
    String clientLabel, String operationType, PreviewRefVO subject, List<FieldChangeVO> changes,
    HistoryViaPendingChangeVO viaPendingChange, HistoryProposalVO proposal, Deletion deletion, Void contentVersion) {
    /**
     * 历史中的删除类型。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Deletion {
        /** 历史主体已永久删除。 */
        PERMANENT
    }

    /**
     * 一次操作中的字段修订。
     *
     * @author silas
     * @since 2026-11-20
     */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record FieldChangeVO(PreviewRefVO subject, String field, FieldValue oldValue, FieldValue newValue,
        boolean contentDeleted) {
    }

    /**
     * 经待确认变更执行的操作与原提议来源。
     *
     * @author silas
     * @since 2026-11-20
     */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record HistoryViaPendingChangeVO(String pendingChangeId, PendingChangeType changeType, Instant proposedAt,
        OperationChannel proposedChannel, String proposedClientLabel) {
    }

    /**
     * 原始提议以及其当前处理状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record HistoryProposalVO(String pendingChangeId, PendingChangeType changeType, PendingChangeStatus status,
        Instant resolvedAt) {
    }
}
