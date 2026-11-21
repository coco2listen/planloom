package com.planloom.dayplan.model.vo;

/**
 * 尚未满足的直接前置任务。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DependencyConflictDetailVO(String taskId, String taskName, boolean predecessorCancelled) {
}
