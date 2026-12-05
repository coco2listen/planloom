package com.planloom.rule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.entity.Goal.Status;
import java.time.LocalDate;
import java.util.List;

public record RuleScopeVO(List<RuleGoalVO> goals,
    @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) LocalDate dateFrom,
    @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) LocalDate dateTo, Kind kind) {
    public enum Kind {
        GLOBAL,
        LONG_TERM,
        TEMPORARY,
        GOAL_SCOPE_EMPTIED
    }

    public record RuleGoalVO(PreviewRefVO goal, Status status) {
    }
}
