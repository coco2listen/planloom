package com.planloom.rule.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.openapitools.jackson.nullable.JsonNullable;

import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 恢复规则，允许为指定原因停用的规则重选目标。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record EnableRuleDTO(
    @NotNull @Min(0) Long baseVersion, @Size(min = 1) List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> goalIds,
    JsonNullable<@Pattern(regexp = "pv1:[0-9a-f]{64}") String> previewBasis,
    JsonNullable<@Size(min = 1, max = 2000) String> aiNote,
    JsonNullable<@Pattern(regexp = "[0-9]{1,19}") String> supersedesPendingChangeId) {
}
