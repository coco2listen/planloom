package com.planloom.dayplan.model.vo;

import jakarta.validation.constraints.Min;

/**
 * 相邻任务计划项的排程间隔与所需休息时长。
 *
 * @author silas
 * @since 2026-11-20
 */
public record MissingBreakConflictDetailVO(@Min(0) long gapMinutes, @Min(0) int requiredMinutes) {
}
