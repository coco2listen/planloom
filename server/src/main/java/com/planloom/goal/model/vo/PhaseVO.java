package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.goal.model.entity.Phase.Status;
import java.time.Instant;
import java.util.List;

/** 阶段、前驱后继及退出条件。 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record PhaseVO(String phaseId, long version, String name, String description, Status status,
    Instant completedAt, boolean skipped, int displayOrder, List<String> predecessorPhaseIds,
    List<String> successorPhaseIds, List<OutcomeConditionVO> exitConditions, EvidenceSummaryVO evidenceSummary,
    List<String> milestoneIds, List<Action> allowedActions, List<BlockedActionVO> blockedActions) {
    public enum Action {
        UPDATE_INFO, DELETE
    }

    public enum BlockReason {
        GOAL_CANCELLED, HAS_BUSINESS_HISTORY
    }

    public record BlockedActionVO(Action action, BlockReason reason) {
    }
}
