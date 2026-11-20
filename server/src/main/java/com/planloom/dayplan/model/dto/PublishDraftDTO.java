package com.planloom.dayplan.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 按审核时所见的草稿版本发布正式计划的请求。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record PublishDraftDTO(
    @NotNull @Min(0L) Long baseDraftVersion) {
}
