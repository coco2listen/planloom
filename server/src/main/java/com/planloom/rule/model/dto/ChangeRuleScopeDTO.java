package com.planloom.rule.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import org.openapitools.jackson.nullable.JsonNullable;

import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 按预览结果或 MCP 提议替换规则适用范围。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record ChangeRuleScopeDTO(
    @NotNull @Min(0) Long baseVersion, @NotNull List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> goalIds,
    JsonNullable<LocalDate> dateFrom, JsonNullable<LocalDate> dateTo,
    JsonNullable<@Pattern(regexp = "pv1:[0-9a-f]{64}") String> previewBasis,
    JsonNullable<@Size(min = 1, max = 2000) String> aiNote,
    JsonNullable<@Pattern(regexp = "[0-9]{1,19}") String> supersedesPendingChangeId) {
}
