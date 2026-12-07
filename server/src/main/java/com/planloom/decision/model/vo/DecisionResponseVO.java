package com.planloom.decision.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.decision.model.enums.DecisionEnums.DecisionStatus;
import com.planloom.decision.model.enums.DecisionEnums.LinkTargetType;
import java.time.OffsetDateTime;
import java.util.List;

public interface DecisionResponseVO {
    public record DecisionDependencyVO(String decisionId, String question, DecisionStatus status) {
    }

    public record DecisionLinkVO(LinkTargetType type, String id, String name) {
    }

    public record DecisionListVO(List<DecisionVO> items, int total, DecisionStatusCountsVO statusCounts) {
    }

    public record DecisionStatusCountsVO(long pending, long confirmed, long skipped) {
    }

    public record DecisionVO(String decisionId, String question,
        @JsonInclude(JsonInclude.Include.ALWAYS) String conclusion, DecisionStatus status,
        List<DecisionLinkVO> links, List<DecisionDependencyVO> dependsOn, OffsetDateTime updatedAt) {
    }
}
