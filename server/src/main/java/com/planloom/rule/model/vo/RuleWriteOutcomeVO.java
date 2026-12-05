package com.planloom.rule.model.vo;

public record RuleWriteOutcomeVO(Outcome outcome, RuleVO rule) {
    public enum Outcome {
        APPLIED
    }

    public static RuleWriteOutcomeVO applied(RuleVO rule) {
        return new RuleWriteOutcomeVO(Outcome.APPLIED, rule);
    }
}
