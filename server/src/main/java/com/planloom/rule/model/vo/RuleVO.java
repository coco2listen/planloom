package com.planloom.rule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.rule.model.entity.Rule.DisabledReason;
import com.planloom.rule.model.entity.Rule.Status;
import java.time.Instant;
import java.util.List;

public record RuleVO(String ruleId, String body, Status status, DisplayStatus displayStatus,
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
