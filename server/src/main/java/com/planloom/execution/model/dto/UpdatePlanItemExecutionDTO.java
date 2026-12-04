package com.planloom.execution.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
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
    @Min(0L) Long baseVersion,
    JsonNullable<@Valid DispositionDTO> disposition,
    JsonNullable<@Size(max = 4000) String> note) {
    public UpdatePlanItemExecutionDTO {
        disposition = disposition == null ? JsonNullable.undefined() : disposition;
        note = note == null ? JsonNullable.undefined() : note;
    }
}
