package com.planloom.dayplan.model.dto;

import com.planloom.common.model.dto.TimeRangeDTO;
import com.planloom.dayplan.model.enums.PlanItemKind;
import com.planloom.repetition.model.dto.ReviewRefDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * AI 整份草稿替换中提交的计划项，包含安排理由和已有项标识。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record ReplaceDraftItemDTO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    JsonNullable<@Size(max = 2000) String> aiReason,
    @NotNull @Valid PlanItemKind kind,
    @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
    @Valid ReviewRefDTO review,
    @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
    @NotNull @Valid TimeRangeDTO timeRange) {
    public ReplaceDraftItemDTO {
        aiReason = aiReason == null ? JsonNullable.undefined() : aiReason;
    }
}
