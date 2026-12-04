package com.planloom.execution.model.dto;

import com.planloom.repetition.model.dto.ReviewRefDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * 按基准版本局部修改计划外活动及其执行反馈的请求。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateUnplannedActivityDTO(
    @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    @Min(0L) Long baseVersion,
    JsonNullable<@Valid DispositionDTO> disposition,
    @Size(min = 1, max = 200) String name,
    JsonNullable<@Size(max = 4000) String> note,
    JsonNullable<@Valid ReviewRefDTO> review,
    JsonNullable<@Pattern(regexp = "^[0-9]{1,19}$") String> taskId) {
    public UpdateUnplannedActivityDTO {
        disposition = disposition == null ? JsonNullable.undefined() : disposition;
        note = note == null ? JsonNullable.undefined() : note;
        review = review == null ? JsonNullable.undefined() : review;
        taskId = taskId == null ? JsonNullable.undefined() : taskId;
    }
}
