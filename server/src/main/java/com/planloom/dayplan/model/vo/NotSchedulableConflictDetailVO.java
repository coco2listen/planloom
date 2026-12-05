package com.planloom.dayplan.model.vo;

import com.planloom.task.model.enums.NotSchedulableReason;

/**
 * 任务当前无法排程的原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public record NotSchedulableConflictDetailVO(String taskId, NotSchedulableReason reason) {
}
