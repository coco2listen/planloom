package com.planloom.pendingchange.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.planloom.audit.model.enums.LastChange;
import com.planloom.pendingchange.model.enums.PendingChangeAction;
import com.planloom.pendingchange.model.enums.PendingChangeStatus;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;

/**
 * 待确认变更的公共字段与一个类型化的原始预览。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PendingChangeVO(String pendingChangeId, PendingChangeType changeType, PendingChangeStatus status,
    PendingChangeTargetVO target, @JsonInclude(JsonInclude.Include.ALWAYS) String goalId,
    LastChange proposedBy, @NotNull @Pattern(regexp = "^[1-9][0-9]{0,18}$") String proposedOperationId,
    @JsonInclude(JsonInclude.Include.ALWAYS) String aiNote,
    boolean possiblyStale, @JsonInclude(JsonInclude.Include.ALWAYS) String invalidReason,
    @JsonInclude(JsonInclude.Include.ALWAYS) String rejectReason,
    @JsonInclude(JsonInclude.Include.ALWAYS) Instant resolvedAt,
    @JsonInclude(JsonInclude.Include.ALWAYS) LastChange resolvedBy,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Pattern(regexp = "^[1-9][0-9]{0,18}$") String resolvedOperationId,
    @JsonInclude(JsonInclude.Include.ALWAYS) String supersededById,
    @JsonInclude(JsonInclude.Include.ALWAYS) String supersedesId, String webPath,
    List<PendingChangeAction> allowedActions, List<PendingChangeBlockedActionVO> blockedActions,
    @JsonUnwrapped PendingChangePreviewVO preview) {
}
