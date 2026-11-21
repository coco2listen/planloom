package com.planloom.rule.model.vo;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.rule.model.entity.Rule.Status;
import com.planloom.pendingchange.model.vo.PendingChangePreviewVO;

/**
 * 停用或恢复后的启停状态及范围。
 *
 * @author silas
 * @since 2026-11-20
 */
public record RuleStatusPreviewVO(String previewBasis, PreviewRefVO rule, Status fromStatus,
    Status toStatus, RuleScopeVO scopeAfter) {
    /** 待确认变更响应中的类型化字段。 */
    public record DisableProposalVO(RuleStatusPreviewVO ruleDisable) implements PendingChangePreviewVO {
        @Override
        public String previewBasis() {
            return ruleDisable.previewBasis();
        }
    }

    /** 待确认变更响应中的类型化字段。 */
    public record EnableProposalVO(RuleStatusPreviewVO ruleEnable) implements PendingChangePreviewVO {
        @Override
        public String previewBasis() {
            return ruleEnable.previewBasis();
        }
    }
}
