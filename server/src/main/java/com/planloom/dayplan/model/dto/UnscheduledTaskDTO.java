package com.planloom.dayplan.model.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * AI 排程未安排的任务及原因。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UnscheduledTaskDTO(
    @NotNull @Size(min = 1, max = 2000) String reason,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String taskId) {
}
