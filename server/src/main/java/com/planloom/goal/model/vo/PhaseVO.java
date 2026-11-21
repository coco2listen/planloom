package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.goal.model.entity.Phase.Status;
import java.time.Instant;
import java.util.List;

/**
 * 阶段、前驱后继及退出条件。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record PhaseVO(String phaseId, long version, String name, String description, Status status,
    Instant completedAt, boolean skipped, int displayOrder, List<String> predecessorPhaseIds,
    List<String> successorPhaseIds, List<OutcomeConditionVO> exitConditions, EvidenceSummaryVO evidenceSummary,
    List<String> milestoneIds, List<Action> allowedActions, List<BlockedActionVO> blockedActions) {
    /**
     * 当前对象可用的操作。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Action {
        /** 编辑信息。 */
        UPDATE_INFO,

        /** 删除。 */
        DELETE
    }

    /**
     * 操作受限的原因。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum BlockReason {
        /** 目标已取消。 */
        GOAL_CANCELLED,

        /** 存在业务历史。 */
        HAS_BUSINESS_HISTORY
    }

    /**
     * 受限操作及其原因。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record BlockedActionVO(Action action, BlockReason reason) {
    }
}
