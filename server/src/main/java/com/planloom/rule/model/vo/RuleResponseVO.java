package com.planloom.rule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.rule.model.entity.Rule;
import com.planloom.rule.model.entity.Rule.DisabledReason;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public interface RuleResponseVO {
    public record RuleListVO(List<RuleVO> items, int total, RuleStatusCountsVO statusCounts) {
        public record RuleStatusCountsVO(int active, int expired, int disabled) {
        }
    }

    public record RuleScopeVO(List<RuleGoalVO> goals,
        @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) LocalDate dateFrom,
        @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) LocalDate dateTo, Kind kind) {
        public enum Kind {
            GLOBAL,
            LONG_TERM,
            TEMPORARY,
            GOAL_SCOPE_EMPTIED
        }

        public record RuleGoalVO(PreviewRefVO goal, Goal.Status status) {
        }
    }

    public record RuleVO(String ruleId, String body, Rule.Status status, DisplayStatus displayStatus,
        @JsonInclude(JsonInclude.Include.ALWAYS) DisabledReason disabledReason,
        @JsonInclude(JsonInclude.Include.ALWAYS) Instant disabledAt,
        RuleScopeVO scope,
        List<Action> allowedActions, List<RuleBlockedActionVO> blockedActions) {
        public enum DisplayStatus {
            ACTIVE,
            EXPIRED,
            DISABLED
        }

        public enum Action {
            UPDATE_TEXT,
            CHANGE_SCOPE,
            DISABLE,
            ENABLE
        }

        public record RuleBlockedActionVO(Action action, BlockReason reason) {
        }

        public enum BlockReason {
            RULE_DISABLED
        }
    }

    public record RuleWriteOutcomeVO(Outcome outcome, RuleVO rule) {
        public enum Outcome {
            APPLIED
        }

        public static RuleWriteOutcomeVO applied(RuleVO rule) {
            return new RuleWriteOutcomeVO(Outcome.APPLIED, rule);
        }
    }
}
