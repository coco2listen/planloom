package com.planloom.rule.model.vo;

import java.util.List;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.pendingchange.model.vo.PendingChangePreviewVO;

/**
 * 调整范围前后的目标和日期。
 *
 * @author silas
 * @since 2026-11-20
 */
public record RuleScopePreviewVO(String previewBasis, PreviewRefVO rule, RuleScopeVO before,
    RuleScopeVO after, List<PreviewRefVO> addedGoals, List<PreviewRefVO> removedGoals) {
    /** 待确认变更响应中的类型化字段。 */
    public record ScopeProposalVO(RuleScopePreviewVO ruleScopeChange) implements PendingChangePreviewVO {
        @Override
        public String previewBasis() {
            return ruleScopeChange.previewBasis();
        }
    }
}
