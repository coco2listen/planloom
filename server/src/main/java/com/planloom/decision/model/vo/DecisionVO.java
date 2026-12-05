package com.planloom.decision.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.decision.model.enums.DecisionStatus;
import java.time.OffsetDateTime;
import java.util.List;

public record DecisionVO(String decisionId, String question,
    @JsonInclude(JsonInclude.Include.ALWAYS) String conclusion, DecisionStatus status,
    List<DecisionLinkVO> links, List<DecisionDependencyVO> dependsOn, OffsetDateTime updatedAt) {
}
