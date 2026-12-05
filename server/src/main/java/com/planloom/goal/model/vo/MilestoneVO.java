package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.goal.model.entity.Milestone.Status;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record MilestoneVO(String milestoneId, long version, String name, String description, String phaseId,
    LocalDate expectedDate, Status status, Instant achievedAt, List<OutcomeConditionVO> conditions,
    EvidenceSummaryVO evidenceSummary, boolean evidenceModifiedAfterAchievement, boolean evidenceProblem,
    long linkedTaskCount, List<Action> allowedActions, List<BlockedActionVO> blockedActions) {
    public enum Action {
        UPDATE_INFO,

        PAUSE,

        RESUME,

        CANCEL,

        ACHIEVE,

        UNDO_ACHIEVEMENT,

        DELETE
    }

    public enum BlockReason {
        EVIDENCE_MISSING,

        GOAL_CANCELLED,

        HAS_BUSINESS_HISTORY
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record BlockedActionVO(Action action, BlockReason reason, Long missingCount) {
        public BlockedActionVO(Action action, BlockReason reason) {
            this(action, reason, null);
        }
    }
}
