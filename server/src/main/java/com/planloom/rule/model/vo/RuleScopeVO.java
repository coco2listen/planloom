package com.planloom.rule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.entity.Goal.Status;
import java.time.LocalDate;
import java.util.List;

/**
 * 规则对目标集合和业务日期的适用范围。
 *
 * @author silas
 * @since 2026-11-20
 */
public record RuleScopeVO(List<RuleGoalVO> goals,
    @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) LocalDate dateFrom,
    @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) LocalDate dateTo, Kind kind) {
    /**
     * 按日期和目标集合派生的范围类型。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Kind {
        /** 有意保留全部目标和日期。 */
        GLOBAL,
        /** 指定目标，不限制日期。 */
        LONG_TERM,
        /** 明确指定日期区间。 */
        TEMPORARY,
        /** 先前指定的目标已经全部永久删除。 */
        GOAL_SCOPE_EMPTIED
    }

    /** 范围中的目标及其业务状态。 */
    public record RuleGoalVO(PreviewRefVO goal, Status status) {
    }
}
