package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.goal.model.entity.Milestone.Status;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * 里程碑及其成果条件。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record MilestoneVO(String milestoneId, long version, String name, String description, String phaseId,
    LocalDate expectedDate, Status status, Instant achievedAt, List<OutcomeConditionVO> conditions,
    EvidenceSummaryVO evidenceSummary, boolean evidenceModifiedAfterAchievement, boolean evidenceProblem,
    long linkedTaskCount, List<Action> allowedActions, List<BlockedActionVO> blockedActions) {
    /**
     * 当前对象可用的操作。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Action {
        /** 编辑信息。 */
        UPDATE_INFO,

        /** 暂停。 */
        PAUSE,

        /** 恢复。 */
        RESUME,

        /** 取消。 */
        CANCEL,

        /** 达成里程碑。 */
        ACHIEVE,

        /** 撤销达成。 */
        UNDO_ACHIEVEMENT,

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
        /** 缺少有效成果证明。 */
        EVIDENCE_MISSING,

        /** 目标已取消。 */
        GOAL_CANCELLED,

        /** 存在待确认变更。 */
        HAS_PENDING_CHANGE,

        /** 存在业务历史。 */
        HAS_BUSINESS_HISTORY
    }

    /**
     * 受限操作及其原因。
     *
     * @author silas
     * @since 2026-11-20
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record BlockedActionVO(Action action, BlockReason reason, Long missingCount) {
        public BlockedActionVO(Action action, BlockReason reason) {
            this(action, reason, null);
        }
    }
}
