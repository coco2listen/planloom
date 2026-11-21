package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.pendingchange.model.vo.PendingChangeVO;

/**
 * 里程碑普通写入结果，或需要用户确认的延期提议。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record MilestoneWriteOutcomeVO(Outcome outcome, MilestoneVO milestone, PendingChangeVO pendingChange) {
    /**
     * 里程碑写入的实际结果。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Outcome {
        /** 已写入里程碑。 */
        APPLIED,
        /** 已创建待确认变更。 */
        PENDING_CHANGE
    }

    /**
     * @param milestone 更新后里程碑
     * @return 已执行结果
     */
    public static MilestoneWriteOutcomeVO applied(MilestoneVO milestone) {
        return new MilestoneWriteOutcomeVO(Outcome.APPLIED, milestone, null);
    }

    /**
     * @param change 待确认变更
     * @return 待确认结果
     */
    public static MilestoneWriteOutcomeVO pending(PendingChangeVO change) {
        return new MilestoneWriteOutcomeVO(Outcome.PENDING_CHANGE, null, change);
    }
}
