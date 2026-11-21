package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import java.time.Instant;
import java.util.List;

/**
 * 成果条件及当前成果证明。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record OutcomeConditionVO(String conditionId, long version, String content, PreviewRefVO referencedMilestone,
    OutcomeEvidenceVO evidence, List<Action> allowedActions, List<BlockedActionVO> blockedActions) {
    /**
     * 当前对象可用的操作。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Action {
        /** 记录成果证明。 */
        RECORD_EVIDENCE,

        /** 撤回成果证明。 */
        WITHDRAW_EVIDENCE
    }

    /**
     * 操作受限的原因。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum BlockReason {
        /** 目标已取消。 */
        GOAL_CANCELLED
    }

    /**
     * 受限操作及其原因。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record BlockedActionVO(Action action, BlockReason reason) {
    }

    /**
     * 成果条件的当前证明与有效性。
     *
     * @author silas
     * @since 2026-11-20
     */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record OutcomeEvidenceVO(String evidenceId, String content, String linkUrl, String localPath,
        PreviewRefVO task, boolean valid, EvidenceInvalidReason invalidReason, Instant recordedAt) {
    }

    /**
     * 成果证明失效的原因。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum EvidenceInvalidReason {
        /** 关联任务未完成。 */
        TASK_NOT_COMPLETED
    }
}
