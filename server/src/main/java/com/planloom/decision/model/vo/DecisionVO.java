package com.planloom.decision.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.decision.model.enums.DecisionStatus;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 决策的当前版本及已解析的关联对象与依赖决策。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DecisionVO(String decisionId, long version, String question,
    @JsonInclude(JsonInclude.Include.ALWAYS) String conclusion, DecisionStatus status,
    List<DecisionLinkVO> links, List<DecisionDependencyVO> dependsOn, OffsetDateTime updatedAt) {
}
