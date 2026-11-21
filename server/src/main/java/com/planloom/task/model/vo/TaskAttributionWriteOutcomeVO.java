package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.pendingchange.model.vo.PendingChangeVO;

/**
 * 历史归属更正的 Web 执行结果或 MCP 提议。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record TaskAttributionWriteOutcomeVO(Outcome outcome, AttributionCorrectionVO correction,
    PendingChangeVO pendingChange) {
    /**
     * 历史归属写入的实际结果。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Outcome {
        /** 已更正历史归属。 */
        APPLIED,
        /** 已创建待确认变更。 */
        PENDING_CHANGE
    }
}
