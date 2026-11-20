package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 周模板变更对指定星期和活动标签的预算差值。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"activityTag", "deltaMinutes", "weekday"})
public record BudgetDeltaVO(
    @NotNull @Min(1) @Max(7) Integer weekday,
    @NotNull @Valid ActivityTagRefVO activityTag,
    @NotNull Integer deltaMinutes) {
}
