package com.planloom.dayplan.model.vo;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 未排程的任务引用及其原因。
 *
 * @author silas
 * @since 2026-11-20
 */
public record UnscheduledTaskVO(
    @NotNull String name,
    @NotNull String reason,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String taskId) {
}
