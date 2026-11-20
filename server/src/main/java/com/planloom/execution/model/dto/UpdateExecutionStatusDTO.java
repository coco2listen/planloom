package com.planloom.execution.model.dto;

import com.planloom.execution.model.enums.ExecutionStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 按基准版本修改计划项执行状态的请求。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateExecutionStatusDTO(
    @NotNull @Min(0L) Long baseVersion,
    @NotNull @Valid ExecutionStatus status,
    @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId) {
}
