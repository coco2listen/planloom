package com.planloom.dayplan.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 用户确认的单次延后休息分钟数及紧接着的休息时长。
 *
 * @author silas
 * @since 2026-12-03
 */
public record DelayedRestDTO(@NotNull @Min(1) Integer delayMinutes, @NotNull @Min(1) Integer restMinutes) {
}
