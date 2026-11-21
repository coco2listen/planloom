package com.planloom.rule.model.vo;

import com.planloom.pendingchange.model.vo.PendingChangeVO;

/**
 * 区分已经写入的规则与待 Web 审核的改动。
 *
 * @author silas
 * @since 2026-11-20
 */
public record RuleWriteOutcomeVO(Outcome outcome, RuleVO rule, PendingChangeVO pendingChange) {
    /**
     * 规则写入结果。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Outcome {
        /** 已经生效。 */
        APPLIED,
        /** 等待确认。 */
        PENDING_CHANGE
    }

    public static RuleWriteOutcomeVO applied(RuleVO rule) {
        return new RuleWriteOutcomeVO(Outcome.APPLIED, rule, null);
    }

    public static RuleWriteOutcomeVO proposed(PendingChangeVO pendingChange) {
        return new RuleWriteOutcomeVO(Outcome.PENDING_CHANGE, null, pendingChange);
    }
}
