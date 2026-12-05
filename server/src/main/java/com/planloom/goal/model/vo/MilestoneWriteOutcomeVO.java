package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record MilestoneWriteOutcomeVO(Outcome outcome, MilestoneVO milestone) {
    public enum Outcome {
        APPLIED
    }

    public static MilestoneWriteOutcomeVO applied(MilestoneVO milestone) {
        return new MilestoneWriteOutcomeVO(Outcome.APPLIED, milestone);
    }

}
