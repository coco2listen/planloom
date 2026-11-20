package com.planloom.dayplan.model.vo;

import jakarta.validation.constraints.NotNull;

/**
 * 正式计划项内容和操作相关的提示数据。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PlanItemHintsVO(
    @NotNull Boolean overPlannedDuration,
    @NotNull Boolean reachedPlannedTime) {
}
