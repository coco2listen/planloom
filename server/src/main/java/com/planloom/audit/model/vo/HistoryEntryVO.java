package com.planloom.audit.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.audit.model.enums.HistoryField;
import com.planloom.audit.model.enums.HistoryOperationType;
import com.planloom.audit.model.enums.OperationChannel;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.FieldValue;
import com.planloom.pendingchange.model.enums.PendingChangeStatus;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import java.time.Instant;
import java.util.List;

/**
 * 对象历史中的一次实际操作或原始提议。
 *
 * @author silas
 * @since 2026-11-21
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record HistoryEntryVO(String operationId, Instant occurredAt, OperationChannel channel,
    String clientLabel, HistoryOperationType operationType, PreviewRefVO subject, List<HistoryChangeVO> changes,
    HistoryViaPendingChangeVO viaPendingChange, HistoryProposalVO proposal, Deletion deletion,
    ContentVersion contentVersion,
    @JsonInclude(JsonInclude.Include.NON_NULL) PlanItemCompletionVO planItemCompletion) {
    /** 同一联合完成操作保存的计划项、停止时段和新复习序列。 */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PlanItemCompletionVO(String planItemId, String stoppedSegmentId, String reviewSequenceId) {
    }

    /**
     * 规则正文或范围的生效版本标识。
     *
     * @author silas
     * @since 2026-11-21
     */
    public enum ContentVersion {
        /** 当前生效的内容。 */
        CURRENT,
        /** 已被后来的内容变更取代。 */
        SUPERSEDED
    }

    /**
     * 历史中的删除类型。
     *
     * @author silas
     * @since 2026-11-21
     */
    public enum Deletion {
        /** 历史主体已永久删除。 */
        PERMANENT
    }

    /**
     * 一次操作中的字段修订。
     *
     * @author silas
     * @since 2026-11-21
     */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record HistoryChangeVO(PreviewRefVO subject, HistoryField field, FieldValue oldValue, FieldValue newValue,
        boolean contentDeleted, @JsonInclude(JsonInclude.Include.NON_NULL) Integer round) {
        public HistoryChangeVO(PreviewRefVO subject, HistoryField field, FieldValue oldValue, FieldValue newValue,
            boolean contentDeleted) {
            this(subject, field, oldValue, newValue, contentDeleted, null);
        }
    }

    /**
     * 经待确认变更执行的操作与原提议来源。
     *
     * @author silas
     * @since 2026-11-21
     */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record HistoryViaPendingChangeVO(String pendingChangeId, PendingChangeType changeType, Instant proposedAt,
        OperationChannel proposedChannel, String proposedClientLabel) {
    }

    /**
     * 原始提议以及其当前处理状态。
     *
     * @author silas
     * @since 2026-11-21
     */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record HistoryProposalVO(String pendingChangeId, PendingChangeType changeType, PendingChangeStatus status,
        Instant resolvedAt) {
    }
}
