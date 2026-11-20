package com.planloom.execution.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * 按基准版本局部修改计划项执行反馈的请求。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdatePlanItemExecutionDTO(
    @NotNull @Min(0L) Long baseVersion,
    JsonNullable<@Valid DispositionDTO> disposition,
    JsonNullable<@Min(0) @Max(100) Integer> estimatedProgress,
    JsonNullable<@Size(max = 2000) String> executionPosition,
    JsonNullable<@Size(max = 2000) String> issue,
    JsonNullable<@Size(max = 4000) String> note) {
    public UpdatePlanItemExecutionDTO {
        disposition = disposition == null ? JsonNullable.undefined() : disposition;
        estimatedProgress = estimatedProgress == null ? JsonNullable.undefined() : estimatedProgress;
        executionPosition = executionPosition == null ? JsonNullable.undefined() : executionPosition;
        issue = issue == null ? JsonNullable.undefined() : issue;
        note = note == null ? JsonNullable.undefined() : note;
    }
}
