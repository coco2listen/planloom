package com.planloom.rule.model.vo;

import java.util.List;

public record RuleListVO(List<RuleVO> items, int total, RuleStatusCountsVO statusCounts) {
    public record RuleStatusCountsVO(int active, int expired, int disabled) {
    }
}
