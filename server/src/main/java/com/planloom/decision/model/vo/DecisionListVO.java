package com.planloom.decision.model.vo;

import java.util.List;

public record DecisionListVO(List<DecisionVO> items, int total, DecisionStatusCountsVO statusCounts) {
}
