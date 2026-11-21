package com.planloom.execution.model.vo;

import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.task.model.vo.TaskCompletionResultVO;

/**
 * 计划项执行完成与关联任务完成的组合结果。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PlanItemTaskCompletionVO(DayPlanItemVO planItem, TaskCompletionResultVO task) {
}
