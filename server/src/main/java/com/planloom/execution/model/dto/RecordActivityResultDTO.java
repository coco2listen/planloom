package com.planloom.execution.model.dto;

import com.planloom.common.model.dto.PreviewedActionDTO;
import com.planloom.execution.model.enums.ActivityExecutionResult;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 记录计划外活动本次结果，可同时完成关联任务。
 *
 * @author silas
 * @since 2026-12-02
 */
@Builder
@Jacksonized
public record RecordActivityResultDTO(
    @NotNull @Min(0) Long baseVersion,
    @NotNull ActivityExecutionResult result,
    @Pattern(regexp = "^[0-9]{1,19}$") String stopRunningSegmentId,
    @Valid PreviewedActionDTO taskCompletion) {
}
