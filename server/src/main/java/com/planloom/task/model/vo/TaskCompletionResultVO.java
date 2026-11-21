package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.time.LocalDate;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

/**
 * 任务当前表示及本次完成确认的结果。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskCompletionResultVO(
    TaskVO task, String taskId, long taskVersion, Instant completedAt, LocalDate completedBusinessDate,
    boolean reviewSequenceStarted, @JsonInclude(ALWAYS) String reviewSequenceId) {
}
