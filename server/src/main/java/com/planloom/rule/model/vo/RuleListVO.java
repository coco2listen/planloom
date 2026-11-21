package com.planloom.rule.model.vo;

import com.planloom.pendingchange.model.vo.PendingChangeVO;
import java.util.List;

/**
 * 规则列表、独立状态计数及新规则提议。
 *
 * @author silas
 * @since 2026-11-20
 */
public record RuleListVO(List<RuleVO> items, int total, RuleStatusCountsVO statusCounts,
    List<PendingChangeVO> newRuleProposals) {
    /** 不受列表筛选影响的计数。 */
    public record RuleStatusCountsVO(int active, int expired, int disabled) {
    }
}
