package com.planloom.dayplan.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * 按审核时所见的草稿版本拒绝草稿的请求，可明确提交无理由。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record RejectDraftDTO(
    @NotNull @Min(0L) Long baseDraftVersion,
    JsonNullable<@Size(max = 2000) String> reason) {
    public RejectDraftDTO {
        reason = reason == null ? JsonNullable.undefined() : reason;
    }
}
