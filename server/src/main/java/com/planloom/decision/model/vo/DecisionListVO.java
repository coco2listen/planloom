package com.planloom.decision.model.vo;

import java.util.List;

/**
 * 过滤后按状态分组的决策及计数。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DecisionListVO(List<DecisionVO> items, int total, DecisionStatusCountsVO statusCounts) {
}
