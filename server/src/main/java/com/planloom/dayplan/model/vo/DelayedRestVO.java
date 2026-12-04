package com.planloom.dayplan.model.vo;

import jakarta.validation.constraints.Min;

/**
 * 该计划项结束后安排的一次延后休息及其确认时的分钟数。
 *
 * @author silas
 * @since 2026-12-03
 */
public record DelayedRestVO(@Min(1) int delayMinutes, @Min(1) int restMinutes) {
}
