package com.planloom.rule.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.openapitools.jackson.nullable.JsonNullable;

import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 提交停用规则的基准版本和渠道参数。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record RuleMajorActionDTO(
    @NotNull @Min(0) Long baseVersion, JsonNullable<@Pattern(regexp = "pv1:[0-9a-f]{64}") String> previewBasis,
    JsonNullable<@Size(min = 1, max = 2000) String> aiNote,
    JsonNullable<@Pattern(regexp = "[0-9]{1,19}") String> supersedesPendingChangeId) {
}
