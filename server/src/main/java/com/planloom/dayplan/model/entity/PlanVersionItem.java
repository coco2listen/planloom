package com.planloom.dayplan.model.entity;

import com.planloom.dayplan.model.enums.PlanWorkIntent;
import lombok.Getter;
import lombok.Setter;

/**
 * 记录正式计划指定版本中的计划项内容。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
public class PlanVersionItem extends BasePlanItemSnapshot {
    private Long planVersionId;
    private String aiReason;
    private String reviewDueDate;
    private PlanWorkIntent workIntent;
    private Integer restDelayMinutes;
    private Integer delayedRestMinutes;
}
