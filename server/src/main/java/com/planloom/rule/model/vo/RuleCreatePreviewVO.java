package com.planloom.rule.model.vo;

import com.planloom.pendingchange.model.vo.PendingChangePreviewVO;

/**
 * 新规则提议的正文和适用范围。
 *
 * @author silas
 * @since 2026-11-20
 */
public record RuleCreatePreviewVO(String previewBasis, String body, RuleScopeVO scope) {
    /** 待确认变更响应中的类型化字段。 */
    public record CreateProposalVO(RuleCreatePreviewVO ruleCreate) implements PendingChangePreviewVO {
        @Override
        public String previewBasis() {
            return ruleCreate.previewBasis();
        }
    }
}
