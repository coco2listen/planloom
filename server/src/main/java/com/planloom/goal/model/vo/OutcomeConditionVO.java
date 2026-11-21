package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import java.time.Instant;
import java.util.List;

/** 成果条件及当前成果证明。 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record OutcomeConditionVO(String conditionId, long version, String content, PreviewRefVO referencedMilestone,
    OutcomeEvidenceVO evidence, List<Action> allowedActions, List<BlockedActionVO> blockedActions) {
    public enum Action {
        RECORD_EVIDENCE, WITHDRAW_EVIDENCE
    }

    public enum BlockReason {
        GOAL_CANCELLED
    }

    public record BlockedActionVO(Action action, BlockReason reason) {
    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record OutcomeEvidenceVO(String evidenceId, String content, String linkUrl, String localPath,
        PreviewRefVO task, boolean valid, EvidenceInvalidReason invalidReason, Instant recordedAt) {
    }

    public enum EvidenceInvalidReason {
        TASK_NOT_COMPLETED
    }
}
