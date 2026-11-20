package com.planloom.schedule.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 一个活动标签的可分配分钟数。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TagMinutesVO(
    @NotNull @Valid ActivityTagRefVO activityTag,
    @NotNull @Min(0) Integer minutes) {
}
