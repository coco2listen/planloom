package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.goal.model.vo.MilestoneWriteOutcomeVO.Outcome;
import com.planloom.pendingchange.model.vo.PendingChangeVO;

/**
 * 目标重大操作返回已执行的目标或等待确认的提议。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record GoalWriteOutcomeVO(Outcome outcome, GoalHeaderVO goal, PendingChangeVO pendingChange) {
}
