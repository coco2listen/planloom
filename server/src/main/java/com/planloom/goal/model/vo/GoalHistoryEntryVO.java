package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.audit.model.enums.OperationChannel;
import com.planloom.common.exception.PreviewRefVO;
import java.time.Instant;
import java.util.List;

/** 目标历史中的一条创建操作。 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record GoalHistoryEntryVO(String operationId, Instant occurredAt, OperationChannel channel,
    String clientLabel, String operationType, PreviewRefVO subject, List<FieldChangeVO> changes,
    Void viaPendingChange, Void proposal, Void deletion, Void contentVersion) {
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record FieldChangeVO(PreviewRefVO subject, String field, HistoryValueVO oldValue, HistoryValueVO newValue, boolean contentDeleted) {}

    public record HistoryValueVO(String type, String text) {}
}
