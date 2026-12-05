package com.planloom.execution.model.vo;

import com.planloom.dayplan.model.vo.DayPlanItemVO;
import com.planloom.task.model.vo.TaskCompletionResultVO;

public record PlanItemTaskCompletionVO(DayPlanItemVO planItem, TaskCompletionResultVO task) {
}
