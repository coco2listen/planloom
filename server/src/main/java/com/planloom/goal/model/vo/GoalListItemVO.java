package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.goal.model.entity.Goal.Priority;
import com.planloom.goal.model.entity.Goal.Status;
import com.planloom.goal.model.enums.GoalNature;
import com.planloom.goal.model.vo.GoalProgressVO.ProgressRatioVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * 目标列表的一行及其聚合计数。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record GoalListItemVO(String goalId, String name, String description, Status status, boolean archived,
    boolean hasPendingChange, Priority priority, GoalNature nature, boolean recentFocus, LocalDate deadlineDate,
    @JsonInclude(JsonInclude.Include.NON_NULL) DueHintVO deadlineHint, ProgressRatioVO milestones,
    ProgressRatioVO tasks, Long totalInvestmentSeconds, Long monthInvestmentSeconds, Instant createdAt,
    Instant updatedAt,
    @JsonInclude(JsonInclude.Include.NON_NULL) List<@NotNull @Valid GoalTaskDependencyVO> dependencyBlockers) {
}
